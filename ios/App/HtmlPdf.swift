import PDFKit
import UIKit
import WebKit

/// HTML to PDF with the system's WebKit, for Word, Excel, PowerPoint, text and fiscal XML. The job's script lays the
/// sheets out side by side (src/mobile/apple-print.ts) and says how many there are; each one is drawn as a vector PDF
/// page. Jobs run one at a time in a web view the person never sees; the document's own scripts and the network are off.
final class HtmlPdf: NSObject, WKNavigationDelegate {
    struct Job { let path: String; let output: URL; let paper: CGSize; let script: String; let done: (Error?) -> Void }
    private struct Sheets: Decodable { let pages: Int; let width: CGFloat; let height: CGFloat }

    private weak var host: UIView?
    private var queue: [Job] = []
    private var view: WKWebView?
    private var turn = 0
    private var started = false
    private var retries = 0
    init(host: UIView) { self.host = host }

    func render(_ job: Job) { queue.append(job); if view == nil { next() } }

    private func next() {
        guard let job = queue.first else { return }
        turn += 1
        let current = turn
        started = false
        SelfTest.note("conversão: início \(job.path)")
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(ContentScheme.shared, forURLScheme: ContentScheme.scheme)
        configuration.defaultWebpagePreferences.allowsContentJavaScript = false
        configuration.websiteDataStore = .nonPersistent()
        let view = WKWebView(frame: CGRect(x: 0, y: 0, width: job.paper.width / 0.75, height: job.paper.height / 0.75), configuration: configuration)
        view.navigationDelegate = self
        view.isUserInteractionEnabled = false
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.backgroundColor = .clear
        self.view = view
        host?.insertSubview(view, at: 0)
        let path = job.path.split(separator: "/").map { $0.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "" }.joined(separator: "/")
        view.load(URLRequest(url: URL(string: "\(ContentScheme.scheme)://localhost/__fs/\(path)")!))
        // The system sometimes takes long to give the page a process, or never does: a fresh one starts at once.
        if retries < 2 {
            DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [weak self] in
                guard let self, self.turn == current, !self.started else { return }
                SelfTest.note("conversão: a página não começou; de novo")
                self.retries += 1
                self.discard()
                self.next()
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 180) { [weak self] in if self?.turn == current { self?.finish(FileError("A conversão excedeu o tempo limite.")) } }
    }
    private func finish(_ error: Error?) {
        guard view != nil else { return }
        SelfTest.note("conversão: fim \(error?.localizedDescription ?? "")")
        discard()
        retries = 0
        turn += 1
        queue.removeFirst().done(error)
        next()
    }

    private func discard() {
        view?.navigationDelegate = nil
        view?.stopLoading()
        view?.removeFromSuperview()
        view = nil
    }

    func webView(_ view: WKWebView, didCommit navigation: WKNavigation!) { started = true; SelfTest.note("conversão: página recebida") }
    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.scheme == ContentScheme.scheme && action.navigationType == .other ? .allow : .cancel)
    }
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) { SelfTest.note("conversão: página carregada"); wait(view, 0) }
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
        SelfTest.note("conversão: fontes prontas")
        view.evaluateJavaScript(job.script) { [weak self] value, error in
            guard let self, view === self.view else { return }
            guard let text = value as? String, let sheets = try? JSONDecoder().decode(Sheets.self, from: Data(text.utf8)), sheets.pages > 0 else {
                self.finish(error ?? FileError("O sistema não conseguiu montar as páginas.")); return
            }
            SelfTest.note("conversão: \(sheets.pages) folhas")
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { self.draw(view, sheets, into: PDFDocument()) }
        }
    }
    private func draw(_ view: WKWebView, _ sheets: Sheets, into document: PDFDocument) {
        guard view === self.view, let job = queue.first else { return }
        let page = document.pageCount
        if page == sheets.pages {
            finish(document.write(to: job.output) ? nil : FileError("Não foi possível gravar as páginas convertidas.")); return
        }
        let area = WKPDFConfiguration()
        area.rect = CGRect(x: CGFloat(page) * sheets.width, y: 0, width: sheets.width, height: sheets.height)
        view.createPDF(configuration: area) { [weak self] result in
            guard let self, view === self.view else { return }
            switch result {
            case .failure(let error): self.finish(error)
            case .success(let data):
                guard let sheet = PDFDocument(data: data)?.page(at: 0) else { self.finish(FileError("O sistema não conseguiu desenhar a página \(page + 1).")); return }
                document.insert(sheet, at: page)
                self.draw(view, sheets, into: document)
            }
        }
    }
}
