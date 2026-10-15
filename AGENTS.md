This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Tech Stack

- **Expo SDK 57** with Expo Router (typed routes, React Compiler enabled — see `app.json`).
- **NativeWind (Tailwind)** for all styling — see Styling section.
- **TypeScript** throughout.
- **@expo/ui** for native SwiftUI (iOS) / Jetpack Compose (Android) components, including native tabs — see Navigation section.
- **expo-glass-effect** for iOS liquid glass surfaces.
- **Clerk** (`@clerk/expo`) is the committed auth provider. Skills for Clerk (`clerk-expo`, `clerk-custom-ui`, `clerk-cli`) are pre-installed under `.claude/skills/` — use them when wiring up auth instead of implementing flows from memory.
- **Neon (Postgres)** is the database — see Data & Backend section.
- **Inngest** for background jobs and scheduled tasks — see Data & Backend section.
- **ImageKit** for image optimization and delivery — use ImageKit URLs/transformations for remote images instead of serving raw uploads or hand-rolled resizing. The app's own pictures go through it too — see App Images section.
- **Sentry** (`@sentry/react-native`) for error tracking and monitoring, initialized in `src/app/_layout.tsx`.
- **CodeRabbit** auto-reviews pull requests — treat its comments like a reviewer's, but it is not a substitute for running lint/typecheck yourself before considering a task done.

## Data & Backend

- **Neon** is Postgres — never connect to it or hold its credentials from client-side app code. Access it only through a server-side layer (Expo Router API routes, or a separate backend service); the RN app talks to that layer over HTTP, never directly to the database.
- **Inngest** functions (background jobs, scheduled/cron tasks, event-driven workflows) live in that same server-side layer, not in client code. Docs: https://www.inngest.com/docs
- Check for an existing backend/API directory before assuming where server code goes — this stack is newly committed and the layout isn't settled yet.
- **API routes live in `src/server/routes/api/`**, at the path they answer (`pets/[id]+api.ts` is `/api/pets/[id]`), and each one is listed in `src/server/router.ts`. The only Expo Router API file is `src/app/api/[...path]+api.ts`, which hands every request to that table. Never add a `+api.ts` under `src/app`: Expo bundles each one separately with its own copy of every library, and 48 of them (58 MB) were too big for EAS Hosting to start. `router.test.ts` fails if a route file isn't in the table.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
npm run images:upload       # push new/changed pictures in assets/app-images to ImageKit
```

Run lint and typecheck before declaring any task done.

**Never run the app yourself** — no `expo start`, `expo run:ios`, `expo run:android`, or `eas build --local`. The user always runs the dev server in their own terminal. If you need something confirmed in the running app, ask the user to check rather than starting your own instance.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- **Always use native tabs** for bottom tab navigation — Expo Router's native-tabs (backed by `@expo/ui`, i.e. SwiftUI `TabView` on iOS / Jetpack Compose on Android). Never use the JS-rendered `Tabs` navigator. Check the versioned docs for the current native-tabs API before implementing, since this is a newer Expo Router feature.
  - **Android exception (owner's decision, 2026-10-04):** on Android, `src/app/(tabs)/_layout.tsx` renders a custom bar (`src/components/AndroidTabBar.tsx`) with `expo-router/ui` headless tabs, because the native Android bar can't have the rounded top corners and shadow in PETTO's design. iOS stays on native tabs. Don't switch Android back to native tabs or the JS `Tabs` navigator.
- Docs: https://docs.expo.dev/router/introduction.md

## Styling

- **NativeWind only** — style with the `className` prop and Tailwind utilities. Do not use `StyleSheet.create` or inline `style` objects except for values Tailwind can't express (e.g. dynamic runtime values).
- Keep `tailwind.config.js` `content` globs in sync when adding new source directories.
- **Every colour comes from the theme** — see Light & Dark Mode below.
- **Bottom sheets** use the sheet design system in `src/components/sheet` (`SheetHeader`, `SheetCard`, `ChoiceTile`/`ChoicePill`, `SheetTextField`, `SelectRow`, `TipCard`, `ActionRow`, `SheetFooter`) and its color tokens (`card-line`, `line`, `field`, `well`, `tint`, `tip`), with `surface="cream"` on short sheets. The New Activity sheet (`src/components/AddCareSheet.tsx`) is the reference. The Add a pet flow keeps its own design by the owner's choice.
- Match the visual language in `design/` (`app-design-system.png`, `auth-ui-screen.png`, etc.) when building new screens.
- **iPad**: the app runs full screen on iPad, in every orientation (phones stay portrait). Content keeps to a 600-point column, centred (`CONTENT_COLUMN` / `CONTENT_COLUMN_STYLE` / `useContentWidth()` in `src/theme/layout.ts`). `<ScreenBackground>` centres a screen's content in that column by itself. A screen with a ScrollView passes `fullWidth`, then puts `CONTENT_COLUMN` on its header, its footer and its ScrollView's `contentContainerClassName`, so the list still scrolls from the iPad's edges. Full-screen photos stay full width. Never size anything from `Dimensions.get()` at module level, because an iPad turns and resizes; use `useWindowDimensions()`. A `Modal` takes `supportedOrientations={ALL_ORIENTATIONS}`. Sheets keep to the column by themselves.

## App Images — always served from ImageKit

Every picture the app shows (backgrounds, illustrations, the logo, pet portraits) is served from ImageKit, never bundled. Big PNGs bundled with `require()` made screens appear first and their images a moment later.

- **Never `require()` a picture in app code.** To add one:
  1. Put the original in `assets/app-images/`, named in kebab-case (`pet-done-decoration.png`). The file name, without its extension, becomes the image's name in code.
  2. Run `npm run images:upload`. It uploads new and changed pictures to ImageKit's `/app-images` folder and updates `src/utils/app-images.json`, which records each picture's address, size and blurred preview. Don't edit that file by hand.
  3. Add the picture's display width to `SHOWN_WIDTH` in `src/utils/app-images.ts`: the widest it's ever shown, in points, or `"screen"` for full-screen backgrounds. The typecheck fails until you do.
  4. Render it with `<AppImage name="…" />` from `@/components/AppImage`. It takes `className`, `contentFit`, `style` and the other expo-image props.
  5. Commit the picture together with the updated `app-images.json`.
- **To change a picture**, replace the file in `assets/app-images/` (same name) and run the upload again. The upload names each version after its content, so the change gets a fresh URL and nobody sees an old cached copy. Never delete files from ImageKit's `/app-images`: builds people already have still point at the old versions.
- **If a screen's picture must be ready on its very first frame** (a screen that can open at launch), add it to `FIRST_SCREEN` in `src/utils/app-images.ts`. The splash then waits briefly for it.
- **Videos** work the same way: put the MP4 in `assets/app-videos/` and run `npm run images:upload`. It goes to ImageKit's `/app-videos` and into `videos` in `app-images.json`. The launch splash (`splash-light`, `splash-dark`, rendered by `src/components/AnimatedSplash.tsx`) streams from ImageKit with `tr:orig-true`, since without it ImageKit re-encodes the video, then plays from a copy saved on the phone (`src/utils/splash-video.ts`). Its background colour is the `splash` token, and it must match the native splash colours in `app.json`.
- **What stays bundled:** native build-time assets set in `app.json` (app icon, splash, notification icon, adaptive icons), and tiny icons inside controls, like the 8 KB Google logo on its button. Icons otherwise come from the icon libraries.
- **Pet avatars and care illustrations** are the exceptions to the folder above. Each lives in its own ImageKit folder, managed there directly.
- **Pet avatars** are managed directly in ImageKit's `/pets-avatar` folder, one per pet type, named after the type in kebab-case (`dog.png`, `guinea-pig.png`). They show wherever a pet has no photo, and in the pet type pickers.
  - **To add or replace one,** upload it there under the type's name, then run `npm run images:upload`, which lists the folder into `app-images.json`.
  - **Give a new avatar its card colours** in `WASH` in `src/theme/pet-art.ts`; the typecheck asks for them.
  - **Render a type's avatar** with `<PetTypeAvatar species={…} size={…} />` from `@/components/PetPhoto`. Use `<PetAvatarImage type={…} />` when you already have the avatar from `petAvatarFor()`.
  - **A type with no avatar** (one the owner typed in, one the AI didn't recognise, or no type at all) gets `unknown-pet.png`, the pet with a question mark; `petAvatarFor()` returns it. Don't fall back to an icon.
  - **Avatars are served trimmed to their medallion**, so one drawn with a margin or a soft shadow around it still fills its circle like the rest.
  - **Never save an avatar URL to a pet.** `photoUrl` stays null until the owner adds a photo; the avatar follows the pet's species.
  - **New pet types** belong in `ALL_PET_TYPES` in `src/utils/pet-details.ts`. The AI that reads a pet's description takes its species list from there too.
- **Care illustrations** are managed directly in ImageKit's `/care-activities-illustrations` folder, one per care type, named after the type (`feeding.png`, `appointment.png`). They're the picture of a care type everywhere in the app: activity cards, the New Activity type grid, Home's filters, notifications, the routine screens. Never use an icon for a care type.
  - **To add or replace one,** upload it there under the type's name (a transparent PNG; it's served trimmed to the drawing), then run `npm run images:upload`. A new care type fails the typecheck until its illustration is listed.
  - **Give a new one its wash** in `WASH` in `src/theme/care-types.ts`: a pastel that fits the owner's palette there, and a deep version of the same hue for dark mode.
  - **Render it** with `<CareTypeTile type={…} size={…} />` from `@/components/CareTypeTile` (the illustration on its wash; `shape="circle"` in lists and chips). Use `<CareIllustration type={…} />` from `@/components/AppImage` only where there's no tile.
- **User photos** (pets, profiles) go through ImageKit separately: the upload in `src/hooks/use-image-picker.ts`, and size them with `getPetImageUrl` / `getUserImageUrl` from `@/utils/imagekit`.

## Light & Dark Mode — required for every feature

PETTO supports Light, Dark and System appearance (picked in `src/app/settings.tsx`). **Every new or changed screen, sheet and component must work in both light and dark mode, even when the task doesn't mention it.** A feature that only looks right in light mode is not done.

- **Colours are tokens.** Each one lives in `src/theme/palette.js` with a light and a dark value. Never hardcode a hex, `rgba(...)`, `bg-white` or an arbitrary colour class (`bg-[#…]`). If no token fits, add one to *both* palettes, with a comment saying what it's for.
- **Use the token's class** (`bg-card`, `bg-background`, `text-text-primary`, `text-text-secondary`, `border-card-line`, `bg-primary/10`). These switch with the theme by themselves.
- **Use `useTheme()` from `@/theme` where a class can't reach**: icon `color`, `placeholderTextColor`, `ActivityIndicator`, `RefreshControl`, animated colours, and inline styles with runtime values. It returns `colors`, `shadows` (`card`, `raised`, `floating`, `bottomBar`), `backdrop`, `scheme` and `isDark`. Use `withAlpha(colors.x, 0.12)` for translucent tints.
- **Surfaces stack from back to front**: `background-warm` (screens), `background` (sheets), `card` (cards and raised controls), `field` (inputs). White on a coloured fill is `on-primary`.
- **Shadows**: use `shadows.*`. Warm-brown shadows vanish in dark mode.
- **Care types**: show them with `<CareTypeTile />` (see App Images); its washes switch with the theme by themselves.
- **Native pieces**: pass `themeVariant={scheme}` to iOS `DateTimePicker` and `colorScheme={scheme}` to `GlassView`. Don't add a per-screen `<StatusBar>`; the root layout sets it from the theme.
- **Photos and illustrations** stay the same in both modes. If text or controls sit on a bright image, add a dark-mode scrim (`experimental_backgroundImage` gradient) so they stay readable.
- The `design/` files show light mode only. Build dark mode from the tokens rather than inventing new colours.

## Languages — required for every feature

PETTO speaks English, French and Arabic. The first launch takes the device's language and keeps it (English if the device's isn't one of the three); after that only Settings (`src/app/settings.tsx`) changes it. **Every new or changed string must be translated into all three, and every screen must work right to left, even when the task doesn't mention it.** The owner cares most that the Arabic is correct.

- **No hardcoded text.** Every label, placeholder, alert, accessibility label and error goes through `const t = useT()` from `@/i18n` (`getT()` outside a component, e.g. in an alert raised from a callback). Add the key to `src/i18n/messages/en.ts`, then to `fr.ts` and `ar.ts`; they're typed against English, so a missing key fails the typecheck.
- **Anything with a number or a name is a function**, so each language handles its grammar: Arabic counts take a singular, a dual, a plural (3–10) and an accusative singular (11–99) via `arabicCount` in `src/i18n/plural.ts`, and its dual changes after a preposition ("ساعتان", but "قبل ساعتين"). Write Modern Standard Arabic with Western digits; French uses "vous", 24-hour time and decimal commas. Don't build sentences by joining fragments.
- **Dates and times** come from `t.dates` (`time`, `dayMonth`, `weekdayDayMonth`, `monthYear`, `leadTime`…), never from hand-made month arrays or `toLocale*`. Pass `locale={t.dates.pickerLocale}` to iOS `DateTimePicker`.
- **Saved values stay in English** (species, sex, activity level, grooming). Show them with `translateValue(t.petFacts.species, value)`; take the choices from `src/utils/pet-details.ts`. What the owner types (names, activity titles, notes) is shown as typed.
- **Right to left**: Arabic restarts the app with `I18nManager.forceRTL`, so flexbox, margins, padding and `left`/`right` flip by themselves. What doesn't flip, use `@/i18n/direction` for: arrow icons (`BACK_CHEVRON`, `FORWARD_CHEVRON`, `FORWARD_ARROW`), `translateX` animations and swipe gestures (`READING_DIRECTION`), and horizontal ScrollView offsets (`offsetFromStart`, since Android reports them from the left). Clocks and numbers read left to right: give a row of digits `style={{ direction: "ltr" }}`.
- **The server words things too.** It reads the app's language from the `X-Petto-Language` header (`requestLanguage()` in `src/server/http.ts`) for suggestions and AI output, and from `users.language` for reminders. Server copy also comes from `src/i18n/messages`, so keep those files free of React Native imports.

## Home Screen Widgets

PETTO has home screen widgets (Daily care, Next care) and iOS lock screen widgets: `src/widgets/` (JS), `targets/petto-widget/` (iOS WidgetKit, via `@bacons/apple-targets`), `modules/petto-widgets/` (the app's native bridge, and the Android widgets). Read `docs/widgets.md` before changing them.

- **The app decides, the widgets draw.** The app writes everything they show, its words, colours, order and 48 hours of entries, into one snapshot (`src/widgets/snapshot.ts`). Never put care rules or user-facing text in the Swift or Kotlin code.
- **A tick on a widget goes through `careQueue`**, like a tick on Home (`src/widgets/taps.ts`). Never add a second way to complete an activity.
- **Widget text goes in `widget` in the messages files**, in all three languages. The picker's names and the set-up message are also copied natively; `native-copies.test.ts` keeps them the same.
- **Changing the snapshot's shape** means bumping its version in `snapshot.ts` and in both native readers.
- **Native widget changes need a new development build** (`npx expo prebuild --clean`); tell the user, don't run it.

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## UI Development Workflow

When building or modifying a UI screen:

1. **Reference the design** — open the matching design file from `design/` (e.g. `create-pet-form-ui-screen.png`, `auth-ui-screen.png`) to understand the target layout, spacing, colors, and components.
2. **Take a simulator screenshot** — after each round of changes, use the simulator screenshot tool to capture the current state of the screen in the running app.
3. **Compare and iterate** — compare the screenshot against the design file. If the UI does not match the design, identify the differences (spacing, colors, typography, alignment, component structure, etc.), make corrections, and take another screenshot. **Repeat this loop until the implementation matches the provided design.**
4. **Check dark mode too** — switch to Dark (Settings, or `xcrun simctl ui <udid> appearance dark` while the app is on System) and screenshot again. Look for unreadable text, white or light surfaces that didn't switch, invisible borders or icons, and bright images without a scrim. Then switch back.
5. **Check Arabic too** — switch to العربية in Settings (the app restarts right to left) and screenshot again. Look for English left behind, arrows pointing the wrong way, swipes or slides going the wrong way, and text that overflows. Then switch back.
6. **Do not declare the task done** until the simulator screenshot closely matches the design provided by the app owner *and* the screen reads well in dark mode and in Arabic. Pixel-perfection is not required, but layout, visual hierarchy, colors, and component structure must match.

The user runs the dev server — never start it yourself. If the simulator is not available or the app is not running, ask the user to start it before beginning the visual QA loop.

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build — tell the user to rebuild (`npx expo run:ios|android` locally, or `eas build --profile development`) rather than running it yourself.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
