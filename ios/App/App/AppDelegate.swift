import UIKit
import Capacitor

class AppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        excludeWebDataFromBackup()
        return true
    }

    /// ログイン情報を含む WebView のデータ (localStorage・IndexedDB) を、iCloud や Mac へのバックアップに入れない
    /// (Android 版の allowBackup="false" と同じ考え方)
    private func excludeWebDataFromBackup() {
        do {
            let library = try FileManager.default.url(for: .libraryDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            var webData = library.appendingPathComponent("WebKit", isDirectory: true)
            try FileManager.default.createDirectory(at: webData, withIntermediateDirectories: true)
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            try webData.setResourceValues(values)
        } catch {
            NSLog("Failed to exclude web data from backup: %@", error.localizedDescription)
        }
    }

    func application(
        _ application: UIApplication,
        configurationForConnecting connectingSceneSession: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: connectingSceneSession.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }

    func application(
        _ application: UIApplication,
        supportedInterfaceOrientationsFor window: UIWindow?
    ) -> UIInterfaceOrientationMask {
        ApplicationDelegateProxy.shared.application(application, supportedInterfaceOrientationsFor: window)
    }
}
