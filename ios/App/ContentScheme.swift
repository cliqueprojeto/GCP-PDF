import Foundation
import WebKit

/// The app's own address, `gcp-pdf://localhost/…`: `/app/…` is the interface and `/__fs/<path>` a file of the engine.
final class ContentScheme: NSObject, WKURLSchemeHandler {
    static let shared = ContentScheme()
    static let scheme = "gcp-pdf"
    private let queue = DispatchQueue(label: "gcp.content", qos: .userInitiated, attributes: .concurrent)
    /// Requests still wanted; touched on the main thread only, where WebKit starts and stops them.
    private var active = Set<ObjectIdentifier>()

    private static let types = [
        "html": "text/html", "htm": "text/html", "css": "text/css", "js": "text/javascript", "mjs": "text/javascript", "json": "application/json",
        "wasm": "application/wasm", "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "svg": "image/svg+xml", "pdf": "application/pdf",
        "ttf": "font/ttf", "otf": "font/otf", "woff2": "font/woff2",
    ]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        let id = ObjectIdentifier(task)
        active.insert(id)
        guard let url = task.request.url else { return }
        // URL.path decodes the percent escapes once, as the page encoded each part once.
        let path = URLComponents(url: url, resolvingAgainstBaseURL: false)?.path ?? url.path
        queue.async {
            do {
                let target: String
                if path.hasPrefix("/__fs/") { target = String(path.dropFirst(5)) }
                else if path.hasPrefix("/app/") { target = "/android_asset/" + path.dropFirst(5) }
                else { throw FileError("ENOENT: \(path)") }
                let data = try FileStore.shared.read(target)
                let mime = Self.types[(target as NSString).pathExtension.lowercased()] ?? "application/octet-stream"
                self.answer(task, id, url, 200, mime, data)
            } catch {
                self.answer(task, id, url, 404, "text/plain; charset=utf-8", Data(error.localizedDescription.utf8))
            }
        }
    }

    private func answer(_ task: WKURLSchemeTask, _ id: ObjectIdentifier, _ url: URL, _ status: Int, _ mime: String, _ data: Data) {
        let headers = ["Content-Type": mime, "Content-Length": String(data.count), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"]
        let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers)!
        DispatchQueue.main.async {
            guard self.active.contains(id) else { return }
            task.didReceive(response)
            task.didReceive(data)
            task.didFinish()
            self.active.remove(id)
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) { active.remove(ObjectIdentifier(task)) }
}
