import AVFoundation
import CryptoKit
import PhotosUI
import UIKit
import UniformTypeIdentifiers
import UserNotifications
import VisionKit
import WebKit

/// Receives the posted requests of the page without keeping the bridge alive.
final class MessagePort: NSObject, WKScriptMessageHandler {
    private weak var bridge: Bridge?
    init(bridge: Bridge) { self.bridge = bridge }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.protocol == ContentScheme.scheme,
              let body = message.body as? [String: Any], let id = (body["id"] as? NSNumber)?.intValue, let method = body["method"] as? String else { return }
        let payload = (body["payload"] as? String).flatMap { try? JSONSerialization.jsonObject(with: Data($0.utf8)) as? [String: Any] } ?? [:]
        bridge?.request(id, method, payload)
    }
}

/// What the shared engine and interface may ask of the system: the same methods as NativeBridge.kt on Android.
/// Synchronous calls answer with `{"ok":true,"v":…}` or `{"ok":false,"e":"…"}`; requests answer later, by id.
final class Bridge: NSObject {
    private unowned let controller: WebViewController
    private let files = FileStore.shared
    private lazy var html = HtmlPdf(host: controller.view)
    /// Leaves the page that converts Word, Excel and PowerPoint ready before the first use.
    func prepareConversions() { html.prepare() }
    private lazy var pictures = Pictures(controller: controller)
    /// Delegates of the system screens on display, kept until they answer.
    private var pickers: [ObjectIdentifier: Picker] = [:]
    /// Rises when the page restarts: late answers for the old page are dropped.
    private var generation = 0

    init(controller: WebViewController) {
        self.controller = controller
        super.init()
        Engine.shared.emit = { [weak self] id, kind, text in self?.send(["type": "proc", "id": id, "kind": kind, "data": text]) }
    }

    func reset() { generation += 1; Engine.shared.killAll(); pickers = [:] }

    // MARK: messages to the page

    static func literal(_ value: Any) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: value, options: .fragmentsAllowed) else { return "null" }
        // Valid in JSON, but line ends in JavaScript of older systems.
        return String(decoding: data, as: UTF8.self).replacingOccurrences(of: "\u{2028}", with: "\\u2028").replacingOccurrences(of: "\u{2029}", with: "\\u2029")
    }
    private func send(_ message: [String: Any]) {
        let script = "window.__gcpNative&&window.__gcpNative.receive(\(Bridge.literal(Bridge.literal(message))))"
        let work = { self.controller.webView.evaluateJavaScript(script, completionHandler: nil) }
        if Thread.isMainThread { work() } else { DispatchQueue.main.async(execute: work) }
    }
    func emit(_ name: String, _ value: [String: Any]) { send(["type": "event", "name": name, "value": value]) }

    /// Answers one request once.
    fileprivate struct Reply {
        let bridge: Bridge, id: Int, generation: Int
        func callAsFunction(_ value: Any?) { deliver(["type": "resolve", "id": id, "ok": true, "v": value ?? NSNull()]) }
        func fail(_ error: Error) { deliver(["type": "resolve", "id": id, "ok": false, "e": error.localizedDescription]) }
        func attempt(_ body: () throws -> Any?) { do { let value = try body(); self(value) } catch { fail(error) } }
        private func deliver(_ message: [String: Any]) { SelfTest.note("resposta \(id)"); DispatchQueue.main.async { if bridge.generation == generation { bridge.send(message) } } }
    }

    // MARK: synchronous calls

    func answer(_ method: String, _ arguments: String) -> String {
        let args = (try? JSONSerialization.jsonObject(with: Data(arguments.utf8))) as? [Any] ?? []
        do { return Bridge.literal(["ok": true, "v": try call(method, args) ?? NSNull()]) }
        catch { return Bridge.literal(["ok": false, "e": error.localizedDescription]) }
    }

    private func call(_ method: String, _ args: [Any]) throws -> Any? {
        func text(_ n: Int) throws -> String { guard n < args.count, let value = args[n] as? String else { throw FileError("EINVAL: \(method)") }; return value }
        func number(_ n: Int) throws -> NSNumber { guard n < args.count, let value = args[n] as? NSNumber else { throw FileError("EINVAL: \(method)") }; return value }
        func flag(_ n: Int) -> Bool { n < args.count && (args[n] as? NSNumber)?.boolValue == true }
        switch method {
        case "info":
            if let step = args.first as? String { SelfTest.note(step) }
            return info()
        case "ready": controller.markReady(); return nil
        case "chrome": controller.setChrome(dark: flag(0)); return nil
        case "fullscreen": controller.setImmersive(flag(0)); return nil
        case "launches": return controller.takeLaunches()
        // An iPhone app does not close itself; the person leaves with the Home gesture.
        case "exit": return nil
        case "copyText": UIPasteboard.general.string = try text(0); return nil
        case "encrypt": return try Credentials.encrypt(text(0))
        case "decrypt": return try Credentials.decrypt(text(0))
        case "fsStat": return files.stat(try text(0))
        case "fsReaddir": return try files.readdir(text(0))
        case "fsRealpath": return try files.realpath(text(0))
        case "fsMkdir": try files.mkdir(text(0), recursive: flag(1)); return nil
        case "fsRm": try files.rm(text(0), recursive: flag(1), force: flag(2)); return nil
        case "fsRename": try files.rename(text(0), text(1)); return nil
        case "fsCopy": try files.copy(text(0), text(1)); return nil
        case "fsReadRange": return try files.readRange(text(0), offset: number(1).uint64Value, length: number(2).intValue).base64EncodedString()
        case "fsBegin": return try files.beginWrite(text(0), flag: text(1))
        case "fsChunk":
            guard let data = Data(base64Encoded: try text(1)) else { throw FileError("EINVAL: dados inválidos") }
            try files.writeChunk(number(0).intValue, data); return nil
        case "fsEnd": try files.endWrite(number(0).intValue, abort: flag(1)); return nil
        case "procStart":
            let list = try JSONSerialization.jsonObject(with: Data(text(2).utf8)) as? [String] ?? []
            SelfTest.note("motor \(list.first ?? "")")
            try Engine.shared.start(number(0).intValue, command: text(1), args: list); return nil
        case "procWrite": try Engine.shared.write(number(0).intValue, text(1)); return nil
        case "procEnd": try Engine.shared.close(number(0).intValue); return nil
        case "procKill": try Engine.shared.kill(number(0).intValue); return nil
        default: throw FileError("ENOSYS: chamada desconhecida: \(method)")
        }
    }

    private func info() -> [String: Any] {
        var system = utsname()
        uname(&system)
        let model = withUnsafeBytes(of: &system.machine) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }
        let version = ProcessInfo.processInfo.operatingSystemVersion
        return [
            "files": "/gcp/files", "cache": "/gcp/cache", "version": Content.shared.version, "sdk": version.majorVersion, "abi": "arm64-v8a",
            "locales": Locale.preferredLanguages, "model": "Apple \(model)", "webView": UIDevice.current.systemVersion,
            "dark": controller.traitCollection.userInterfaceStyle == .dark, "tablet": UIDevice.current.userInterfaceIdiom == .pad,
            "engine": true, "platform": "ios", "shell": Content.shell,
        ]
    }

    // MARK: requests

    func request(_ id: Int, _ method: String, _ input: [String: Any]) {
        let reply = Reply(bridge: self, id: id, generation: generation)
        let text = { (key: String) in input[key] as? String ?? "" }
        SelfTest.note("pedido \(id) \(method)")
        switch method {
        case "open": openDocuments(input, reply)
        case "save": saveDocument(name: text("name"), reply)
        case "folder": present(UIDocumentPickerViewController(forOpeningContentTypes: [.folder])) { urls in reply.attempt { urls.first.map(self.files.folderPath) } }
        case "camera": pictures.capture(input) { result in reply.attempt { try result.get() } }
        case "html-pdf": renderHtml(input, reply)
        case "print": printPdf(input, reply)
        case "share": share(input["paths"] as? [String] ?? [], title: text("title"), reply)
        case "external":
            guard let url = URL(string: text("url")), ["https", "http", "mailto"].contains(url.scheme ?? "") else { reply.fail(FileError("Endereço inválido.")); return }
            UIApplication.shared.open(url) { opened in opened ? reply(true) : reply.fail(FileError("Nenhum aplicativo abre este endereço.")) }
        case "fetch": Task { do { reply(try await Network.fetch(input)) } catch { reply.fail(error) } }
        case "download":
            Task {
                do { reply(try await Network.download(text("url"), name: text("name")) { done, total in self.emit("download", ["id": id, "done": done, "total": total]) }) }
                catch { reply.fail(error) }
            }
        case "apply-content":
            let path = text("path"), version = text("version"), current = generation
            DispatchQueue.global(qos: .userInitiated).async {
                do {
                    try Content.shared.install(self.files.location(path), version: version)
                    try? self.files.rm(path, recursive: false, force: true)
                    // The page restarts from the new content; there is no one left to answer.
                    DispatchQueue.main.async { if self.generation == current { self.reset(); self.controller.load() } }
                } catch { reply.fail(error) }
            }
        case "sideload":
            guard let url = URL(string: text("url")), url.scheme == "https" else { reply.fail(FileError("Endereço inválido.")); return }
            sideload(url, reply)
        case "permissions": Task { reply(await permissions()) }
        case "permission": Task { do { reply(try await ask(text("id"))) } catch { reply.fail(error) } }
        default: reply.fail(FileError("Pedido desconhecido: \(method)"))
        }
    }

    // MARK: system screens

    /// Presents a document picker and answers with what was chosen (nothing when cancelled).
    private func present(_ screen: UIDocumentPickerViewController, _ done: @escaping ([URL]) -> Void) {
        let key = ObjectIdentifier(screen)
        let picker = Picker { [weak self] urls in self?.pickers[key] = nil; done(urls) }
        pickers[key] = picker
        screen.delegate = picker
        screen.shouldShowFileExtensions = true
        controller.top.present(screen, animated: true)
        screen.presentationController?.delegate = picker
    }
    private final class Picker: NSObject, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
        private var done: (([URL]) -> Void)?
        init(_ done: @escaping ([URL]) -> Void) { self.done = done }
        private func finish(_ urls: [URL]) { let answer = done; done = nil; answer?(urls) }
        func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { finish(urls) }
        func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finish([]) }
        func presentationControllerDidDismiss(_ controller: UIPresentationController) { finish([]) }
    }

    private func openDocuments(_ input: [String: Any], _ reply: Reply) {
        let extensions = input["extensions"] as? [String] ?? []
        var types = extensions.contains("*") ? [] : extensions.compactMap { UTType(filenameExtension: $0) }
        if types.count < extensions.count || types.isEmpty { types = [.item] }
        let screen = UIDocumentPickerViewController(forOpeningContentTypes: types)
        screen.allowsMultipleSelection = input["multiple"] as? Bool == true
        present(screen) { urls in reply(urls.map(self.files.documentPath)) }
    }

    /// The system creates the file where the person chooses; the engine then replaces its content.
    private func saveDocument(name: String, _ reply: Reply) {
        reply.checking {
            let folder = files.cache.appendingPathComponent("novo-" + UUID().uuidString, isDirectory: true)
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let draft = folder.appendingPathComponent(name.isEmpty ? "documento.pdf" : name.replacingOccurrences(of: "/", with: "-"))
            try Data().write(to: draft)
            present(UIDocumentPickerViewController(forExporting: [draft], asCopy: true)) { urls in
                try? FileManager.default.removeItem(at: folder)
                reply(urls.first.map(self.files.documentPath))
            }
        }
    }

    private func share(_ paths: [String], title: String, _ reply: Reply) {
        reply.checking {
            let sheet = UIActivityViewController(activityItems: try paths.map(files.location), applicationActivities: nil)
            sheet.title = title
            anchor(sheet.popoverPresentationController)
            // Answered when the sheet closes: the caller may remove temporary files only then.
            sheet.completionWithItemsHandler = { activity, _, _, _ in if activity == nil || sheet.presentingViewController == nil { reply(true) } }
            controller.top.present(sheet, animated: true)
        }
    }
    private func anchor(_ popover: UIPopoverPresentationController?) {
        popover?.sourceView = controller.view
        popover?.sourceRect = CGRect(x: controller.view.bounds.midX, y: controller.view.bounds.midY, width: 0, height: 0)
        popover?.permittedArrowDirections = []
    }

    // MARK: PDF

    private func renderHtml(_ input: [String: Any], _ reply: Reply) {
        let number = { (key: String) in CGFloat((input[key] as? NSNumber)?.doubleValue ?? 0) }
        reply.checking {
            let job = HtmlPdf.Job(path: input["path"] as? String ?? "", output: try files.location(input["output"] as? String ?? ""), paper: CGSize(width: number("width"), height: number("height")),
                                  script: input["script"] as? String ?? "") { error in
                if let error { reply.fail(error) } else { reply(true) }
            }
            html.render(job)
        }
    }

    private func printPdf(_ input: [String: Any], _ reply: Reply) {
        reply.checking {
            let data = try files.read(input["path"] as? String ?? "")
            guard UIPrintInteractionController.canPrint(data) else { throw FileError("O sistema não consegue imprimir este documento.") }
            let details = UIPrintInfo.printInfo()
            details.jobName = input["name"] as? String ?? "GCP-PDF"
            details.outputType = input["color"] as? Bool == false ? .grayscale : .general
            let printer = UIPrintInteractionController.shared
            printer.printInfo = details
            printer.printingItem = data
            let done: UIPrintInteractionController.CompletionHandler = { _, _, error in if let error { reply.fail(error) } else { reply(true) } }
            let shown = UIDevice.current.userInterfaceIdiom == .pad
                ? printer.present(from: CGRect(x: controller.view.bounds.midX, y: controller.view.bounds.midY, width: 1, height: 1), in: controller.view, animated: true, completionHandler: done)
                : printer.present(animated: true, completionHandler: done)
            if !shown { throw FileError("Não foi possível abrir a impressão.") }
        }
    }

    // MARK: permissions

    private func permissions() async -> [[String: String]] {
        let camera = AVCaptureDevice.authorizationStatus(for: .video), notices = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        return [
            ["id": "camera", "state": camera == .authorized ? "granted" : camera == .notDetermined ? "ask" : "denied"],
            ["id": "notifications", "state": notices == .notDetermined ? "ask" : notices == .denied ? "denied" : "granted"],
        ]
    }
    /// Asks, or opens the app's own page in Settings when the system no longer lets the app ask.
    @MainActor private func ask(_ id: String) async throws -> Bool {
        let state = await permissions().first { $0["id"] == id }?["state"]
        if state == "denied" { return await UIApplication.shared.open(URL(string: UIApplication.openSettingsURLString)!) }
        var granted = state == "granted"
        if state == "ask" {
            granted = id == "camera" ? await AVCaptureDevice.requestAccess(for: .video) : try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
            if id == "notifications", granted { Notices.schedule() }
        }
        emit("permissions", [:])
        return granted
    }

    // MARK: new native version

    private func sideload(_ url: URL, _ reply: Reply) {
        let stores = StoreApp.installed()
        if stores.count == 1 { stores[0].install(url); reply(true); return }
        let sheet = UIAlertController(title: "Instalar a nova versão", message: stores.isEmpty ? "Baixe o arquivo e abra-o no aplicativo que instalou o GCP-PDF." : "Escolha o aplicativo que instalou o GCP-PDF.", preferredStyle: .alert)
        for store in stores { sheet.addAction(UIAlertAction(title: store.name, style: .default) { _ in store.install(url); reply(true) }) }
        sheet.addAction(UIAlertAction(title: "Baixar o arquivo", style: .default) { _ in UIApplication.shared.open(url); reply(true) })
        sheet.addAction(UIAlertAction(title: "Agora não", style: .cancel) { _ in reply(false) })
        controller.top.present(sheet, animated: true)
    }
}

private extension Bridge.Reply {
    /// Starts something that answers by itself later; only a failure to start is answered here.
    func checking(_ body: () throws -> Void) { do { try body() } catch { fail(error) } }
}

/// AI providers and update checks, without the browser's cross-origin limits, as on the computer.
enum Network {
    private final class Redirects: NSObject, URLSessionTaskDelegate {
        let follow: Bool
        init(follow: Bool) { self.follow = follow }
        func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest: URLRequest) async -> URLRequest? { follow ? newRequest : nil }
    }
    private static let session: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
        configuration.httpCookieStorage = nil
        return URLSession(configuration: configuration)
    }()

    static func fetch(_ input: [String: Any]) async throws -> [String: Any] {
        guard let url = URL(string: input["url"] as? String ?? ""), url.scheme == "https" || url.scheme == "http" && ["127.0.0.1", "localhost", "[::1]", "::1"].contains(url.host ?? "")
        else { throw FileError("Use HTTPS ou um servidor local.") }
        var request = URLRequest(url: url, timeoutInterval: ((input["timeout"] as? NSNumber)?.doubleValue ?? 180_000) / 1000)
        request.httpMethod = input["method"] as? String ?? "GET"
        for (name, value) in input["headers"] as? [String: String] ?? [:] { request.setValue(value, forHTTPHeaderField: name) }
        if let body = input["body"] as? String, !body.isEmpty { request.httpBody = Data(base64Encoded: body) }
        let (data, answer) = try await session.data(for: request, delegate: Redirects(follow: input["redirect"] as? String ?? "follow" == "follow"))
        guard let response = answer as? HTTPURLResponse else { throw FileError("Resposta inválida.") }
        var headers: [String: String] = [:]
        for (name, value) in response.allHeaderFields { headers["\(name)".lowercased()] = "\(value)" }
        return ["status": response.statusCode, "statusText": HTTPURLResponse.localizedString(forStatusCode: response.statusCode), "url": response.url?.absoluteString ?? url.absoluteString,
                "headers": headers, "body": data.base64EncodedString()]
    }

    private final class Transfer: NSObject, URLSessionDownloadDelegate {
        let target: URL, progress: (Int64, Int64) -> Void
        var waiter: CheckedContinuation<Void, Error>?
        private var last: Int64 = 0
        private var failure: Error?
        init(_ target: URL, _ progress: @escaping (Int64, Int64) -> Void) { self.target = target; self.progress = progress }
        func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData: Int64, totalBytesWritten done: Int64, totalBytesExpectedToWrite total: Int64) {
            if done - last > 512 * 1024 { last = done; progress(done, total) }
        }
        func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
            do {
                let status = (downloadTask.response as? HTTPURLResponse)?.statusCode ?? 0
                guard status == 200 else { throw FileError("O download respondeu \(status).") }
                try? FileManager.default.removeItem(at: target)
                try FileManager.default.moveItem(at: location, to: target)
            } catch { failure = error }
        }
        func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
            if let error = error ?? failure { waiter?.resume(throwing: error) } else { waiter?.resume() }
            waiter = nil
        }
    }
    static func download(_ address: String, name: String, _ progress: @escaping (Int64, Int64) -> Void) async throws -> [String: Any] {
        guard let url = URL(string: address), url.scheme == "https" else { throw FileError("Use HTTPS.") }
        let folder = FileStore.shared.cache.appendingPathComponent("updates", isDirectory: true), file = name.replacingOccurrences(of: "/", with: "_")
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let target = folder.appendingPathComponent(file), transfer = Transfer(target, progress)
        let session = URLSession(configuration: .ephemeral, delegate: transfer, delegateQueue: nil)
        defer { session.finishTasksAndInvalidate() }
        try await withCheckedThrowingContinuation { (waiter: CheckedContinuation<Void, Error>) in transfer.waiter = waiter; session.downloadTask(with: url).resume() }
        let handle = try FileHandle(forReadingFrom: target)
        defer { try? handle.close() }
        var digest = SHA256(), size = 0
        while let part = try handle.read(upToCount: 1 << 20), !part.isEmpty { digest.update(data: part); size += part.count }
        return ["path": "/gcp/cache/updates/" + file, "size": size, "sha256": digest.finalize().map { String(format: "%02x", $0) }.joined()]
    }
}
