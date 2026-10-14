import ExpoModulesCore
import UIKit

// In a resizable window (iPadOS 26 and later), the window's close, minimise
// and resize controls sit over its top-leading corner, and the safe area
// leaves them out. This widens the app's top safe area by however far they
// reach, so every screen's header clears them by itself. A phone, or an iPad
// app filling its screen, has nothing to clear.
public class WindowControlsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WindowControls")

    // Async: in SDK 57 only async functions can be sent to the main queue, where UIKit runs.
    AsyncFunction("keepClear") {
      guard #available(iOS 26.0, *) else { return }
      for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
        for window in scene.windows {
          guard let root = window.rootViewController else { continue }
          // Measured on the window, which the room added below doesn't change.
          let clear = window.edgeInsets(for: .safeArea(cornerAdaptation: .vertical)).top
          let room = max(0, clear - window.safeAreaInsets.top)
          if root.additionalSafeAreaInsets.top != room {
            root.additionalSafeAreaInsets.top = room
          }
        }
      }
    }.runOnQueue(.main)
  }
}
