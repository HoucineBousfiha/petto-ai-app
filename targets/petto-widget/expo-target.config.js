// PETTO's home screen and lock screen widgets (WidgetKit). They draw what the
// app last wrote to the App Group (src/widgets/snapshot.ts) with its colours;
// these colour sets, from the same palette, are only for before the app has
// written anything.
const { light, dark } = require("../../src/theme/palette.js");

/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: "widget",
  name: "PettoWidget",
  displayName: "PETTO",
  bundleIdentifier: ".widget",
  // Expo SDK 57's minimum, like the notification service, so the widget never
  // raises the app's (Clerk already puts it at 17.0). Ticking on the widget
  // needs iOS 17; on 16 it opens the activity instead.
  deploymentTarget: "16.4",
  frameworks: ["SwiftUI", "WidgetKit", "AppIntents"],
  colors: {
    $accent: { color: light.primary, darkColor: dark.primary },
    $widgetBackground: { color: light.background, darkColor: dark.background },
    Background: { color: light.background, darkColor: dark.background },
    TextPrimary: { color: light.textPrimary, darkColor: dark.textPrimary },
    TextSecondary: { color: light.textSecondary, darkColor: dark.textSecondary },
  },
  entitlements: {
    "com.apple.security.application-groups":
      config.ios.entitlements["com.apple.security.application-groups"],
  },
});
