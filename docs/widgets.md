# Home screen & lock screen widgets

Two widgets, on both platforms, for the pet on show in the app:

| Widget | iOS | Android |
|---|---|---|
| **Daily care**: the pet, the day's "2 of 5 done", the activities with their ticks, Switch pet and Assistant buttons | Medium (up to 3 activities), Large (up to 6, plus a progress bar); fewer when a large text size leaves no room, so the header stays in view | 4×2 by default, resizable (1–5 activities by height; progress bar from ~3 rows tall) |
| **Next care**: the pet, what's next and when, its tick | Small; Lock Screen inline, rectangular and circular (the day's progress) | 2×2 |

Android has no lock screen widgets on phones, so there's no lock screen variant there.

## How it works

The widgets run without the app, and without JavaScript. So the app works out **everything they show**
and hands it over as one file. The widgets only draw it.

```
app (JS)                                    widget (Swift / Kotlin)
────────                                    ───────────────────────
src/widgets/sync.ts ── snapshot.json ─────▶ picks the entry for now, draws it
  builds snapshot.ts from the cached
  pets + day + offline queue, in the
  app's language, with both palettes
                                            tick ──▶ taps/<uuid>.json   (one file per tick)
src/widgets/taps.ts ◀── reads taps/ ──────
  queues each tick in careQueue (same
  as a tick on Home), then removes it
careQueue ── POST /api/care/occurrences/action (Idempotency-Key, recordedAt)
```

- **Where the files live.** iOS uses the App Group `group.com.houcinebousfiha.petto`, folder `petto-widget/`.
  Android uses the app's `files/petto-widget/`. Both hold `snapshot.json`, `taps/` and `images/` (the
  pet's picture and the care illustrations, downloaded by the app; the widgets never touch the network).
- **The snapshot** (`src/widgets/snapshot.ts`, tested in `snapshot.test.ts`) holds:
  - entries for the next 48 hours, one each time an activity falls due, is missed, or a day starts,
    each grouped exactly like Home (`groupForHome`);
  - every label in the app's language, and the progress wording for every count a tick can reach;
  - both palettes, the appearance setting, the RTL flag, and the links.
  - After `staleAt` (48 h) the widgets show "Open PETTO to bring Milo's day up to date" rather than an
    old day.
- **One source of truth.** A tick on the widget isn't a second completion path. It's a file that the
  app's `careQueue` takes in (on launch, on returning to the foreground, or at once if the app is
  running, through the module's `onWidgetTap` event) and sends like any offline tap. It goes with its
  idempotency key and the time it was ticked, so History shows that time. Until the server has it, the
  widget shows the tick faded and the header says "Waiting to sync". If the server refuses it (the
  activity was deleted, the plan changed), the queue drops it and the next snapshot shows the server's
  state.
- **Reminders.** A tick also takes the activity's reminders that are still waiting on the phone off
  (`petto-care:{planId}:{date}:{time}:due|heads-up`). Server pushes still follow the server, which only
  hears about the tick once the app sends it.
- **Accounts.** Each tick carries the `userId` of the snapshot it was made on. Ticks for another account
  are dropped, never sent. Signing out writes a `signedOut` snapshot (no pet, no activities) and
  deletes the pictures and any unsent ticks.
- **Switching account (or pet).** The widgets change at once, not after a fetch. If the new account's
  pets or the pet's day aren't on the phone yet, the app writes a `loading` snapshot and the widgets draw
  a skeleton (iOS `SkeletonBlock` in `WidgetViews.swift`, Android `WidgetSkeleton.kt`). The day replaces
  it the moment it's fetched, without the usual write delay. A `loading` snapshot goes stale after two
  minutes (`WIDGET_LOADING_MS`), so a fetch that never finishes ends on "Open PETTO…", not a skeleton.
  On a normal launch the widgets keep the account's last day while the cache is read back, so they
  don't flash a skeleton. Widgets older than this state show its `strings.message` ("Loading Milo's
  day…"), so it didn't need a snapshot version bump.
- **Pet selection.** Every widget follows the app's active pet (`pickActivePet`). Switch pet opens Home's
  existing pet switcher. There's no per-widget pet choice in v1.
- **Links** (`src/widgets/links.ts`, handled in `src/app/+native-intent.tsx`):
  - `petto://widget/home`
  - `…/pets`: Home with the switcher open;
  - `…/assistant`
  - `…/task?petId&planId&date&time`: Home on that activity, through `requestCareFocus`, like a tapped
    reminder.

## Changing things

- **New widget text.** Add it under `widget` in `src/i18n/messages/{en,fr,ar}.ts` and pass it through
  `WidgetStrings` in `snapshot.ts`. The picker's names, the descriptions and `setUp` also live natively
  (`targets/petto-widget/WidgetStore.swift` `FallbackStrings`, and
  `modules/petto-widgets/android/src/main/res/values*/petto_widget_strings.xml`) for before the app has
  run. `native-copies.test.ts` fails until those match.
- **Colours.** These come from `src/theme/palette.js` (`WIDGET_COLOR_TOKENS`). The Android fallback
  colours (`res/values*/petto_widget_colors.xml`) are checked by the same test. The iOS colour sets are
  generated from the palette in `expo-target.config.js`.
- **Snapshot shape.** If you change it, bump `WIDGET_SNAPSHOT_VERSION` in `snapshot.ts` *and*
  `snapshotVersion` / `SNAPSHOT_VERSION` in the native readers, and update their Codable / JSON models.
  An old widget shows "Open PETTO to set up" until the app writes the new version.
- **Native code needs a new development build.** This covers anything under `targets/petto-widget` or
  `modules/petto-widgets`, `app.json`'s App Group, and the first install of this feature:
  `npx expo prebuild --clean`, then `npx expo run:ios|android` (or
  `eas build --profile development`). An OTA update can't add the widgets: the module returns `null`
  and the app skips them.
- **Release builds (iOS).** The App Group needs to exist on the Apple Developer account for both
  `com.houcinebousfiha.petto` and `com.houcinebousfiha.petto.widget`. EAS credentials set this up when
  it manages the profiles.

## Platform limits

- **iOS** redraws when the app writes (`WidgetCenter.reloadAllTimelines`), and otherwise at the entry
  times in the snapshot. Ticking needs iOS 17; the app's minimum is already 17 because of Clerk. On
  iOS 16 the circle opens the activity instead. The lock screen activity title is `privacySensitive`.
- **Android** redraws when the app writes. Otherwise it redraws at the next entry through an inexact
  alarm (it can be a few minutes late in Doze), and every 30 minutes (`updatePeriodMillis`).
  - With System appearance on Android 12+, the launcher switches the colours with dark mode by itself.
  - On Android 11 and below, or with Light or Dark picked in the app, a dark mode change shows on the
    widget's next redraw.
  - The picker's name and description follow the *phone's* language, since Android reads them from
    resources. Everything inside the widget follows the app's language.
- **Sync** happens only when the app runs. A tick made while the app is closed reaches the server, and
  other devices, the next time PETTO opens. A server push for that activity can still arrive before
  then.
- **Conflicts.** The last action to reach the server wins, as with offline taps in the app.
