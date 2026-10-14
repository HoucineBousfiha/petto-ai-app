import SwiftUI
import WidgetKit

/**
 * What the pet needs next, at a glance: small on the home screen (with its
 * tick), and the lock screen's inline, rectangular and circular widgets.
 */
struct NextCareWidget: Widget {
  let kind = "PettoNextCare"

  var body: some WidgetConfiguration {
    let snapshot = WidgetStore.snapshot()
    return StaticConfiguration(kind: kind, provider: CareProvider()) { entry in
      AppearanceScope(snapshot: entry.day.snapshot) {
        NextCareView(day: entry.day)
      }
    }
    .configurationDisplayName(snapshot?.strings.nextName ?? FallbackStrings.device.nextName)
    .description(snapshot?.strings.nextDescription ?? FallbackStrings.device.nextDescription)
    .supportedFamilies([.systemSmall, .accessoryInline, .accessoryRectangular, .accessoryCircular])
  }
}

struct NextCareView: View {
  let day: CareDay
  @Environment(\.widgetFamily) private var family
  @Environment(\.colorScheme) private var scheme

  private var link: URL? {
    if let snapshot = day.snapshot, let next = day.next {
      return WidgetLinks.task(snapshot, next.item)
    }
    return WidgetLinks.url(day.snapshot?.links.home)
  }

  var body: some View {
    let theme = WidgetTheme(day.snapshot, scheme)
    if family == .systemSmall, let snapshot = day.snapshot, isSignedOut(day) {
      SignInView(snapshot: snapshot, theme: theme)
        .widgetURL(WidgetLinks.url(snapshot.links.home))
        .widgetBackground { SignInBackdrop(snapshot: snapshot, theme: theme, family: family) }
    } else {
      content(theme)
    }
  }

  @ViewBuilder
  private func content(_ theme: WidgetTheme) -> some View {
    Group {
      switch family {
      case .accessoryInline: inline
      case .accessoryRectangular: rectangular
      case .accessoryCircular: circular
      default: small(theme)
      }
    }
    .widgetURL(link)
    .widgetBackground(padded: family == .systemSmall) {
      if family == .systemSmall { theme.background } else { Color.clear }
    }
  }

  // MARK: Home screen

  @ViewBuilder
  private func small(_ theme: WidgetTheme) -> some View {
    if case .ready = day.kind, let snapshot = day.snapshot {
      let strings = snapshot.strings
      VStack(alignment: .leading, spacing: 4) {
        HStack(alignment: .top) {
          PetAvatar(snapshot: snapshot, size: 34, theme: theme)
          Spacer(minLength: 0)
          // Today's and overdue ones can be ticked here; a later day's opens the app.
          if let next = day.next, day.rows.contains(where: { $0.id == next.id }) {
            CheckControl(row: next, size: 26, theme: theme)
          }
        }
        Spacer(minLength: 0)
        if let next = day.next {
          Text(day.anyPending ? strings.waitingToSync : strings.next)
            .font(.system(.caption2, design: .rounded).weight(.medium))
            .foregroundStyle(theme.textSecondary)
            .lineLimit(1)
          Text(next.item.title)
            .font(.system(.headline, design: .rounded))
            .foregroundStyle(theme.textPrimary)
            .lineLimit(2)
            .minimumScaleFactor(0.85)
          Text(dueLabel(next, strings))
            .font(.system(.caption, design: .rounded))
            .foregroundStyle(next.isOverdue ? theme.danger : theme.textSecondary)
            .lineLimit(1)
            .minimumScaleFactor(0.8)
        } else {
          Text(snapshot.pet?.name ?? "")
            .font(.system(.headline, design: .rounded))
            .foregroundStyle(theme.textPrimary)
            .lineLimit(1)
          Text(day.total > 0 ? strings.allDone : strings.nothingToday)
            .font(.system(.caption, design: .rounded))
            .foregroundStyle(theme.textSecondary)
            .lineLimit(2)
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    } else if case .loading(let label) = day.kind {
      VStack(alignment: .leading, spacing: 6) {
        HStack(alignment: .top) {
          if day.snapshot?.pet != nil {
            PetAvatar(snapshot: day.snapshot, size: 34, theme: theme)
          } else {
            SkeletonBlock(height: 34, circle: true, theme: theme)
          }
          Spacer(minLength: 0)
          SkeletonBlock(height: 26, circle: true, theme: theme)
        }
        Spacer(minLength: 0)
        SkeletonBlock(width: 36, height: 7, theme: theme)
        SkeletonBlock(width: 96, height: 12, theme: theme)
        SkeletonBlock(width: 64, height: 12, theme: theme)
        SkeletonBlock(width: 52, height: 8, theme: theme)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(label)
    } else {
      MessageView(day: day, theme: theme, compact: true)
    }
  }

  // MARK: Lock screen. The activity is marked private: hidden while the phone is locked if the owner asked for that.

  @ViewBuilder
  private var inline: some View {
    if let next = day.next, let name = day.snapshot?.pet?.name {
      Label {
        Text(verbatim: "\(name) · \(next.item.title) \(next.row.label)").privacySensitive()
      } icon: {
        Image(systemName: "pawprint.fill")
      }
    } else if let snapshot = day.snapshot, case .ready = day.kind {
      Label(snapshot.strings.allDone, systemImage: "pawprint.fill")
    } else if case .loading(let label) = day.kind {
      Label(label, systemImage: "pawprint.fill")
    } else {
      Label("PETTO", systemImage: "pawprint.fill")
    }
  }

  @ViewBuilder
  private var rectangular: some View {
    if case .ready = day.kind, let snapshot = day.snapshot {
      VStack(alignment: .leading, spacing: 1) {
        Label {
          Text(snapshot.pet?.name ?? "").font(.headline).lineLimit(1)
        } icon: {
          Image(systemName: "pawprint.fill")
        }
        .widgetAccentable()
        if let next = day.next {
          Text(next.item.title).lineLimit(1).privacySensitive()
          Text(dueLabel(next, snapshot.strings))
            .foregroundStyle(.secondary)
            .lineLimit(1)
        } else {
          Text(day.total > 0 ? snapshot.strings.allDone : snapshot.strings.nothingToday)
            .foregroundStyle(.secondary)
            .lineLimit(2)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    } else if case .loading(let label) = day.kind {
      // The lock screen draws in one tint: the shape, without colours.
      VStack(alignment: .leading, spacing: 5) {
        Label {
          Text(day.snapshot?.pet?.name ?? "PETTO").font(.headline).lineLimit(1)
        } icon: {
          Image(systemName: "pawprint.fill")
        }
        .widgetAccentable()
        Capsule().fill(.secondary).frame(width: 96, height: 8)
        Capsule().fill(.secondary).frame(width: 60, height: 8)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(label)
    } else {
      Text(messageText)
        .font(.caption)
        .lineLimit(3)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  @ViewBuilder
  private var circular: some View {
    ZStack {
      AccessoryWidgetBackground()
      if case .ready = day.kind, day.total > 0 {
        Gauge(value: Double(day.done), in: 0...Double(day.total)) {
          Image(systemName: "pawprint.fill")
        } currentValueLabel: {
          Text("\(day.done)/\(day.total)")
            .environment(\.layoutDirection, .leftToRight)
        }
        .gaugeStyle(.accessoryCircularCapacity)
        .accessibilityLabel(day.progress ?? "")
      } else {
        Image(systemName: "pawprint.fill")
          .font(.title3)
          .accessibilityLabel(messageText)
      }
    }
  }

  private var messageText: String {
    switch day.kind {
    case .message(let text), .loading(let text): return text
    case .setUp: return FallbackStrings.device.setUp
    case .ready: return day.snapshot?.strings.allDone ?? ""
    }
  }
}
