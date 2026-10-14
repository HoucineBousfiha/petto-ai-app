import Foundation
import UserNotifications

// What the app last wrote for the widgets (src/widgets/snapshot.ts), and the
// ticks made on them. The widgets never decide anything about care: the app
// worked out every entry, label and colour. They pick the entry for the time,
// and show their own ticks as done until the app takes them in
// (src/widgets/taps.ts). Keep the names here the same as in
// modules/petto-widgets/ios/PettoWidgetsModule.swift.

enum WidgetStore {
  static let appGroup = "group.com.houcinebousfiha.petto"
  static let tapNotification = "com.houcinebousfiha.petto.widget-tap"
  /** The snapshot shape these widgets read; another shows the set-up message. */
  static let snapshotVersion = 1

  static var directory: URL? {
    FileManager.default
      .containerURL(forSecurityApplicationGroupIdentifier: appGroup)?
      .appendingPathComponent("petto-widget", isDirectory: true)
  }

  static func snapshot() -> WidgetSnapshot? {
    guard
      let file = directory?.appendingPathComponent("snapshot.json"),
      let data = try? Data(contentsOf: file),
      let snapshot = try? JSONDecoder().decode(WidgetSnapshot.self, from: data),
      snapshot.version == snapshotVersion
    else { return nil }
    return snapshot
  }

  /** The activities ticked on a widget for this account, not yet taken in by the app. */
  static func tappedKeys(for userId: String?) -> Set<String> {
    guard let userId, let dir = directory?.appendingPathComponent("taps", isDirectory: true)
    else { return [] }
    let files =
      (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? []
    var keys = Set<String>()
    for file in files where file.pathExtension == "json" {
      guard
        let data = try? Data(contentsOf: file),
        let tap = try? JSONDecoder().decode(WidgetTap.self, from: data),
        tap.userId == userId
      else { continue }
      keys.insert("\(tap.planId)|\(tap.date)|\(tap.time)")
    }
    return keys
  }

  static func image(named name: String?) -> Data? {
    guard let name, !name.contains("/"),
      let file = directory?.appendingPathComponent("images", isDirectory: true)
        .appendingPathComponent(name)
    else { return nil }
    return try? Data(contentsOf: file)
  }

  /**
   * Saves a tick on an open activity of the pet on show, once. Its reminders
   * still waiting on the phone are taken off (the app would, once it hears);
   * the app is told, in case it's running, so it sends the tick straight away.
   */
  @discardableResult
  static func recordCompletion(key: String) -> Bool {
    guard
      let snapshot = snapshot(),
      snapshot.state == "ready",
      let userId = snapshot.userId,
      let item = snapshot.items.first(where: { $0.key == key }),
      item.status == "open",
      !tappedKeys(for: userId).contains(key),
      let dir = directory?.appendingPathComponent("taps", isDirectory: true)
    else { return false }

    let id = UUID().uuidString.lowercased()
    let tap = WidgetTap(
      id: id, userId: userId, petId: item.petId, planId: item.planId, date: item.date,
      time: item.time, action: "completed",
      recordedAt: ISO8601DateFormatter().string(from: Date()))
    do {
      try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      let data = try JSONEncoder().encode(tap)
      try data.write(to: dir.appendingPathComponent("\(id).json"), options: .atomic)
    } catch {
      return false
    }

    // The same ids the app gives them (src/utils/local-reminders.ts, localReminderId).
    let reminders = ["due", "heads-up"].map {
      "petto-care:\(item.planId):\(item.date):\(item.time):\($0)"
    }
    let center = UNUserNotificationCenter.current()
    center.removePendingNotificationRequests(withIdentifiers: reminders)
    center.removeDeliveredNotifications(withIdentifiers: reminders)

    CFNotificationCenterPostNotification(
      CFNotificationCenterGetDarwinNotifyCenter(), CFNotificationName(tapNotification as CFString), nil, nil,
      true)
    return true
  }
}

struct WidgetTap: Codable {
  let id: String
  let userId: String
  let petId: String
  let planId: String
  let date: String
  let time: String
  let action: String
  let recordedAt: String
}

struct WidgetSnapshot: Decodable {
  let version: Int
  let generatedAt: Double
  let staleAt: Double
  let state: String
  let userId: String?
  let language: String
  let rtl: Bool
  let appearance: String
  let pet: Pet?
  /** The sign-in screen's photo, behind the signed-out widget. */
  let backdrop: String?
  /** The app's logo, beside "PETTO" on the signed-out widget. */
  let logo: String?
  let items: [Item]
  let entries: [Entry]
  let strings: Strings
  let colors: Palettes
  let links: Links

  struct Pet: Decodable {
    let id: String
    let name: String
    let image: String?
  }

  struct Pair: Decodable {
    let light: String
    let dark: String
  }

  struct A11y: Decodable {
    let open: String
    let done: String
    let donePending: String
    let skipped: String
  }

  struct Item: Decodable {
    let key: String
    let petId: String
    let planId: String
    let date: String
    let time: String
    let title: String
    let type: String
    let status: String
    let pending: Bool
    let image: String?
    let wash: Pair
    let a11y: A11y
  }

  struct Row: Decodable {
    let key: String
    let group: String
    let label: String
    let counts: String
  }

  struct Entry: Decodable {
    let at: Double
    let rows: [Row]
    let upcoming: Row?
    let progress: [String: String]
  }

  struct Strings: Decodable {
    let todaysCare: String
    let next: String
    let overdue: String
    let waitingToSync: String
    let nothingToday: String
    let allDone: String
    let switchPet: String
    let openAssistant: String
    let openHome: String
    let signInTitle: String?
    let signInBody: String?
    let signInAction: String?
    let message: String?
    let stale: String
    let dailyName: String
    let dailyDescription: String
    let nextName: String
    let nextDescription: String
  }

  struct Palette: Decodable {
    let background: String
    let card: String
    let primary: String
    let primarySoft: String
    let onPrimary: String
    let success: String
    let textPrimary: String
    let textSecondary: String
    let textMuted: String
    let outline: String
    let track: String
    let danger: String
    let tint: String
    let line: String
  }

  struct Palettes: Decodable {
    let light: Palette
    let dark: Palette
  }

  struct Links: Decodable {
    let home: String
    let pets: String
    let assistant: String
    let task: String
  }
}

/**
 * The widget picker's names and the set-up message, for before the app has
 * written a snapshot in the owner's language: the device's language, else
 * English. The same words as `widget` in src/i18n/messages (a test checks).
 */
enum FallbackStrings {
  struct Words {
    let dailyName: String
    let dailyDescription: String
    let nextName: String
    let nextDescription: String
    let setUp: String
  }

  static let en = Words(
    dailyName: "Daily care",
    dailyDescription: "Your pet's care for today. Tick tasks off as you go.",
    nextName: "Next care",
    nextDescription: "What your pet needs next, at a glance.",
    setUp: "Open PETTO to set up this widget.")

  static let fr = Words(
    dailyName: "Soins du jour",
    dailyDescription: "Les soins de votre animal pour aujourd'hui. Cochez-les au fur et à mesure.",
    nextName: "Prochain soin",
    nextDescription: "Le prochain soin de votre animal, en un coup d'œil.",
    setUp: "Ouvrez PETTO pour configurer ce widget.")

  static let ar = Words(
    dailyName: "رعاية اليوم",
    dailyDescription: "رعاية حيوانك الأليف لهذا اليوم. ضع علامة على كل مهمة عند إنجازها.",
    nextName: "الرعاية التالية",
    nextDescription: "ما يحتاجه حيوانك الأليف تاليًا، بنظرة سريعة.",
    setUp: "افتح PETTO لإعداد هذه الأداة.")

  static var device: Words {
    for language in Locale.preferredLanguages {
      let code = language.split(separator: "-").first.map(String.init) ?? language
      if code == "fr" { return fr }
      if code == "ar" { return ar }
      if code == "en" { return en }
    }
    return en
  }
}
