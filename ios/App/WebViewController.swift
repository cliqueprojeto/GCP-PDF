import UIKit
import WebKit

/// The interface: one web view over the whole screen, with the app's own address and nothing from the network.
final class WebViewController: UIViewController, WKUIDelegate, WKNavigationDelegate, UIGestureRecognizerDelegate {
    private(set) var webView: WKWebView!
    private(set) lazy var bridge = Bridge(controller: self)
    private var bottom: NSLayoutConstraint!
    private var ready = false
    private var updateRequested = false
    private var launches: [String] = []
    private var dark = false
    private var immersive = false
    private var keyboard = false

    override func viewDidLoad() {
        super.viewDidLoad()
        dark = traitCollection.userInterfaceStyle == .dark
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(ContentScheme.shared, forURLScheme: ContentScheme.scheme)
        configuration.userContentController.add(MessagePort(bridge: bridge), name: "gcp")
        configuration.allowsInlineMediaPlayback = true
        configuration.dataDetectorTypes = []
        webView = WKWebView(frame: view.bounds, configuration: configuration)
        webView.uiDelegate = self
        webView.navigationDelegate = self
        webView.allowsLinkPreview = false
        webView.isOpaque = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.scrollView.isScrollEnabled = false
        #if DEBUG
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        #endif
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        bottom = webView.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.topAnchor), bottom,
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor), webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])
        paint()
        let edge = UIScreenEdgePanGestureRecognizer(target: self, action: #selector(swipedBack))
        edge.edges = .left
        edge.delegate = self
        view.addGestureRecognizer(edge)
        for name in [UIResponder.keyboardWillChangeFrameNotification, UIResponder.keyboardWillHideNotification] {
            NotificationCenter.default.addObserver(self, selector: #selector(keyboardMoved), name: name, object: nil)
        }
        load()
    }

    /// Opens the interface from the newest content (the one that came with the app or a downloaded update).
    func load() {
        ready = false
        Content.shared.beginStart()
        webView.load(URLRequest(url: URL(string: "\(ContentScheme.scheme)://localhost/app/www/index.html")!))
    }

    func markReady() {
        ready = true
        Content.shared.confirmStart()
        applyInsets()
        if updateRequested { updateRequested = false; bridge.emit("update", [:]) }
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in self?.bridge.prepareConversions() }
        SelfTest.run(in: self)
    }

    func openUpdate() { if ready { bridge.emit("update", [:]) } else { updateRequested = true } }

    // MARK: files from other apps ("Abrir com", share sheet, Files)

    func receive(_ contexts: Set<UIOpenURLContext>) {
        for context in contexts where context.url.isFileURL { launches.append(FileStore.shared.documentPath(for: context.url)) }
        if ready, !launches.isEmpty { bridge.emit("launch", [:]) }
    }
    func takeLaunches() -> [String] { defer { launches = [] }; return launches }

    // MARK: appearance

    override var preferredStatusBarStyle: UIStatusBarStyle { dark ? .lightContent : .darkContent }
    override var prefersStatusBarHidden: Bool { immersive }
    override var prefersHomeIndicatorAutoHidden: Bool { immersive }

    func setChrome(dark: Bool) {
        self.dark = dark
        view.window?.overrideUserInterfaceStyle = .unspecified
        // The system's own screens (file picker, share sheet, keyboard) follow the theme of the app.
        webView.overrideUserInterfaceStyle = dark ? .dark : .light
        paint()
    }
    func setImmersive(_ value: Bool) {
        immersive = value
        setNeedsStatusBarAppearanceUpdate()
        setNeedsUpdateOfHomeIndicatorAutoHidden()
    }
    private func paint() {
        let color = dark ? UIColor(red: 0x14 / 255, green: 0x13 / 255, blue: 0x1b / 255, alpha: 1) : UIColor(red: 0xf7 / 255, green: 0xf6 / 255, blue: 0xfa / 255, alpha: 1)
        view.backgroundColor = color
        webView.backgroundColor = color
        setNeedsStatusBarAppearanceUpdate()
    }
    override func traitCollectionDidChange(_ previous: UITraitCollection?) {
        super.traitCollectionDidChange(previous)
        if previous?.userInterfaceStyle != traitCollection.userInterfaceStyle { bridge.emit("system-theme", ["dark": traitCollection.userInterfaceStyle == .dark]) }
    }

    // MARK: safe areas and keyboard

    override func viewSafeAreaInsetsDidChange() { super.viewSafeAreaInsetsDidChange(); applyInsets() }

    private func applyInsets() {
        guard ready else { return }
        let area = view.safeAreaInsets
        bridge.emit("insets", ["top": area.top, "bottom": keyboard ? 0 : area.bottom, "left": area.left, "right": area.right, "keyboard": keyboard])
    }

    @objc private func keyboardMoved(_ notice: Notification) {
        guard let window = view.window, let frame = notice.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect else { return }
        let local = view.convert(window.convert(frame, from: nil), from: window)
        // A floating or split iPad keyboard does not touch the bottom: it covers nothing the page must give up.
        let covers = notice.name != UIResponder.keyboardWillHideNotification && local.maxY >= view.bounds.maxY - 1 && local.width >= view.bounds.width - 1
        let height = covers ? max(0, view.bounds.maxY - local.minY) : 0
        keyboard = height > view.safeAreaInsets.bottom + 1
        bottom.constant = keyboard ? -height : 0
        let duration = notice.userInfo?[UIResponder.keyboardAnimationDurationUserInfoKey] as? Double ?? 0.25
        UIView.animate(withDuration: duration) { self.view.layoutIfNeeded() }
        // WebKit scrolls the page itself towards the field; the interface has its own scrolling areas.
        webView.scrollView.contentOffset = .zero
        applyInsets()
    }

    // MARK: swipe from the left edge = back

    @objc private func swipedBack(_ gesture: UIScreenEdgePanGestureRecognizer) {
        if gesture.state == .ended, gesture.translation(in: view).x > 60 { bridge.emit("back", [:]) }
    }
    func gestureRecognizer(_ gesture: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }

    // MARK: WKUIDelegate

    /// Synchronous calls of the page (src/mobile/native.ts): answered at once, nothing is shown.
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        guard frame.isMainFrame, frame.securityOrigin.protocol == ContentScheme.scheme, prompt.hasPrefix("gcp:") else { completionHandler(nil); return }
        completionHandler(bridge.answer(String(prompt.dropFirst(4)), defaultText ?? "[]"))
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: "GCP-PDF", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        top.present(alert, animated: true)
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: "GCP-PDF", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        top.present(alert, animated: true)
    }

    /// The screen on top, where system screens are presented.
    var top: UIViewController {
        var controller: UIViewController = self
        while let next = controller.presentedViewController, !next.isBeingDismissed { controller = next }
        return controller
    }

    // MARK: WKNavigationDelegate

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if url.scheme == ContentScheme.scheme || ["about", "blob"].contains(url.scheme ?? "") { decisionHandler(.allow); return }
        if action.navigationType == .linkActivated { UIApplication.shared.open(url) }
        decisionHandler(.cancel)
    }
    /// The system took the page's memory back: start over; documents reopen from the recent files.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { bridge.reset(); load() }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        // Only a downloaded content can be missing or damaged: go back to the one that came with the app.
        if Content.shared.discardDownloaded() { load() }
    }
}
