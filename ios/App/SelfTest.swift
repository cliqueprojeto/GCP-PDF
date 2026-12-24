import UIKit

/// Automated checks in the simulator (scripts/test-ios.mjs): runs the script named by GCP_TEST inside the page and
/// writes its answer. Compiled out of the published app.
enum SelfTest {
    /// A document outside the app's folders, as if another app had opened it here.
    static var document: String? {
        #if DEBUG
        return ProcessInfo.processInfo.environment["GCP_TEST_OPEN"].map { FileStore.shared.documentPath(for: URL(fileURLWithPath: $0)) }
        #else
        return nil
        #endif
    }

    /// One line of the run's timeline, with the seconds since the app started; the test prints it.
    static func note(_ text: @autoclosure () -> String) {
        #if DEBUG
        guard let result = ProcessInfo.processInfo.environment["GCP_TEST_RESULT"] else { return }
        let line = String(format: "%.1f %@\n", ProcessInfo.processInfo.systemUptime - started, text())
        notes.async {
            let path = result + ".tempos"
            if let file = FileHandle(forWritingAtPath: path) { file.seekToEndOfFile(); file.write(Data(line.utf8)); try? file.close() }
            else { try? Data(line.utf8).write(to: URL(fileURLWithPath: path)) }
        }
        #endif
    }
    #if DEBUG
    private static let started = ProcessInfo.processInfo.systemUptime
    private static let notes = DispatchQueue(label: "tempos")
    private static func watchMainThread(_ last: TimeInterval) {
        let now = ProcessInfo.processInfo.systemUptime
        if now - last > 2 { note("aplicativo parado por \(Int(now - last)) s") }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { watchMainThread(now) }
    }
    #endif

    static func run(in controller: WebViewController) {
        #if DEBUG
        let environment = ProcessInfo.processInfo.environment
        guard let script = environment["GCP_TEST"], let result = environment["GCP_TEST_RESULT"], let source = try? String(contentsOfFile: script, encoding: .utf8) else { return }
        watchMainThread(ProcessInfo.processInfo.systemUptime)
        controller.webView.callAsyncJavaScript(source, arguments: ["externo": document ?? ""], in: nil, in: .page) { answer in
            let text: String
            switch answer {
            case .success(let value): text = value as? String ?? "{\"fatal\":\"sem resposta\"}"
            case .failure(let error): text = "{\"fatal\":\(Bridge.literal("\(error)"))}"
            }
            try? text.write(toFile: result, atomically: true, encoding: .utf8)
        }
        #endif
    }
}
