import SwiftUI
import WidgetKit

/** The app's colours (src/theme/palette.js, sent in the snapshot) for the scheme on show. */
struct WidgetTheme {
  let palette: WidgetSnapshot.Palette?

  init(_ snapshot: WidgetSnapshot?, _ scheme: ColorScheme) {
    palette = snapshot.map { scheme == .dark ? $0.colors.dark : $0.colors.light }
  }

  private func color(_ hex: KeyPath<WidgetSnapshot.Palette, String>, fallback: Color) -> Color {
    palette.map { Color(hex: $0[keyPath: hex]) } ?? fallback
  }

  var background: Color { color(\.background, fallback: Color("Background")) }
  var card: Color { color(\.card, fallback: Color("Background")) }
  var primary: Color { color(\.primary, fallback: .accentColor) }
  var primarySoft: Color { color(\.primarySoft, fallback: Color("Background")) }
  var onPrimary: Color { color(\.onPrimary, fallback: .white) }
  var success: Color { color(\.success, fallback: .accentColor) }
  var textPrimary: Color { color(\.textPrimary, fallback: Color("TextPrimary")) }
  var textSecondary: Color { color(\.textSecondary, fallback: Color("TextSecondary")) }
  var textMuted: Color { color(\.textMuted, fallback: Color("TextSecondary")) }
  var outline: Color { color(\.outline, fallback: Color("TextSecondary")) }
  var track: Color { color(\.track, fallback: Color("TextSecondary").opacity(0.2)) }
  var danger: Color { color(\.danger, fallback: .red) }
  var tint: Color { color(\.tint, fallback: Color("Background")) }
}

extension Color {
  /** "#af674d" → the colour; anything unreadable is clear. */
  init(hex: String) {
    let value = UInt64(hex.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16) ?? 0
    self.init(
      .sRGB,
      red: Double((value >> 16) & 0xFF) / 255,
      green: Double((value >> 8) & 0xFF) / 255,
      blue: Double(value & 0xFF) / 255)
  }
}

/**
 * Lays a widget out in the app's language direction and, when the owner picked
 * Light or Dark in Settings rather than System, in that scheme.
 */
struct AppearanceScope<Content: View>: View {
  let snapshot: WidgetSnapshot?
  @ViewBuilder let content: () -> Content

  var body: some View {
    let directed = content()
      .environment(\.layoutDirection, snapshot?.rtl == true ? .rightToLeft : .leftToRight)
    switch snapshot?.appearance {
    case "dark": directed.environment(\.colorScheme, .dark)
    case "light": directed.environment(\.colorScheme, .light)
    default: directed
    }
  }
}

enum WidgetLinks {
  static func url(_ string: String?) -> URL? {
    string.flatMap(URL.init(string:))
  }

  /** Home on one activity: the task link with its slot filled in. */
  static func task(_ snapshot: WidgetSnapshot, _ item: WidgetSnapshot.Item) -> URL? {
    func encoded(_ s: String) -> String {
      s.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed.subtracting(CharacterSet(charactersIn: "&=:"))) ?? s
    }
    let link = snapshot.links.task
      .replacingOccurrences(of: "{petId}", with: encoded(item.petId))
      .replacingOccurrences(of: "{planId}", with: encoded(item.planId))
      .replacingOccurrences(of: "{date}", with: encoded(item.date))
      .replacingOccurrences(of: "{time}", with: encoded(item.time))
    return URL(string: link)
  }
}

/** The pet's photo, or its type's avatar; its initial until the picture is on the phone. */
struct PetAvatar: View {
  let snapshot: WidgetSnapshot?
  let size: CGFloat
  let theme: WidgetTheme

  var body: some View {
    ZStack {
      Circle().fill(theme.primarySoft)
      if let data = WidgetStore.image(named: snapshot?.pet?.image), let image = UIImage(data: data) {
        Image(uiImage: image)
          .resizable()
          .scaledToFill()
      } else if let name = snapshot?.pet?.name, let initial = name.first {
        Text(String(initial).uppercased())
          .font(.system(size: size * 0.45, weight: .semibold, design: .rounded))
          .foregroundStyle(theme.primary)
      } else {
        Image(systemName: "pawprint.fill")
          .font(.system(size: size * 0.42))
          .foregroundStyle(theme.primary)
      }
    }
    .frame(width: size, height: size)
    .clipShape(Circle())
    .accessibilityHidden(true)
  }
}

/** A care type's illustration on its wash, as in the app (CareTypeTile). */
struct CareTile: View {
  let item: WidgetSnapshot.Item
  let size: CGFloat
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    ZStack {
      Circle().fill(Color(hex: scheme == .dark ? item.wash.dark : item.wash.light))
      if let data = WidgetStore.image(named: item.image), let image = UIImage(data: data) {
        Image(uiImage: image)
          .resizable()
          .scaledToFit()
          .padding(size * 0.14)
      }
    }
    .frame(width: size, height: size)
    .accessibilityHidden(true)
  }
}

/** The check circle: empty while open, a tick once done (faded until it's synced), a dash if skipped. */
struct CheckMark: View {
  let row: CareRow
  let size: CGFloat
  let theme: WidgetTheme

  var body: some View {
    ZStack {
      if row.isDone {
        Circle().fill(theme.success)
        Image(systemName: "checkmark")
          .font(.system(size: size * 0.5, weight: .bold))
          .foregroundStyle(theme.onPrimary)
      } else if row.isSkipped {
        Circle().fill(theme.track)
        Image(systemName: "minus")
          .font(.system(size: size * 0.5, weight: .bold))
          .foregroundStyle(theme.textSecondary)
      } else {
        Circle().strokeBorder(row.isOverdue ? theme.danger : theme.outline, lineWidth: 2)
      }
    }
    .opacity(row.isPending ? 0.55 : 1)
    .frame(width: size, height: size)
    .widgetAccentable()
  }
}

/**
 * The tick as a button while the activity is open (iOS 17); just the mark once
 * it's closed. On iOS 16, which has no buttons in widgets, it opens the
 * activity in the app (`fallback`) instead.
 */
struct CheckControl: View {
  let row: CareRow
  let size: CGFloat
  let theme: WidgetTheme
  var fallback: URL? = nil

  var body: some View {
    if row.isOpen, #available(iOS 17.0, *) {
      Button(intent: CompleteCareIntent(key: row.id)) {
        CheckMark(row: row, size: size, theme: theme)
          // A bigger target than the circle, within the row.
          .padding(6)
          .contentShape(Rectangle())
      }
      .buttonStyle(.plain)
      .padding(-6)
      .accessibilityLabel(row.accessibilityLabel)
    } else if row.isOpen, let fallback {
      Link(destination: fallback) {
        CheckMark(row: row, size: size, theme: theme)
      }
      .accessibilityLabel(row.accessibilityLabel)
    } else {
      CheckMark(row: row, size: size, theme: theme)
        .accessibilityLabel(row.accessibilityLabel)
    }
  }
}

/** "Overdue · Yesterday, 9:00 AM": said in words too, not only in red. */
func dueLabel(_ row: CareRow, _ strings: WidgetSnapshot.Strings) -> String {
  row.isOverdue ? "\(strings.overdue) · \(row.row.label)" : row.row.label
}

/** A small round icon link: Switch pet, the assistant. */
struct IconLink: View {
  let url: URL?
  let systemName: String
  let label: String
  let theme: WidgetTheme

  var body: some View {
    if let url {
      Link(destination: url) {
        Image(systemName: systemName)
          .font(.system(size: 13, weight: .semibold))
          .foregroundStyle(theme.primary)
          .frame(width: 30, height: 30)
          .background(Circle().fill(theme.tint))
      }
      .accessibilityLabel(label)
    }
  }
}

/** The thin progress bar under the day's count. */
struct ProgressBar: View {
  let fraction: Double
  let theme: WidgetTheme

  var body: some View {
    GeometryReader { proxy in
      ZStack(alignment: .leading) {
        Capsule().fill(theme.track)
        Capsule().fill(theme.primary)
          .frame(width: max(0, min(1, fraction)) * proxy.size.width)
          .widgetAccentable()
      }
    }
    .frame(height: 4)
    .accessibilityHidden(true)
  }
}

/**
 * A placeholder shape while the app fetches another account's day. Widgets
 * can't animate, so the app's shimmer is caught at its brightest: the track
 * colour with a sharp band of light across it.
 */
struct SkeletonBlock: View {
  var width: CGFloat? = nil
  let height: CGFloat
  var circle = false
  let theme: WidgetTheme
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let light = Color.white.opacity(scheme == .dark ? 0.09 : 0.7)
    let sheen = LinearGradient(
      stops: [
        .init(color: .clear, location: 0.2),
        .init(color: light, location: 0.45),
        .init(color: .clear, location: 0.7),
      ],
      startPoint: .topLeading, endPoint: .bottomTrailing)
    Group {
      if circle {
        Circle().fill(theme.track).overlay(Circle().fill(sheen))
      } else {
        RoundedRectangle(cornerRadius: height / 2, style: .continuous)
          .fill(theme.track)
          .overlay(RoundedRectangle(cornerRadius: height / 2, style: .continuous).fill(sheen))
      }
    }
    .frame(width: width ?? (circle ? height : nil), height: height)
    .frame(maxWidth: width == nil && !circle ? .infinity : nil, alignment: .leading)
  }
}

/** The pet's avatar and name once the app knows the pet; placeholders before then. */
struct SkeletonHeader: View {
  let snapshot: WidgetSnapshot?
  let avatar: CGFloat
  let theme: WidgetTheme

  var body: some View {
    HStack(spacing: 10) {
      if let name = snapshot?.pet?.name {
        PetAvatar(snapshot: snapshot, size: avatar, theme: theme)
        VStack(alignment: .leading, spacing: 5) {
          Text(name)
            .font(.system(.headline, design: .rounded))
            .foregroundStyle(theme.textPrimary)
            .lineLimit(1)
          SkeletonBlock(width: 64, height: 8, theme: theme)
        }
      } else {
        SkeletonBlock(height: avatar, circle: true, theme: theme)
        VStack(alignment: .leading, spacing: 6) {
          SkeletonBlock(width: 82, height: 11, theme: theme)
          SkeletonBlock(width: 56, height: 8, theme: theme)
        }
      }
      Spacer(minLength: 0)
    }
  }
}

/** One activity row's placeholder: the check, the care tile, its title and time. */
struct SkeletonRow: View {
  let large: Bool
  let titleWidth: CGFloat
  let theme: WidgetTheme

  var body: some View {
    HStack(spacing: 10) {
      SkeletonBlock(height: large ? 24 : 22, circle: true, theme: theme)
      SkeletonBlock(height: large ? 30 : 24, circle: true, theme: theme)
      if large {
        VStack(alignment: .leading, spacing: 5) {
          SkeletonBlock(width: titleWidth, height: 10, theme: theme)
          SkeletonBlock(width: 48, height: 7, theme: theme)
        }
        Spacer(minLength: 0)
      } else {
        SkeletonBlock(width: titleWidth, height: 10, theme: theme)
        Spacer(minLength: 4)
        SkeletonBlock(width: 38, height: 8, theme: theme)
      }
    }
  }
}

/** Signed out, no pet, not loaded, out of date, or never set up: one calm line and the app. */
struct MessageView: View {
  let day: CareDay
  let theme: WidgetTheme
  let compact: Bool

  var text: String {
    switch day.kind {
    case .message(let text): return text
    default: return FallbackStrings.device.setUp
    }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      PetAvatar(snapshot: day.snapshot, size: compact ? 32 : 36, theme: theme)
      if let name = day.snapshot?.pet?.name {
        Text(name)
          .font(.system(.headline, design: .rounded))
          .foregroundStyle(theme.textPrimary)
          .lineLimit(1)
      }
      Spacer(minLength: 0)
      Text(text)
        .font(.system(compact ? .caption : .subheadline, design: .rounded))
        .foregroundStyle(theme.textSecondary)
        .lineLimit(compact ? 4 : 3)
        .minimumScaleFactor(0.85)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }
}

extension View {
  /**
   * The widget's background. iOS 17 draws it behind the content and keeps the
   * content inside its margins; iOS 16 has neither, so the content gets the
   * margins (`padded`) itself.
   */
  @ViewBuilder
  func widgetBackground<Background: View>(padded: Bool = true, _ background: () -> Background) -> some View {
    if #available(iOS 17.0, *) {
      containerBackground(for: .widget, content: background)
    } else {
      self.padding(padded ? 16 : 0).background(background())
    }
  }
}

/** Signed out (and not merely out of date): the widget invites the owner in. */
func isSignedOut(_ day: CareDay) -> Bool {
  guard case .message = day.kind, let snapshot = day.snapshot else { return false }
  return snapshot.state == "signedOut"
}
