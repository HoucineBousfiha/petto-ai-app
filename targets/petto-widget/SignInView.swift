import SwiftUI
import WidgetKit

/**
 * Signed out: the sign-in screen's photo (the dog and cat on their bed), the
 * app's logo, one line and a Sign in button. The whole widget opens the app.
 */
struct SignInView: View {
  let snapshot: WidgetSnapshot
  let theme: WidgetTheme
  @Environment(\.widgetFamily) private var family

  private var strings: WidgetSnapshot.Strings { snapshot.strings }
  private var title: String { strings.signInTitle ?? strings.message ?? "" }

  var body: some View {
    switch family {
    case .systemMedium: medium
    case .systemLarge, .systemExtraLarge: large
    default: small
    }
  }

  /** The photo on the leading half; the logo, the line and the button on the other. */
  private var medium: some View {
    GeometryReader { proxy in
      HStack(spacing: 0) {
        Color.clear.frame(width: proxy.size.width * 0.48)
        VStack(alignment: .leading, spacing: 0) {
          brand
          Spacer(minLength: 6)
          headline(.headline, lines: 2)
          Spacer(minLength: 8)
          button
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      }
    }
  }

  /** The photo above; below it the logo, the line, a word on what's inside, and the button. */
  private var large: some View {
    VStack(alignment: .leading, spacing: 0) {
      Spacer(minLength: 0)
      brand
      headline(.title3, lines: 2).padding(.top, 10)
      if let body = strings.signInBody {
        Text(body)
          .font(.system(.subheadline, design: .rounded))
          .foregroundStyle(theme.textSecondary)
          .lineLimit(2)
          .padding(.top, 4)
      }
      button.padding(.top, 14)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  /** The photo behind; the logo at the top, the line and the button at the bottom. */
  private var small: some View {
    VStack(alignment: .leading, spacing: 0) {
      logo(size: 26)
      Spacer(minLength: 0)
      headline(.subheadline, lines: 2)
      button.padding(.top, 8)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }

  private func headline(_ style: Font.TextStyle, lines: Int) -> some View {
    Text(title)
      .font(.system(style, design: .rounded).weight(.semibold))
      .foregroundStyle(theme.textPrimary)
      .lineLimit(lines)
      .minimumScaleFactor(0.85)
      .fixedSize(horizontal: false, vertical: true)
  }

  /** The logo with the name beside it. */
  private var brand: some View {
    HStack(spacing: 7) {
      logo(size: 24)
      Text(verbatim: "PETTO")
        .font(.system(.caption, design: .rounded).weight(.bold))
        .kerning(1)
        .foregroundStyle(theme.primary)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: "PETTO"))
  }

  @ViewBuilder
  private func logo(size: CGFloat) -> some View {
    if let data = WidgetStore.image(named: snapshot.logo), let image = UIImage(data: data) {
      Image(uiImage: image)
        .resizable()
        .scaledToFit()
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
  }

  @ViewBuilder
  private var button: some View {
    let compact = family == .systemSmall || family == .systemMedium
    let label = HStack(spacing: 4) {
      Text(strings.signInAction ?? strings.openHome)
        .lineLimit(1)
      // Points forward in the language's direction (mirrored in Arabic).
      Image(systemName: "arrow.forward")
        .font(.system(size: compact ? 11 : 13, weight: .bold))
    }
    .font(.system(compact ? .footnote : .subheadline, design: .rounded).weight(.semibold))
    .foregroundStyle(theme.onPrimary)
    .padding(.horizontal, compact ? 14 : 18)
    .padding(.vertical, compact ? 7 : 10)
    .background(Capsule().fill(theme.primary))
    .widgetAccentable()

    // A small widget is one link (widgetURL); larger ones can hold their own.
    if family != .systemSmall, let url = WidgetLinks.url(snapshot.links.home) {
      Link(destination: url) { label }
    } else {
      label
    }
  }
}

/** The photo behind SignInView, fading into the app's background so the text reads in both schemes. */
struct SignInBackdrop: View {
  let snapshot: WidgetSnapshot
  let theme: WidgetTheme
  let family: WidgetFamily

  var body: some View {
    GeometryReader { proxy in
      ZStack {
        theme.background
        switch family {
        case .systemMedium:
          photo
            .frame(width: proxy.size.width * 0.56, height: proxy.size.height)
            .clipped()
            // The photo sits on the leading side, so it fades toward the other (right to left in Arabic).
            .overlay(snapshot.rtl ? fade(.trailing, .leading) : fade(.leading, .trailing))
            .frame(maxWidth: .infinity, alignment: .leading)
        case .systemLarge, .systemExtraLarge:
          photo
            .frame(width: proxy.size.width, height: proxy.size.height * 0.6)
            .clipped()
            .overlay(fade(.top, .bottom))
            .frame(maxHeight: .infinity, alignment: .top)
        default:
          photo
            .frame(width: proxy.size.width, height: proxy.size.height)
            .clipped()
            .overlay(
              LinearGradient(
                stops: [
                  .init(color: theme.background.opacity(0), location: 0.25),
                  .init(color: theme.background.opacity(0.9), location: 0.68),
                  .init(color: theme.background, location: 1),
                ],
                startPoint: .top, endPoint: .bottom))
        }
      }
    }
  }

  @ViewBuilder
  private var photo: some View {
    if let data = WidgetStore.image(named: snapshot.backdrop), let image = UIImage(data: data) {
      Image(uiImage: image)
        .resizable()
        .scaledToFill()
        .accessibilityHidden(true)
    } else {
      // Not downloaded yet: the app's warm wash.
      theme.primarySoft
    }
  }

  /** Clear over most of the photo, easing into the background at its edge with the text. */
  private func fade(_ from: UnitPoint, _ to: UnitPoint) -> some View {
    LinearGradient(
      stops: [
        .init(color: theme.background.opacity(0), location: 0.5),
        .init(color: theme.background.opacity(0.75), location: 0.82),
        .init(color: theme.background, location: 1),
      ],
      startPoint: from, endPoint: to)
  }
}
