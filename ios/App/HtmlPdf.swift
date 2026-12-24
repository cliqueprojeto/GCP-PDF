import UIKit
import WebKit

/// HTML to PDF with the system's WebKit, for Word, Excel, PowerPoint, text and fiscal XML. Paper and margins come
/// with each job (src/mobile/apple-print.ts). Jobs run one at a time in a web view the person never sees, with no
/// scripts and no network.
final class HtmlPdf: NSObject, WKNavigationDelegate {
    struct Job { let path: String; let output: URL; let paper: CGSize; let margins: UIEdgeInsets; let done: (Error?) -> Void }

    private final class Pages: UIPrintPageRenderer {
        let paper: CGRect, printable: CGRect
        init(_ job: Job) { paper = CGRect(origin: .zero, size: job.paper); printable = paper.inset(by: job.margins) }
        override var paperRect: CGRect { paper }
        override var printableRect: CGRect { printable }
    }

    private weak var host: UIView?
    private var queue: [Job] = []
    private var view: WKWebView?
    private var turn = 0
    init(host: UIView) { self.host = host }

    func render(_ job: Job) { queue.append(job); if view == nil { next() } }

    private func next() {
        guard let job = queue.first else { return }
        turn += 1
        let current = turn
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(ContentScheme.shared, forURLScheme: ContentScheme.scheme)
        configuration.defaultWebpagePreferences.allowsContentJavaScript = false
        configuration.websiteDataStore = .nonPersistent()
        let view = WKWebView(frame: CGRect(x: 0, y: 0, width: job.paper.width / 0.75, height: job.paper.height / 0.75), configuration: configuration)
        view.navigationDelegate = self
        view.isUserInteractionEnabled = false
        self.view = view
        host?.insertSubview(view, at: 0)
        let path = job.path.split(separator: "/").map { $0.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "" }.joined(separator: "/")
        view.load(URLRequest(url: URL(string: "\(ContentScheme.scheme)://localhost/__fs/\(path)")!))
        DispatchQueue.main.asyncAfter(deadline: .now() + 180) { [weak self] in if self?.turn == current { self?.finish(FileError("A conversão excedeu o tempo limite.")) } }
    }
    private func finish(_ error: Error?) {
        guard view != nil else { return }
        view?.navigationDelegate = nil
        view?.removeFromSuperview()
        view = nil
        turn += 1
        queue.removeFirst().done(error)
        next()
    }

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.scheme == ContentScheme.scheme && action.navigationType == .other ? .allow : .cancel)
    }
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) { wait(view, 0) }
    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { finish(error) }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { finish(error) }
    func webViewWebContentProcessDidTerminate(_ view: WKWebView) { finish(FileError("O sistema interrompeu a conversão por falta de memória.")) }

    private func wait(_ view: WKWebView, _ attempt: Int) {
        guard view === self.view else { return }
        view.evaluateJavaScript("document.readyState==='complete'&&document.fonts.status==='loaded'&&[...document.images].every(i=>i.complete)") { [weak self] value, _ in
            guard let self, view === self.view else { return }
            if value as? Bool == true || attempt > 100 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { self.print(view) } }
            else { DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { self.wait(view, attempt + 1) } }
        }
    }
    private func print(_ view: WKWebView) {
        guard view === self.view, let job = queue.first else { return }
        let pages = Pages(job)
        pages.addPrintFormatter(view.viewPrintFormatter(), startingAtPageAt: 0)
        let count = pages.numberOfPages
        guard count > 0, UIGraphicsBeginPDFContextToFile(job.output.path, pages.paper, nil) else { finish(FileError("O sistema não conseguiu montar as páginas.")); return }
        pages.prepare(forDrawingPages: NSRange(location: 0, length: count))
        for page in 0..<count {
            UIGraphicsBeginPDFPage()
            pages.drawPage(at: page, in: pages.paper)
        }
        UIGraphicsEndPDFContext()
        finish(nil)
    }
}
