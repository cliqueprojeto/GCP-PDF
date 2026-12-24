import CryptoKit
import Foundation
import UniformTypeIdentifiers

/// An error whose text starts with the Node code the engine expects (ENOENT, EEXIST, EACCES…).
struct FileError: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

/// The one owner of path interpretation for the shared engine. Paths are POSIX strings:
///  - `/gcp/files/…`, `/gcp/cache/…`: the app's own folders. Their real address changes when the app is installed
///    again, so saved paths (recent files) never carry it;
///  - `/android_asset/…`: read-only content of the app (the name the shared code uses on every phone);
///  - `/saf/ios-<id>~<place>/<name>`: a document the person picked or opened from another app;
///  - `/safdir/ios-<id>~<place>[/<name>]`: a folder the person picked and the files directly in it.
/// The id finds the bookmark that lets the app reach the document again. Temporary files written next to a
/// document (`<name>.gcp-<uuid>.tmp`) live in the cache and are copied into it on rename.
final class FileStore {
    static let shared = FileStore()
    enum Target { case real(URL), asset(URL), document(URL, String), folder(URL), child(URL, String) }

    /// Shown in the Files app as "GCP-PDF".
    let files = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].resolvingSymlinksInPath()
    let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].resolvingSymlinksInPath()
    let cache = FileManager.default.temporaryDirectory.resolvingSymlinksInPath().appendingPathComponent("gcp", isDirectory: true)
    private let manager = FileManager.default
    private let lock = NSRecursiveLock()
    private var bookmarks: [String: Data] = [:]
    private var open: [String: URL] = [:]
    private var writers: [Int: (handle: FileHandle, temporary: URL, target: Target, append: Bool)] = [:]
    private var nextWriter = 1
    private var bookmarkFile: URL { support.appendingPathComponent("documentos.plist") }
    private var siblings: URL { cache.appendingPathComponent("saf-tmp", isDirectory: true) }

    func prepare() {
        // Work folders of a previous run (engine copies, conversions, camera shots) are not kept.
        try? manager.removeItem(at: cache)
        for folder in [support, siblings] { try? manager.createDirectory(at: folder, withIntermediateDirectories: true) }
        bookmarks = (try? Data(contentsOf: bookmarkFile)).flatMap { try? PropertyListDecoder().decode([String: Data].self, from: $0) } ?? [:]
    }

    // MARK: paths

    /// Settings and signatures live out of the folder shown in Files; everything else under `/gcp/files` is in it.
    private var roots: [(String, URL)] { [("/gcp/files/userData", support.appendingPathComponent("userData", isDirectory: true)), ("/gcp/files", files), ("/gcp/cache", cache)] }

    private func within(_ path: String, _ prefix: String) -> String? {
        path == prefix ? "" : path.hasPrefix(prefix + "/") ? String(path.dropFirst(prefix.count + 1)) : nil
    }

    func resolve(_ path: String) throws -> Target {
        let clean = path.count > 1 && path.hasSuffix("/") ? String(path.dropLast()) : path
        guard !clean.split(separator: "/").contains("..") else { throw FileError("EACCES: caminho inválido") }
        for (prefix, root) in roots { if let rest = within(clean, prefix) { return .real(rest.isEmpty ? root : root.appendingPathComponent(rest)) } }
        if let rest = within(clean, "/android_asset") { return .asset(rest.isEmpty ? Content.shared.root : Content.shared.root.appendingPathComponent(rest)) }
        if clean.hasPrefix("/System/Library/Fonts") { return .asset(URL(fileURLWithPath: clean)) }
        for (prefix, folder) in [("/saf", false), ("/safdir", true)] {
            guard let rest = within(clean, prefix) else { continue }
            let parts = rest.split(separator: "/", maxSplits: 1).map(String.init)
            let name = parts.count > 1 ? parts[1] : ""
            guard let id = parts.first.flatMap(Self.id) else { throw FileError("ENOENT: \(path)") }
            if Self.isTemporary(name) { return .real(siblings.appendingPathComponent(id + "-" + name.replacingOccurrences(of: "/", with: "_"))) }
            let url = try reach(id)
            if !folder { return .document(url, name) }
            if name.isEmpty { return .folder(url) }
            if name.contains("/") { throw FileError("EACCES: só é possível gravar diretamente na pasta escolhida") }
            return .child(url, name)
        }
        throw FileError("EACCES: caminho fora da área do aplicativo: \(path)")
    }

    private static func id(_ part: String) -> String? {
        guard part.hasPrefix("ios-") else { return nil }
        let id = part.dropFirst(4).prefix { $0 != "~" }
        return id.count == 24 && id.allSatisfy(\.isHexDigit) ? String(id) : nil
    }
    private static func isTemporary(_ name: String) -> Bool { name.range(of: #"^.+\.gcp-[0-9a-fA-F-]+\.tmp$"#, options: .regularExpression) != nil }

    /// The real address of a path the engine will open by itself (it only works inside the app's folders).
    func enginePath(_ text: String) -> String {
        roots.reduce(text) { $0.replacingOccurrences(of: $1.0, with: $1.1.path) }
    }

    private func reach(_ id: String) throws -> URL {
        lock.lock(); defer { lock.unlock() }
        if let url = open[id] { return url }
        guard let data = bookmarks[id] else { throw FileError("ENOENT: o acesso a este arquivo não está mais disponível. Abra-o de novo.") }
        var stale = false
        guard let url = try? URL(resolvingBookmarkData: data, bookmarkDataIsStale: &stale) else { throw FileError("ENOENT: o arquivo foi movido, renomeado ou apagado. Abra-o de novo.") }
        // Kept open while the app runs: the engine reads and saves the document many times.
        _ = url.startAccessingSecurityScopedResource()
        if stale, let fresh = try? url.bookmarkData() { bookmarks[id] = fresh; saveBookmarks() }
        open[id] = url
        return url
    }
    private func saveBookmarks() { if let data = try? PropertyListEncoder().encode(bookmarks) { try? data.write(to: bookmarkFile, options: .atomic) } }

    private func remember(_ url: URL) -> String {
        let standard = url.resolvingSymlinksInPath()
        let id = SHA256.hash(data: Data(standard.path.utf8)).prefix(12).map { String(format: "%02x", $0) }.joined()
        lock.lock(); defer { lock.unlock() }
        if open[id] == nil { _ = url.startAccessingSecurityScopedResource(); open[id] = url }
        if let data = try? url.bookmarkData() { bookmarks[id] = data; saveBookmarks() }
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-_.!*'()"))
        return "ios-\(id)~" + (Self.place(standard.deletingLastPathComponent()).addingPercentEncoding(withAllowedCharacters: allowed) ?? "")
    }

    /// Where a folder is, with the names the Files app uses.
    private static func place(_ folder: URL) -> String {
        let path = folder.path
        func tail(_ marker: String, _ name: String) -> String? {
            guard let range = path.range(of: marker) else { return nil }
            return ([name] + path[range.upperBound...].split(separator: "/").map(String.init)).joined(separator: " › ")
        }
        return tail("/com~apple~CloudDocs", "iCloud Drive") ?? tail("/File Provider Storage", "No meu dispositivo") ?? folder.lastPathComponent
    }

    /// The path of a document opened by the person, wherever it is.
    func documentPath(for url: URL) -> String {
        let standard = url.resolvingSymlinksInPath().path
        for (prefix, root) in roots { if let rest = within(standard, root.path), !rest.isEmpty { return prefix + "/" + rest } }
        return "/saf/" + remember(url) + "/" + url.lastPathComponent
    }
    func folderPath(for url: URL) -> String {
        let standard = url.resolvingSymlinksInPath().path
        for (prefix, root) in roots { if let rest = within(standard, root.path) { return rest.isEmpty ? prefix : prefix + "/" + rest } }
        // A folder is named by itself, not by the one that holds it.
        let kept = remember(url).split(separator: "~", maxSplits: 1)[0]
        let allowed = CharacterSet.alphanumerics.union(CharacterSet(charactersIn: "-_.!*'()"))
        return "/safdir/\(kept)~" + (Self.place(url.resolvingSymlinksInPath()).addingPercentEncoding(withAllowedCharacters: allowed) ?? "")
    }

    /// The path names the document itself (its own name, or that name with an extension the app added).
    private func same(_ url: URL, _ name: String) -> Bool {
        let actual = url.lastPathComponent
        return name.isEmpty || name == actual || name.hasPrefix(actual) || actual.hasPrefix((name as NSString).deletingPathExtension)
    }

    /// The file behind a path, to hand to a system screen (share, print).
    func location(_ path: String) throws -> URL {
        switch try resolve(path) {
        case .real(let url), .asset(let url), .document(let url, _), .folder(let url): return url
        case .child(let folder, let name): return folder.appendingPathComponent(name)
        }
    }

    // MARK: queries

    func stat(_ path: String) -> [String: Any] {
        let missing: [String: Any] = ["exists": false]
        guard let target = try? resolve(path) else { return missing }
        if case .document(let url, let name) = target, !same(url, name) { return missing }
        guard let url = try? location(path), let values = try? manager.attributesOfItem(atPath: url.path) else { return missing }
        let directory = (values[.type] as? FileAttributeType) == .typeDirectory
        let modified = (values[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0
        return ["exists": true, "isFile": !directory, "isDirectory": directory, "size": directory ? 0 : (values[.size] as? NSNumber)?.int64Value ?? 0, "mtimeMs": (modified * 1000).rounded()]
    }

    func readdir(_ path: String) throws -> [[String: Any]] {
        let url = try location(path)
        guard let names = try? manager.contentsOfDirectory(atPath: url.path) else { throw FileError("ENOENT: \(path)") }
        return names.sorted().map { name in
            var directory: ObjCBool = false
            manager.fileExists(atPath: url.appendingPathComponent(name).path, isDirectory: &directory)
            return ["name": name, "isFile": !directory.boolValue, "isDirectory": directory.boolValue]
        }
    }

    func realpath(_ path: String) throws -> String { _ = try resolve(path); return path }

    // MARK: reading

    private func external(_ target: Target) -> Bool {
        switch target { case .document, .child, .folder: return true; default: return false }
    }
    /// Documents of other places are read and written in turn with their owner (iCloud downloads them first).
    private func coordinate<T>(_ url: URL, writing: Bool, _ body: (URL) throws -> T) throws -> T {
        var failure: NSError?
        var result: Result<T, Error>?
        let run = { (actual: URL) in result = Result { try body(actual) } }
        let coordinator = NSFileCoordinator()
        if writing { coordinator.coordinate(writingItemAt: url, options: [], error: &failure, byAccessor: run) }
        else { coordinator.coordinate(readingItemAt: url, options: .withoutChanges, error: &failure, byAccessor: run) }
        if let result { return try result.get() }
        throw FileError("EACCES: \(failure?.localizedDescription ?? "arquivo indisponível")")
    }

    func read(_ path: String) throws -> Data {
        let target = try resolve(path), url = try location(path)
        do {
            // Copied into memory: a document may be replaced while the engine still uses the bytes.
            return external(target) ? try coordinate(url, writing: false) { try Data(contentsOf: $0) } : try Data(contentsOf: url, options: { if case .asset = target { return .mappedIfSafe }; return [] }())
        } catch let error as FileError { throw error }
        catch { throw FileError((error as NSError).code == NSFileReadNoSuchFileError ? "ENOENT: no such file or directory, open '\(path)'" : "EACCES: \(error.localizedDescription)") }
    }

    func readRange(_ path: String, offset: UInt64, length: Int) throws -> Data {
        guard let handle = try? FileHandle(forReadingFrom: location(path)) else { throw FileError("ENOENT: \(path)") }
        defer { try? handle.close() }
        try handle.seek(toOffset: offset)
        return try handle.read(upToCount: length) ?? Data()
    }

    // MARK: writing

    /// Starts a write; `flag` is the Node flag: "w" (replace), "wx" (create only) or "a" (append). Bytes gather in
    /// a temporary file and reach the target only at the end, so a failed save leaves the target as it was.
    func beginWrite(_ path: String, flag: String) throws -> Int {
        let target = try resolve(path)
        if case .asset = target { throw FileError("EACCES: somente leitura: \(path)") }
        if case .folder = target { throw FileError("EISDIR: \(path)") }
        if case .document(let url, let name) = target, !same(url, name) { throw FileError("EACCES: escolha onde salvar o novo arquivo") }
        let url = try location(path)
        if flag == "wx", manager.fileExists(atPath: url.path) { throw FileError("EEXIST: \(path)") }
        if case .real = target, !manager.fileExists(atPath: url.deletingLastPathComponent().path) { throw FileError("ENOENT: \(path)") }
        let temporary = siblings.appendingPathComponent("gravacao-" + UUID().uuidString)
        guard manager.createFile(atPath: temporary.path, contents: nil), let handle = try? FileHandle(forWritingTo: temporary) else { throw FileError("ENOSPC: não foi possível gravar no aparelho") }
        lock.lock(); defer { lock.unlock() }
        let id = nextWriter
        nextWriter += 1
        writers[id] = (handle, temporary, target, flag == "a")
        return id
    }
    func writeChunk(_ id: Int, _ data: Data) throws {
        lock.lock(); let writer = writers[id]; lock.unlock()
        guard let writer else { throw FileError("EBADF: gravação encerrada") }
        do { try writer.handle.write(contentsOf: data) } catch { throw FileError("ENOSPC: \(error.localizedDescription)") }
    }
    func endWrite(_ id: Int, abort: Bool) throws {
        lock.lock(); let writer = writers.removeValue(forKey: id); lock.unlock()
        guard let writer else { return }
        try? writer.handle.close()
        defer { try? manager.removeItem(at: writer.temporary) }
        if !abort { try place(writer.temporary, writer.target, append: writer.append) }
    }

    private func place(_ source: URL, _ target: Target, append: Bool = false) throws {
        switch target {
        case .real(let url):
            if append, let handle = try? FileHandle(forWritingTo: url) {
                defer { try? handle.close() }
                try handle.seekToEnd()
                try handle.write(contentsOf: Data(contentsOf: source))
                return
            }
            // rename(2) replaces the target in one step.
            if Darwin.rename(source.path, url.path) != 0 { throw FileError("EACCES: \(String(cString: strerror(errno)))") }
        case .document(let url, _), .child(let url, _):
            var file = url
            if case .child(_, let name) = target { file = url.appendingPathComponent(name) }
            // Permission covers this very file: its content is replaced in place.
            try coordinate(file, writing: true) { actual in
                let data = try Data(contentsOf: source, options: .mappedIfSafe)
                if self.manager.fileExists(atPath: actual.path) {
                    let handle = try FileHandle(forWritingTo: actual)
                    defer { try? handle.close() }
                    if append { try handle.seekToEnd() } else { try handle.truncate(atOffset: 0) }
                    try handle.write(contentsOf: data)
                    try handle.synchronize()
                } else { try data.write(to: actual) }
            }
        case .asset, .folder: throw FileError("EACCES: somente leitura")
        }
    }

    func mkdir(_ path: String, recursive: Bool) throws {
        switch try resolve(path) {
        case .real(let url):
            if manager.fileExists(atPath: url.path) { if !recursive { throw FileError("EEXIST: \(path)") }; return }
            do { try manager.createDirectory(at: url, withIntermediateDirectories: recursive) } catch { throw FileError("ENOENT: \(path)") }
        case .folder: return
        default: throw FileError("EACCES: \(path)")
        }
    }

    func rm(_ path: String, recursive: Bool, force: Bool) throws {
        let target: Target
        do { target = try resolve(path) } catch { if force { return }; throw error }
        var url: URL
        switch target {
        case .real(let real): url = real
        case .child(let folder, let name): url = folder.appendingPathComponent(name)
        default: if force { return }; throw FileError("EACCES: documentos externos não são apagados pelo aplicativo")
        }
        var directory: ObjCBool = false
        guard manager.fileExists(atPath: url.path, isDirectory: &directory) else { if force { return }; throw FileError("ENOENT: \(path)") }
        if directory.boolValue && !recursive { throw FileError("EISDIR: \(path)") }
        do { try manager.removeItem(at: url) } catch { throw FileError("EACCES: \(error.localizedDescription)") }
    }

    func copy(_ from: String, _ to: String) throws {
        let data = try read(from), id = try beginWrite(to, flag: "w")
        do { try writeChunk(id, data) } catch { try? endWrite(id, abort: true); throw error }
        try endWrite(id, abort: false)
    }

    func rename(_ from: String, _ to: String) throws {
        let source = try resolve(from), target = try resolve(to)
        if case .real(let url) = source {
            guard manager.fileExists(atPath: url.path) else { throw FileError("ENOENT: \(from)") }
            if case .document(let document, let name) = target, !same(document, name) { throw FileError("EACCES: escolha onde salvar o novo arquivo") }
            try place(url, target)
            try? manager.removeItem(at: url)
            return
        }
        try copy(from, to)
        try rm(from, recursive: true, force: true)
    }
}
