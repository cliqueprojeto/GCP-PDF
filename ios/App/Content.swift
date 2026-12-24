import Compression
import Foundation

/// The interface and the JavaScript engines: a folder with `www` and `app`. One comes inside the app; an update
/// downloads a newer one, used while the native part of the app (`shell`) stays the same.
final class Content {
    static let shared = Content()
    /// Raise it when the native part changes in a way the content depends on (docs in ios/README.md). It is also
    /// in ios/shell.txt, which names the published files.
    static let shell = Int((Bundle.main.url(forResource: "content/conteudo", withExtension: "json").flatMap { try? Data(contentsOf: $0) }).flatMap { Info.decode($0)?.shell } ?? 0)

    struct Info: Codable {
        let version: String
        let shell: Int
        static func decode(_ data: Data) -> Info? { try? JSONDecoder().decode(Info.self, from: data) }
        static func read(_ folder: URL) -> Info? { (try? Data(contentsOf: folder.appendingPathComponent("conteudo.json"))).flatMap(decode) }
    }

    private let bundled = Bundle.main.resourceURL!.appendingPathComponent("content", isDirectory: true).resolvingSymlinksInPath()
    private let manager = FileManager.default
    private let defaults = UserDefaults.standard
    private let lock = NSLock()
    private var chosen: URL?
    private var folder: URL { FileStore.shared.support.appendingPathComponent("conteudo", isDirectory: true) }
    private static let attempts = "content.attempts"

    var root: URL {
        lock.lock(); defer { lock.unlock() }
        if chosen == nil { chosen = newest() }
        return chosen!
    }
    var version: String { Info.read(root)?.version ?? "0.0.0" }

    static func newer(_ a: String, _ b: String) -> Bool {
        let parts = { (v: String) in v.split(whereSeparator: { ".-".contains($0) }).prefix(3).map { Int($0) ?? 0 } }
        return parts(b).lexicographicallyPrecedes(parts(a))
    }

    private func newest() -> URL {
        let base = Info.read(bundled)
        var best = bundled, bestVersion = base?.version ?? "0.0.0"
        for candidate in (try? manager.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? [] {
            guard let info = Info.read(candidate), info.shell == base?.shell, Content.newer(info.version, bestVersion) else { try? manager.removeItem(at: candidate); continue }
            if best != bundled { try? manager.removeItem(at: best) }
            best = candidate; bestVersion = info.version
        }
        return best
    }

    /// A downloaded content that twice fails to start is dropped: the app never gets stuck in a bad update.
    func beginStart() {
        lock.lock(); chosen = nil; lock.unlock()
        guard root != bundled else { return }
        let failures = defaults.integer(forKey: Self.attempts)
        if failures >= 2 { _ = discardDownloaded() } else { defaults.set(failures + 1, forKey: Self.attempts) }
    }
    func confirmStart() { defaults.removeObject(forKey: Self.attempts) }
    func discardDownloaded() -> Bool {
        guard root != bundled else { return false }
        try? manager.removeItem(at: folder)
        defaults.removeObject(forKey: Self.attempts)
        lock.lock(); chosen = bundled; lock.unlock()
        return true
    }

    /// Unpacks a verified download beside the current content; the next `load()` uses it.
    func install(_ archive: URL, version: String) throws {
        let staging = FileStore.shared.cache.appendingPathComponent("conteudo-" + UUID().uuidString, isDirectory: true)
        defer { try? manager.removeItem(at: staging) }
        try Zip.extract(archive, to: staging)
        guard let info = Info.read(staging), info.version == version, info.shell == Content.shell, manager.fileExists(atPath: staging.appendingPathComponent("www/index.html").path)
        else { throw FileError("O pacote da atualização não serve para esta instalação.") }
        try manager.createDirectory(at: folder, withIntermediateDirectories: true)
        var target = folder.appendingPathComponent(version, isDirectory: true)
        try? manager.removeItem(at: target)
        try manager.moveItem(at: staging, to: target)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? target.setResourceValues(values)
        defaults.removeObject(forKey: Self.attempts)
    }
}

/// Reads the plain ZIP files scripts/build-ios.mjs writes (stored or deflated entries, no encryption, no ZIP64).
enum Zip {
    static func extract(_ file: URL, to folder: URL) throws {
        let data = try Data(contentsOf: file, options: .mappedIfSafe), damaged = FileError("O pacote da atualização está danificado.")
        func number(_ at: Int, _ size: Int) throws -> Int {
            guard at >= 0, at + size <= data.count else { throw damaged }
            return (0..<size).reduce(0) { $0 | Int(data[data.startIndex + at + $1]) << (8 * $1) }
        }
        // End of central directory: the last 22 bytes (these files carry no comment).
        let end = data.count - 22
        guard try number(end, 4) == 0x0605_4b50 else { throw damaged }
        let count = try number(end + 10, 2)
        var at = try number(end + 16, 4)
        let root = folder.standardizedFileURL.path + "/"
        for _ in 0..<count {
            guard try number(at, 4) == 0x0201_4b50 else { throw damaged }
            let method = try number(at + 10, 2), packed = try number(at + 20, 4), size = try number(at + 24, 4)
            let nameLength = try number(at + 28, 2), extra = try number(at + 30, 2), comment = try number(at + 32, 2), header = try number(at + 42, 4)
            guard at + 46 + nameLength <= data.count, let name = String(data: data.subdata(in: at + 46..<at + 46 + nameLength), encoding: .utf8) else { throw damaged }
            at += 46 + nameLength + extra + comment
            let target = folder.appendingPathComponent(name).standardizedFileURL
            guard target.path.hasPrefix(root) else { throw damaged }
            if name.hasSuffix("/") { continue }
            let start = try header + 30 + number(header + 26, 2) + number(header + 28, 2)
            guard start + packed <= data.count, size <= 512 << 20 else { throw damaged }
            let bytes = data.subdata(in: start..<start + packed)
            let content: Data
            if method == 0 { content = bytes }
            else if method == 8 {
                // COMPRESSION_ZLIB is raw DEFLATE, what ZIP stores.
                var output = Data(count: size)
                let written = size == 0 ? 0 : output.withUnsafeMutableBytes { out in bytes.withUnsafeBytes { input in
                    compression_decode_buffer(out.bindMemory(to: UInt8.self).baseAddress!, size, input.bindMemory(to: UInt8.self).baseAddress!, packed, nil, COMPRESSION_ZLIB)
                } }
                guard written == size else { throw damaged }
                content = output
            } else { throw damaged }
            guard content.count == size else { throw damaged }
            try FileManager.default.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
            try content.write(to: target)
        }
    }
}
