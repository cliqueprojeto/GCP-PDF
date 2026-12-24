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

    static func run(in controller: WebViewController) {
        #if DEBUG
        let environment = ProcessInfo.processInfo.environment
        guard let script = environment["GCP_TEST"], let result = environment["GCP_TEST_RESULT"], let source = try? String(contentsOfFile: script, encoding: .utf8) else { return }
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
