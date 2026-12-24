import Foundation

/// The editing engine (ios/engine), which runs inside the app: iOS does not let an app start other programs. To
/// the shared code it is still the process it spawns on a computer (src/mobile/shims/child-process.ts).
final class Engine {
    static let shared = Engine()
    var emit: ((Int, String, String) -> Void)?
    private var running = Set<Int>()

    private static let callback: gcp_engine_callback = { id, kind, data, length in
        let text = data.map { String(decoding: UnsafeBufferPointer(start: $0, count: length), as: UTF8.self) } ?? ""
        DispatchQueue.main.async {
            guard Engine.shared.running.contains(Int(id)) else { return }
            if kind == 3 { Engine.shared.running.remove(Int(id)) }
            Engine.shared.emit?(Int(id), kind == 1 ? "stdout" : kind == 2 ? "stderr" : "exit", text)
        }
    }

    func start(_ id: Int, command: String, args: [String]) throws {
        guard (command as NSString).lastPathComponent.hasPrefix("pdfcraft-cli") else { throw FileError("ENOENT: programa não disponível: \(command)") }
        let list = String(decoding: try JSONSerialization.data(withJSONObject: args.map(FileStore.shared.enginePath)), as: UTF8.self)
        running.insert(id)
        guard gcp_engine_start(Int32(id), list, Self.callback) else { running.remove(id); throw FileError("ENOENT: o motor de edição não iniciou") }
    }
    func write(_ id: Int, _ text: String) throws {
        let bytes = Array(FileStore.shared.enginePath(text).utf8)
        guard gcp_engine_write(Int32(id), bytes, bytes.count) else { throw FileError("EPIPE: o processo terminou") }
    }
    func close(_ id: Int) { gcp_engine_close(Int32(id)) }
    func kill(_ id: Int) { gcp_engine_kill(Int32(id), Self.callback) }
    /// The page that listened is gone.
    func killAll() { let all = running; running = []; all.forEach { gcp_engine_kill(Int32($0), Self.callback) } }
}
