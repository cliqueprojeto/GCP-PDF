import UIKit
import UserNotifications

@main
final class AppDelegate: UIResponder, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        FileStore.shared.prepare()
        UNUserNotificationCenter.current().delegate = self
        Notices.register()
        return true
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions { [.banner, .list] }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let id = response.notification.request.identifier
        await MainActor.run {
            if id == Notices.updateId { SceneDelegate.current?.browser.openUpdate() }
            else if id == Notices.renewId { StoreApp.preferred()?.open() }
        }
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    static weak var current: SceneDelegate?
    var window: UIWindow?
    let browser = WebViewController()

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        SceneDelegate.current = self
        let window = UIWindow(windowScene: scene)
        window.rootViewController = browser
        window.makeKeyAndVisible()
        self.window = window
        browser.receive(options.urlContexts)
    }

    func scene(_ scene: UIScene, openURLContexts contexts: Set<UIOpenURLContext>) { browser.receive(contexts) }
    func sceneDidBecomeActive(_ scene: UIScene) { browser.bridge.emit("permissions", [:]) }
    func sceneDidEnterBackground(_ scene: UIScene) { Notices.schedule() }
}
