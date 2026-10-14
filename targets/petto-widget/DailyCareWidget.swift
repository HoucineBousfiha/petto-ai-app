import SwiftUI
import WidgetKit

/**
 * The day's checklist for the pet on show in the app: medium (up to three
 * activities) and large (up to six), each ticked off where it stands. Fewer
 * show when a larger text size leaves no room, so the pet and its buttons
 * always stay in view.
 */
struct DailyCareWidget: Widget {
  let kind = "PettoDailyCare"

  var body: some WidgetConfiguration {
    let snapshot = WidgetStore.snapshot()
    return StaticConfiguration(kind: kind, provider: CareProvider()) { entry in
      AppearanceScope(snapshot: entry.day.snapshot) {
        DailyCareView(day: entry.day)
      }
    }
    .configurationDisplayName(snapshot?.strings.dailyName ?? FallbackStrings.device.dailyName)
    .description(snapshot?.strings.dailyDescription ?? FallbackStrings.device.dailyDescription)
    .supportedFamilies([.systemMedium, .systemLarge])
  }
}

struct DailyCareView: View {
  let day: CareDay
  @Environment(\.widgetFamily) private var family
  @Environment(\.colorScheme) private var scheme

  private var large: Bool { family == .systemLarge }

  var body: some View {
    let theme = WidgetTheme(day.snapshot, scheme)
    if let snapshot = day.snapshot, isSignedOut(day) {
      SignInView(snapshot: snapshot, theme: theme)
        .widgetURL(WidgetLinks.url(snapshot.links.home))
        .widgetBackground { SignInBackdrop(snapshot: snapshot, theme: theme, family: family) }
    } else {
      Group {
        if case .ready = day.kind, let snapshot = day.snapshot {
          ready(snapshot, theme)
        } else if case .loading(let label) = day.kind {
          loading(label, theme)
        } else {
          MessageView(day: day, theme: theme, compact: false)
        }
      }
      .widgetURL(WidgetLinks.url(day.snapshot?.links.home))
      .widgetBackground { theme.background }
    }
  }

  @ViewBuilder
  private func ready(_ snapshot: WidgetSnapshot, _ theme: WidgetTheme) -> some View {
    let strings = snapshot.strings
    let rows = Array(day.rows.prefix(large ? 6 : 3))
    VStack(alignment: .leading, spacing: large ? 10 : 8) {
      HStack(spacing: 10) {
        PetAvatar(snapshot: snapshot, size: large ? 40 : 32, theme: theme)
        VStack(alignment: .leading, spacing: 1) {
          Text(snapshot.pet?.name ?? "")
            .font(.system(.headline, design: .rounded))
            .foregroundStyle(theme.textPrimary)
            .lineLimit(1)
          Text(subtitle(strings))
            .font(.system(.caption, design: .rounded))
            .foregroundStyle(theme.textSecondary)
            .lineLimit(1)
        }
        Spacer(minLength: 4)
        IconLink(
          url: WidgetLinks.url(snapshot.links.pets), systemName: "arrow.left.arrow.right",
          label: strings.switchPet, theme: theme)
        IconLink(
          url: WidgetLinks.url(snapshot.links.assistant), systemName: "sparkles",
          label: strings.openAssistant, theme: theme)
      }

      // The count itself is under the pet's name.
      if large, day.total > 0 {
        ProgressBar(fraction: Double(day.done) / Double(day.total), theme: theme)
      }

      if rows.isEmpty {
        Spacer(minLength: 0)
        Text(strings.nothingToday)
          .font(.system(.subheadline, design: .rounded))
          .foregroundStyle(theme.textSecondary)
          .frame(maxWidth: .infinity, alignment: .center)
        Spacer(minLength: 0)
      } else {
        // As many rows as the space under the header holds, most first.
        ViewThatFits(in: .vertical) {
          ForEach(Array((1...rows.count).reversed()), id: \.self) { count in
            rowList(Array(rows.prefix(count)), snapshot, theme)
          }
        }
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
  }

  /** The day's shape while the app fetches it. */
  private func loading(_ label: String, _ theme: WidgetTheme) -> some View {
    let widths: [CGFloat] = [104, 78, 92, 66, 98, 84]
    return VStack(alignment: .leading, spacing: large ? 12 : 9) {
      SkeletonHeader(snapshot: day.snapshot, avatar: large ? 40 : 32, theme: theme)
      if large { SkeletonBlock(height: 4, theme: theme) }
      ForEach(0..<(large ? 6 : 3), id: \.self) { i in
        SkeletonRow(large: large, titleWidth: widths[i], theme: theme)
      }
      Spacer(minLength: 0)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label)
  }

  private func rowList(_ rows: [CareRow], _ snapshot: WidgetSnapshot, _ theme: WidgetTheme) -> some View {
    VStack(alignment: .leading, spacing: large ? 8 : 5) {
      ForEach(rows) { row in
        CareRowView(row: row, snapshot: snapshot, theme: theme, twoLines: large)
      }
    }
  }

  /** The day's count, or that ticks are waiting to sync; "Today's care" with nothing to count. */
  private func subtitle(_ strings: WidgetSnapshot.Strings) -> String {
    if day.anyPending { return strings.waitingToSync }
    if day.total > 0, day.done == day.total { return strings.allDone }
    return day.progress ?? strings.todaysCare
  }
}

struct CareRowView: View {
  let row: CareRow
  let snapshot: WidgetSnapshot
  let theme: WidgetTheme
  let twoLines: Bool

  var body: some View {
    HStack(spacing: 10) {
      CheckControl(
        row: row, size: twoLines ? 24 : 22, theme: theme,
        fallback: WidgetLinks.task(snapshot, row.item))
      linked {
        HStack(spacing: 8) {
          CareTile(item: row.item, size: twoLines ? 30 : 24)
          if twoLines {
            VStack(alignment: .leading, spacing: 1) {
              title
              time
            }
          } else {
            title
            Spacer(minLength: 4)
            time
          }
          Spacer(minLength: 0)
        }
      }
    }
    // The tick stays its own control for VoiceOver, beside the activity's link.
    .accessibilityElement(children: .contain)
  }

  private var title: some View {
    Text(row.item.title)
      .font(.system(.subheadline, design: .rounded).weight(.semibold))
      .foregroundStyle(row.isOpen ? theme.textPrimary : theme.textSecondary)
      .strikethrough(row.isSkipped)
      .lineLimit(1)
  }

  private var time: some View {
    Text(twoLines ? dueLabel(row, snapshot.strings) : row.row.label)
      .font(.system(.caption, design: .rounded))
      .foregroundStyle(row.isOverdue ? theme.danger : theme.textSecondary)
      .lineLimit(1)
      // Clocks read left to right, also in Arabic.
      .environment(\.layoutDirection, .leftToRight)
  }

  @ViewBuilder
  private func linked<Content: View>(@ViewBuilder _ content: () -> Content) -> some View {
    if let url = WidgetLinks.task(snapshot, row.item) {
      Link(destination: url) { content() }
    } else {
      content()
    }
  }
}
