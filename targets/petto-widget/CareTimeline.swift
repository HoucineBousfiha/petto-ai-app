import SwiftUI
import WidgetKit

/** One activity as a widget draws it, the widget's own unsent ticks applied. */
struct CareRow: Identifiable {
  let item: WidgetSnapshot.Item
  let row: WidgetSnapshot.Row
  /** Ticked on the widget, not yet taken in by the app. */
  let tapped: Bool

  var id: String { item.key }
  var isDone: Bool { tapped || item.status == "completed" }
  var isSkipped: Bool { !tapped && item.status == "skipped" }
  var isOpen: Bool { !isDone && !isSkipped }
  /** Not on the server yet: ticked here, or still in the app's offline queue. */
  var isPending: Bool { tapped || (item.pending && !isOpen) }
  var isOverdue: Bool { row.group == "overdue" && isOpen }

  var accessibilityLabel: String {
    if isSkipped { return item.a11y.skipped }
    if isDone { return isPending ? item.a11y.donePending : item.a11y.done }
    return "\(item.a11y.open), \(row.label)"
  }
}

/** What one timeline entry shows. */
struct CareDay {
  enum Kind {
    /** Nothing from the app yet (or from an older one): the picker's words, the device's language. */
    case setUp
    /** A message instead of a day: signed out, no pet, not loaded, or out of date. */
    case message(String)
    /** Another account or pet is on its way from the app: a skeleton, `text` for VoiceOver. */
    case loading(String)
    case ready
  }

  let kind: Kind
  let snapshot: WidgetSnapshot?
  /** Open first (overdue, then today's), then done and skipped. */
  let rows: [CareRow]
  let done: Int
  let total: Int
  let progress: String?
  /** The first open activity today, else the first one after today. */
  let next: CareRow?
  let anyPending: Bool

  static let setUp = CareDay(
    kind: .setUp, snapshot: nil, rows: [], done: 0, total: 0, progress: nil, next: nil,
    anyPending: false)

  static func message(_ text: String, _ snapshot: WidgetSnapshot) -> CareDay {
    CareDay(
      kind: .message(text), snapshot: snapshot, rows: [], done: 0, total: 0, progress: nil,
      next: nil, anyPending: false)
  }

  static func loading(_ snapshot: WidgetSnapshot) -> CareDay {
    CareDay(
      kind: .loading(snapshot.strings.message ?? ""), snapshot: snapshot, rows: [], done: 0, total: 0,
      progress: nil, next: nil, anyPending: false)
  }

  static func make(
    snapshot: WidgetSnapshot, entry: WidgetSnapshot.Entry, tapped: Set<String>
  ) -> CareDay {
    let items = Dictionary(snapshot.items.map { ($0.key, $0) }, uniquingKeysWith: { a, _ in a })
    let all = entry.rows.compactMap { row in
      items[row.key].map { CareRow(item: $0, row: row, tapped: tapped.contains(row.key) && $0.status == "open") }
    }
    let rows = all.filter(\.isOpen) + all.filter { !$0.isOpen }

    // As Home counts (snapshot.ts, WidgetRow.counts).
    let counted = all.filter { $0.row.counts == "always" || ($0.row.counts == "whenDone" && $0.isDone) }
    let done = counted.filter { $0.isDone && !$0.isSkipped }.count
    let total = counted.count

    let upcoming = entry.upcoming.flatMap { row in
      items[row.key].map { CareRow(item: $0, row: row, tapped: tapped.contains(row.key)) }
    }
    return CareDay(
      kind: .ready, snapshot: snapshot, rows: rows, done: done, total: total,
      progress: total > 0 ? entry.progress["\(done)/\(total)"] : nil,
      next: rows.first(where: \.isOpen) ?? upcoming.flatMap { $0.isOpen ? $0 : nil },
      anyPending: all.contains(where: \.isPending))
  }
}

struct CareEntry: TimelineEntry {
  let date: Date
  let day: CareDay
}

struct CareProvider: TimelineProvider {
  func placeholder(in context: Context) -> CareEntry {
    CareEntry(date: Date(), day: .setUp)
  }

  func getSnapshot(in context: Context, completion: @escaping (CareEntry) -> Void) {
    completion(entries(now: Date()).first ?? placeholder(in: context))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<CareEntry>) -> Void) {
    // The app reloads the widgets whenever it writes; the entries cover the time until then.
    completion(Timeline(entries: entries(now: Date()), policy: .never))
  }

  private func entries(now: Date) -> [CareEntry] {
    guard let snapshot = WidgetStore.snapshot() else {
      return [CareEntry(date: now, day: .setUp)]
    }
    let staleAt = Date(timeIntervalSince1970: snapshot.staleAt / 1000)
    let stale = CareEntry(date: max(now, staleAt), day: .message(snapshot.strings.stale, snapshot))
    if now >= staleAt { return [stale] }
    // The app writes the day the moment it's in; if it never does, the stale message follows.
    if snapshot.state == "loading" {
      return [CareEntry(date: now, day: .loading(snapshot)), stale]
    }
    guard snapshot.state == "ready", !snapshot.entries.isEmpty else {
      return [CareEntry(date: now, day: .message(snapshot.strings.message ?? snapshot.strings.stale, snapshot))]
    }

    let tapped = WidgetStore.tappedKeys(for: snapshot.userId)
    let nowMs = now.timeIntervalSince1970 * 1000
    let current = snapshot.entries.last(where: { $0.at <= nowMs }) ?? snapshot.entries[0]
    var result = [CareEntry(date: now, day: .make(snapshot: snapshot, entry: current, tapped: tapped))]
    for entry in snapshot.entries where entry.at > nowMs {
      result.append(
        CareEntry(
          date: Date(timeIntervalSince1970: entry.at / 1000),
          day: .make(snapshot: snapshot, entry: entry, tapped: tapped)))
    }
    result.append(stale)
    return result
  }
}
