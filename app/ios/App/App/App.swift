import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            // The game uses the whole screen; a thumb near an edge steers the hero, so the system's own swipes ask twice.
            CapacitorView()
                .ignoresSafeArea()
                .statusBarHidden(true)
                .defersSystemGestures(on: .all)
                .preferredColorScheme(.dark)
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
