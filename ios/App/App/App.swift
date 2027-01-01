import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            // ノッチ・ステータスバー・ホームバーに画面が重ならないよう、WebView は安全な範囲の中に置く。
            // キーボードの分は WebView が自分で動かすので、ここでは縮めない
            CapacitorView()
                .ignoresSafeArea(.keyboard)
                .background(Color.white.ignoresSafeArea())
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
