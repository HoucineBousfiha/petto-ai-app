import ExpoModulesCore
import WidgetKit

// The app's side of the home screen widgets (targets/petto-widget). They share
// a folder in the App Group: the app writes `snapshot.json` there (what they
// show, worked out in src/widgets/snapshot.ts) and its pictures under
// `images/`; a tick on a widget saves a file of its own under `taps/`, which
// the app reads, queues and removes (src/widgets/taps.ts). Keep the App Group,
// folder names and notification name the same as in WidgetStore.swift.
public class PettoWidgetsModule: Module {
  static let appGroup = "group.com.houcinebousfiha.petto"
  /** Posted by the widget after a tick, so a running app takes it in at once. */
  static let tapNotification = "com.houcinebousfiha.petto.widget-tap"

  private var observing = false

  static func directory() -> URL? {
    guard
      let container = FileManager.default.containerURL(
        forSecurityApplicationGroupIdentifier: appGroup)
    else { return nil }
    let dir = container.appendingPathComponent("petto-widget", isDirectory: true)
    try? FileManager.default.createDirectory(
      at: dir.appendingPathComponent("taps", isDirectory: true), withIntermediateDirectories: true)
    try? FileManager.default.createDirectory(
      at: dir.appendingPathComponent("images", isDirectory: true), withIntermediateDirectories: true)
    return dir
  }

  public func definition() -> ModuleDefinition {
    Name("PettoWidgets")

    Events("onWidgetTap")

    Constants {
      ["directory": Self.directory()?.absoluteString]
    }

    // Written to a temporary file and moved into place, so a widget never reads half of it.
    Function("setSnapshot") { (json: String) in
      guard let dir = Self.directory() else { return }
      try Data(json.utf8).write(to: dir.appendingPathComponent("snapshot.json"), options: .atomic)
      WidgetCenter.shared.reloadAllTimelines()
    }

    Function("readTaps") { () -> [[String: String]] in
      guard let dir = Self.directory() else { return [] }
      let taps = dir.appendingPathComponent("taps", isDirectory: true)
      let files =
        (try? FileManager.default.contentsOfDirectory(
          at: taps, includingPropertiesForKeys: nil)) ?? []
      return files.filter { $0.pathExtension == "json" }.compactMap { file in
        guard let data = try? Data(contentsOf: file), let json = String(data: data, encoding: .utf8)
        else { return nil }
        return ["name": file.lastPathComponent, "json": json]
      }
    }

    Function("removeTaps") { (names: [String]) in
      guard let dir = Self.directory() else { return }
      let taps = dir.appendingPathComponent("taps", isDirectory: true)
      // Only plain file names: nothing outside the taps folder can be named.
      for name in names where !name.contains("/") && name.hasSuffix(".json") {
        try? FileManager.default.removeItem(at: taps.appendingPathComponent(name))
      }
      WidgetCenter.shared.reloadAllTimelines()
    }

    OnStartObserving {
      self.startObservingTaps()
    }

    OnStopObserving {
      self.stopObservingTaps()
    }

    OnDestroy {
      self.stopObservingTaps()
    }
  }

  private func startObservingTaps() {
    guard !observing else { return }
    observing = true
    CFNotificationCenterAddObserver(
      CFNotificationCenterGetDarwinNotifyCenter(),
      Unmanaged.passUnretained(self).toOpaque(),
      { _, observer, _, _, _ in
        guard let observer else { return }
        let module = Unmanaged<PettoWidgetsModule>.fromOpaque(observer).takeUnretainedValue()
        module.sendEvent("onWidgetTap")
      },
      Self.tapNotification as CFString,
      nil,
      .deliverImmediately)
  }

  private func stopObservingTaps() {
    guard observing else { return }
    observing = false
    CFNotificationCenterRemoveObserver(
      CFNotificationCenterGetDarwinNotifyCenter(),
      Unmanaged.passUnretained(self).toOpaque(),
      CFNotificationName(Self.tapNotification as CFString),
      nil)
  }
}
