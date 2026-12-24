import BackgroundTasks
import Foundation
import UIKit
import UserNotifications

/// Notices of the system: a new version, and the free signature about to end (Apple's personal signatures last
/// seven days; the store app renews them).
enum Notices {
    static let updateId = "nova-versao", renewId = "renovar-assinatura"
    private static let task = "br.com.gestaoculturalpro.pdf.novidades"
    /// Published with every version that has files for iPhone and iPad (scripts/ios-source.mjs).
    private static let source = URL(string: "https://github.com/cliqueprojeto/GCP-PDF/releases/latest/download/altstore.json")!

    static func register() {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: task, using: nil) { work in
            schedule()
            let check = Task { await run(); work.setTaskCompleted(success: true) }
            work.expirationHandler = { check.cancel() }
        }
    }
    static func schedule() {
        let request = BGAppRefreshTaskRequest(identifier: task)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 12 * 3600)
        try? BGTaskScheduler.shared.submit(request)
        Task { await scheduleRenewal() }
    }

    private static func allowed() async -> Bool { await UNUserNotificationCenter.current().notificationSettings().authorizationStatus == .authorized }

    private static func run() async {
        await scheduleRenewal()
        guard await allowed(), wantsUpdates(), let (data, _) = try? await URLSession.shared.data(from: source), let version = latest(data),
              Content.newer(version, Content.shared.version), UserDefaults.standard.string(forKey: updateId) != version else { return }
        let content = UNMutableNotificationContent()
        content.title = "GCP-PDF \(version) disponível"
        content.body = "Toque para ver as novidades e atualizar."
        content.sound = .default
        // One notice per version.
        if (try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: updateId, content: content, trigger: nil))) != nil { UserDefaults.standard.set(version, forKey: updateId) }
    }
    static func latest(_ data: Data) -> String? {
        let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
        let versions = (root?["apps"] as? [[String: Any]])?.first?["versions"] as? [[String: Any]]
        return versions?.first?["version"] as? String
    }
    /// "Nunca", in Configurações › Atualizações, also silences the notice.
    private static func wantsUpdates() -> Bool {
        guard let data = try? FileStore.shared.read("/gcp/files/userData/preferences.json"), let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return true }
        return (root["updates"] as? [String: Any])?["frequency"] as? String != "never"
    }

    /// When the signature of this installation ends, from the profile the store app put in it.
    static func signatureEnd() -> Date? {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"), let data = try? Data(contentsOf: url),
              let start = data.range(of: Data("<plist".utf8)), let end = data.range(of: Data("</plist>".utf8), in: start.lowerBound..<data.endIndex),
              let plist = try? PropertyListSerialization.propertyList(from: data.subdata(in: start.lowerBound..<end.upperBound), format: nil) as? [String: Any] else { return nil }
        return plist["ExpirationDate"] as? Date
    }
    private static func scheduleRenewal() async {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [renewId])
        guard await allowed(), let end = signatureEnd() else { return }
        let wait = end.timeIntervalSinceNow - 24 * 3600
        guard wait > 60 else { return }
        let content = UNMutableNotificationContent()
        content.title = "Renove o GCP-PDF hoje"
        content.body = "A assinatura gratuita da Apple vence amanhã. Toque para renovar; seus arquivos continuam no lugar."
        content.sound = .default
        try? await center.add(UNNotificationRequest(identifier: renewId, content: content, trigger: UNTimeIntervalNotificationTrigger(timeInterval: wait, repeats: false)))
    }
}

/// The app that signed and installed this one, which also installs its new versions.
struct StoreApp {
    let name: String, scheme: String
    static func installed() -> [StoreApp] {
        // TrollStore leaves a mark beside the apps it installs (its address is shared with Apple's Magnifier).
        let mark = Bundle.main.bundleURL.deletingLastPathComponent().appendingPathComponent("_TrollStore")
        if FileManager.default.fileExists(atPath: mark.path) { return [StoreApp(name: "TrollStore", scheme: "apple-magnifier")] }
        return [StoreApp(name: "SideStore", scheme: "sidestore"), StoreApp(name: "AltStore", scheme: "altstore"), StoreApp(name: "LiveContainer", scheme: "livecontainer")]
            .filter { UIApplication.shared.canOpenURL(URL(string: $0.scheme + "://")!) }
    }
    static func preferred() -> StoreApp? { installed().first }
    func open() { UIApplication.shared.open(URL(string: scheme + "://")!) }
    func install(_ url: URL) {
        var link = URLComponents()
        link.scheme = scheme
        link.host = "install"
        link.queryItems = [URLQueryItem(name: "url", value: url.absoluteString)]
        if let link = link.url { UIApplication.shared.open(link) }
    }
}
