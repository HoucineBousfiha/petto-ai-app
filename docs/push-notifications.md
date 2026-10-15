# Care reminders: push notifications

PETTO reminds owners when a pet's care activity is due, for example "Time to feed Max · Breakfast · 8:00 AM".
Reminders are scheduled and sent by the backend (Inngest reading Neon), so they arrive even if
the app hasn't been opened for days, and they follow every change to an activity no matter
where it was made.

| | Status |
|---|---|
| Android | **Verified on the emulator on 2026-10-04** (Pixel 7, API 37, Google Play image): the device registered, a reminder arrived on time through FCM (receipt `ok`), and tapping it from the background opened that activity. Not yet tried: tapping from a killed app, the in-app prompt on a fresh install, completing or editing before the reminder fires. |
| iOS | Code and config complete (same code paths). **Not verified, not testable yet**: remote push on iOS needs an APNs key, which needs a paid Apple Developer account. See [iOS](#ios-configured-not-verified). |

## How it works

```
App ── POST /api/push-tokens ──▶ Neon: push_tokens (one row per device)

Activity created/edited/completed ──▶ API route ──▶ Inngest event
                                                      │
       ┌──────────────────────────────────────────────┘
       ▼
plan-care-reminders (events + a 30-min cron)
   reads care_plans + overrides from Neon, finds every reminder (and heads-up) going out
   in the next 2 h, emits one care/reminder.scheduled event per reminder
       │
       ▼
deliver-care-reminder (one run per reminder)
   sleeps until the reminder time → re-checks the activity in Neon
   (still pending? same time? not deleted?) → claims it in care_reminder_deliveries
   → adds it to the user's notification history (notifications table)
   → Expo Push API ──▶ FCM (Android) / APNs (iOS) ──▶ device
   → checks push receipts 1 min (and 15 min) later
       │
       ▼
Tap ──▶ app opens Home on that pet and day, with the activity's sheet open,
        and marks the reminder read in the history
```

- **Firebase Cloud Messaging is the Android transport.** The app gets an *Expo push token*.
  When the server sends to it, Expo's push service delivers through FCM using the FCM V1 service
  account key stored in your EAS credentials. On iOS, the same Expo token is delivered through
  APNs, so Firebase isn't involved on iOS at all.
- **Edits never leave stale reminders.** Each sleeping run re-derives its reminder from Neon
  when it wakes. If the activity was edited, completed, skipped, snoozed, or deleted in the
  meantime, the run drops it. The planner run that the change triggered has already scheduled
  the replacement.
- **At most one push per reminder.** `care_reminder_deliveries.reminder_key` is unique, and
  `deliver-care-reminder` is idempotent on that key. On the device, a later push for the same
  activity replaces the earlier one instead of stacking.
- **Timing.**
  - Every activity's reminder fires at its due time. An activity can also have a
    [heads-up](#heads-up-remind-me-before) ahead of it.
  - A reminder whose time had already passed when the activity was added or edited doesn't fire.
  - A reminder that would be more than 30 minutes late (for example after an outage) is dropped.
    A heads-up is dropped once less than half its lead is left.
- **Time zones.** Activity times are wall-clock times in the owner's time zone, and the server
  converts them using the plan's zone (DST-safe), never its own.

## One-time setup

Do these in order. Steps 2 and 3 happen in web consoles.

### 0. The package name

`android.package` and `ios.bundleIdentifier` in `app.json` are both
`com.houcinebousfiha.petto`. The Firebase Android app, the EAS credentials, and the future Play
Store listing are all tied to it. Changing it later means re-registering the app in Firebase,
downloading a new `google-services.json`, and re-uploading credentials. It can't change at all
once the app is published.

### 1. Link the project to EAS

```bash
npx eas-cli@latest login
npx eas-cli@latest init
```

`eas init` creates the project on expo.dev and writes `extra.eas.projectId` and `owner` into
`app.json`. Commit that. The app needs the `projectId` to get an Expo push token; without it,
the Metro log shows `[push] No EAS projectId in the app config`.

### 2. Create the Firebase project and register the Android app

1. Go to <https://console.firebase.google.com> → **Create a project**. Name it `PETTO`.
   Google Analytics isn't needed, so you can turn it off. Create the project.
2. On the project overview, click the **Android** icon (**Add app**).
   - **Android package name:** `com.houcinebousfiha.petto`. It must match `android.package` in
     `app.json` exactly.
   - **App nickname:** optional (for example `PETTO Android`).
   - **Debug signing certificate SHA-1:** leave empty. FCM doesn't need it.
   - Click **Register app**.
3. **Download `google-services.json`** and put it at the **project root**, next to `app.json`.
   `app.json` already points at it (`"googleServicesFile": "./google-services.json"`). Skip the
   console's "Add Firebase SDK" steps; `expo-notifications` and prebuild handle that.
   - This file holds public identifiers only. Expo's docs say it's safe to commit, and EAS
     cloud builds need it in the repo.
4. Open **Project settings → Cloud Messaging**. Check that **Firebase Cloud Messaging API (V1)**
   shows *Enabled*. It is by default on new projects; if not, enable it from that card.
5. Open **Project settings → Service accounts** → **Generate new private key** → **Generate key**.
   This downloads a file like `petto-xxxxx-firebase-adminsdk-xxxxx-xxxxxxxxxx.json`.
   - **This file is a secret.** It lets anyone send pushes as your app.
   - `.gitignore` already excludes `*-firebase-adminsdk-*.json`. Keep it out of the repo, and
     delete your local copy after step 3.

### 3. Upload the FCM V1 key to EAS credentials

This connects Expo's push service to your Firebase project.

```bash
npx eas-cli@latest credentials -p android
```

1. Pick a build profile (for example `development`).
   - The key is attached to the package name, so every profile shares it.
   - If the CLI offers to create an Android keystore for that profile first, accept.
2. Choose **Google Service Account**.
3. Choose **Manage your Google Service Account Key for Push Notifications (FCM V1)**.
4. Choose **Set up a Google Service Account Key for Push Notifications (FCM V1)**.
5. Choose **Upload a new service account key**, then select the JSON from step 2.5.

Alternatively, in the dashboard: expo.dev → your project → **Credentials** → Android →
`com.houcinebousfiha.petto` → **FCM V1 service account key** → **Add a service account key**.

To check: running `npx eas-cli@latest credentials -p android` again should list a service
account key under "Push Notifications (FCM V1)".

### 4. Apply the database migrations

```bash
npm run db:migrate
```

This applies `0004` (`push_tokens`), `0005` (`care_reminder_deliveries`), `0006`
(`notifications`, the in-app history), and `0007` (`care_plans.remind_before_minutes`, the
heads-up lead) to your Neon database.

## Run it on the Android emulator

### Emulator image: must include Google Play services

FCM only works where Google Play services exist. In Android Studio → **Device Manager** →
**Create Virtual Device**:

- Pick a phone (for example Pixel 8).
- Pick a system image whose name ends in **"Google Play"**: it shows the Play Store icon,
  for example *API 35 "VanillaIceCream" Google Play*. A "Google APIs" image also works.
  **Plain AOSP images can't receive pushes.**
- On an Apple Silicon Mac, use an **arm64-v8a** image.
- Use **API 33 or newer** so you exercise the Android 13+ notification permission prompt that
  real users see.

Boot it before building. Signing into a Google account on the emulator isn't required, but do
it if token registration fails (see [Troubleshooting](#troubleshooting)).

### Development build

Expo Go can't receive remote push notifications on Android, so you need a development build.
The native config changed (notifications plugin, Firebase file), so rebuild even if you have a
dev build installed. Choose one option:

**Option A, local build** (needs Android Studio's SDK; fastest to iterate):

```bash
npx expo prebuild --clean --platform android   # regenerates android/ with Firebase + notification config
npx expo run:android                           # builds, installs on the running emulator, starts Metro
```

**Option B, EAS cloud build:**

```bash
npx eas-cli@latest build --profile development --platform android
npx eas-cli@latest build:run -p android --latest   # installs the APK on the running emulator
npx expo start
```

For Option B, commit `google-services.json` first; the cloud build only sees what's in the repo.

You only need to rebuild when native config changes. JS and server changes reload as usual.

### Start the services

In separate terminals:

```bash
npx expo start                                               # Metro + API routes (skip if run:android started it)
npx inngest-cli@latest dev -u http://localhost:8081/api/inngest   # Inngest Dev Server
```

Open the Inngest dashboard at <http://localhost:8288>. Under **Apps**, `petto` should be synced
and list `plan-care-reminders` and `deliver-care-reminder`. `.env` keeps `INNGEST_DEV` set, so
events from the API routes go to this local server.

## Test a real reminder end to end

1. **Grant permission.**
   - Open PETTO on the emulator and sign in.
   - Create a pet. On the **"You're all set"** screen you'll see **"Get reminders for <pet>?"**.
     Tap **Turn on**, then **Allow** on the Android dialog.
   - If you dismissed it earlier, enable notifications in Settings → Apps → PETTO →
     Notifications, then reopen the app.
2. **Check that the device registered.**
   - Metro logs `[push] Expo push token: ExponentPushToken[…]`.
   - The Inngest dashboard shows a `care/reminders.sync` event and a `plan-care-reminders` run.
   - `npm run db:studio` shows a row in `push_tokens`.
3. **Optional: test the FCM pipeline on its own.** This separates credentials problems from
   scheduling problems.
   - Paste the token into <https://expo.dev/notifications>.
   - Set the Android channel ID to `care-reminders` and send.
   - If nothing arrives, fix credentials first (see [Troubleshooting](#troubleshooting)).
4. **Create an activity a few minutes out.** On Home, tap **Add care activity**:
   - **Type:** Feeding
   - **Title:** "Test dinner"
   - **Time:** current time + 3 minutes, in 24-hour `HH:MM` (for example `14:37`)
   - **Repeat:** Once
   - Tap **Save**.
5. **Watch it get scheduled.** In the Inngest dashboard:
   - `care/plan.created` → a `plan-care-reminders` run whose output says `scheduled: 1`.
   - A `care/reminder.scheduled` event → a `deliver-care-reminder` run sleeping on
     `wait-for-reminder-time`.
6. **Background the app** with the Home button, or leave it open; reminders also show as a
   banner in the foreground.
7. **At the chosen time** a heads-up notification appears with the PETTO glyph: **"Time to feed
   <pet>"** / **"Test dinner · 2:37 PM"**.

### Confirm it was delivered correctly

- **Inngest:** in the `deliver-care-reminder` run:
  - `send-reminder` returns `{ status: "sent", devices: 1, accepted: 1 }`.
  - About a minute later, `check-receipts` returns `{ pending: 0, errors: [] }`.
  - The receipt is FCM's confirmation that it took the message. A ticket alone only means Expo
    accepted it.
- **Database:** the `care_reminder_deliveries` row has `status = sent`, the title and body
  sent, and `tickets[0].receiptStatus = "ok"`.
- **Device:** long-press the notification. It belongs to the **Care reminders** channel.

### Confirm a tap opens the right activity

- **From the background:** tap the notification. PETTO opens on Home:
  - It switches to the reminder's pet if another one was selected.
  - It selects that day.
  - It opens the activity's sheet showing "Test dinner" and its time, with Complete and Skip.
- **From a killed app:**
  1. Create another activity 2 minutes out.
  2. Swipe PETTO away from Recents.
  3. Wait for the notification, then tap it. You get the same result once the app has loaded.
  - In debug builds the splash screen can misbehave on a notification launch (a known
    expo-notifications issue). Release builds don't have it.
- **Different pet:** select pet A, add an activity for pet B, and tap its reminder. Home
  switches to pet B.

### Other behavior worth checking

- **Complete before it's due:** complete the activity before its time. No notification
  arrives, and the run returns `{ status: "skipped", reason: "already_done" }`.
- **Edited from another context:** the app has no edit-activity screen yet; the
  `PUT /api/care/plans/:id` route supports it. To simulate an edit made elsewhere:
  1. Change the plan's `times_of_day` in Drizzle Studio.
  2. In the Inngest dashboard, send a `care/reminders.sync` event with
     `{"data": {"petId": "<pet id>"}}`, or wait for the next :00/:30 cron run.
  3. The old run wakes and skips (`not_scheduled`), and a new one fires at the new time.
- **Permission revoked:**
  1. Turn PETTO's notifications off in Settings and reopen the app.
  2. Its `push_tokens` row is removed, and no new reminders are scheduled for that user.
- **Sign out:** the device is unregistered before the session ends.

## Heads-up ("Remind me before")

The new-activity form has a **Remind me before** row. When it's on, the owner gets a heads-up
ahead of the activity, then the reminder at its time as usual.

- **The choices depend on the activity type.** Each type offers leads that make sense for it, and
  marks one as suggested (✨):

  | Type | Choices | Suggested | Starts on? |
  |---|---|---|---|
  | Feeding | 5, 10, 15, 30 min | 10 min | Off |
  | Medication | 5, 10, 15, 30 min, 1 hour | 15 min | Off |
  | Exercise | 10, 15, 30 min, 1 hour | 15 min | Off |
  | Grooming | 15, 30 min, 1, 2 hours, 1 day | 30 min | On, unless it repeats daily |
  | Appointment | 30 min, 1, 2 hours, 1 day | 1 hour | On |
  | Custom | 5, 15, 30 min, 1 hour, 1 day | 15 min | Off |

  - Routine daily care starts with the heads-up off, so it doesn't double the day's notifications.
  - "1 day" isn't offered for an activity that repeats every day: it would land at the same time
    as the day before's activity.
  - The form previews the result live, for example "Heads-up at 5:45 PM, then your reminder at
    6:00 PM", along with what the heads-up gives time for.
  - Activities created on the server (AI routine, accepted suggestions, defaults) get the same
    starting value. Appointments that existed before `0007` got a 1-hour heads-up, which matches
    the hour-early reminder they used to have.
- **It reads as a heads-up, not the activity being due.** The push title leads with 🔔 instead of
  the type's emoji and says when, for example **"🔔 Max's walk is in 15 min"** / "Evening walk at
  6:00 PM · Grab the leash", or **"🔔 Max's appointment is tomorrow"**. The reminder at the
  activity's time keeps its type emoji: "🐾 Time to walk Max". Custom activities now use 📌, so
  🔔 only ever means a heads-up.
- **The wording uses the time actually left** when it's sent, so a heads-up that goes out a
  little late still says the right thing.
- **On the device**, the reminder at the activity's time replaces its heads-up instead of stacking.
  An undelivered heads-up expires once the activity is due.
- **In the history** a heads-up shows a bell, with a small badge of the activity's icon. On Home,
  an activity with a heads-up shows "🔔 15 min before" under its time.
- **When it's skipped:**
  - The activity was completed or skipped first.
  - The activity is snoozed. The owner just picked when to be reminded.
  - The heads-up's time had already passed when the activity was added or edited.
- **Changing or turning off the lead** (`PUT /api/care/plans/:id` with `remindBeforeMinutes`) works
  like any edit. The heads-up's key includes the lead, so the planner schedules the new one, and
  the old run drops itself (`lead_changed` or `heads_up_off`).

To check it:

1. Add an activity 20 minutes out with **Remind me before: 15 min**.
2. In Inngest, the planner run schedules two `care/reminder.scheduled` events. The heads-up's
   key ends in `-15m`.
3. Five minutes later, "🔔 … is in 15 min" arrives. At the activity's time, the regular reminder
   replaces it.

## Snooze

A reminder at an activity's time has two buttons: **Snooze 15 min** and **Snooze 1 hour**
(in the app's language). Home's activity sheet has **Snooze** too, with 15 min, 30 min,
1 hour and 3 hours, for an activity that's overdue or due within the hour. A heads-up has no
buttons.

- **What a snooze is.** The occurrence moves to the minute of the tap plus the snooze, on its
  plan's clock: status `snoozed`, the time in `rescheduledDate` / `rescheduledTime` (see
  `src/server/care/snooze.ts`). Home, the reminders and the missed rules follow it like any
  moved activity. History shows it at the time it was first due; the snooze isn't an entry.
- **A button tap rings again by itself.** The phone schedules the snoozed reminder on its own
  clock at once (no network needed), under the same id its reminders use, and dismisses the
  one tapped. The snooze then goes to the offline queue like Done and Skip, which sends
  `{ action: "snoozed", snoozeMinutes, recordedAt }`; the server counts from `recordedAt`, so
  a snooze that syncs late lands on the same minute.
- **However the tap arrives** (`src/notifications/reminder-actions.ts`, loaded first by the root
  layout): the response listener while the app runs (in the background too); the last
  response when the tap launched the app; on Android with the app in the background or closed,
  a background task (`expo-task-manager`, so the dev client needs a rebuild). A snooze tapped
  while nobody's signed in to the queue waits in `petto:snooze-inbox` until the next start.
- **The server** refuses a snooze for an activity that's done, skipped, deleted or in History
  (409 `occurrence_closed`), and one that wouldn't move it later (422 `snooze_too_early`). The
  push of a due reminder carries `categoryId: "careReminder"`, the category the app registers.

To check it: let a reminder arrive, tap **Snooze 15 min** without opening the app, and the
same reminder comes back 15 minutes later; Home shows the activity at its new time with a
"Snoozed" chip. Repeat with the app closed, in airplane mode, and on Android after the rebuild.

## Notification history

Every reminder that goes out is also kept in the app, so the user can always find it again:
the bell on Home (or **Notifications** in the menu) opens the history.

- **Written just before the push is sent**, so the push can carry the entry's id
  (`notificationId` in the payload). If Expo rejects the push, the entry is removed again; a
  push that never went out isn't part of the history.
- **Unread** entries light a red dot on Home's bell and a count in the menu. Tapping a reminder,
  either the push or the entry in the history, marks it read.
- **Read all** and **Clear all** act on the whole history, but only up to the newest entry on the
  screen, so a reminder that arrives meanwhile isn't read or cleared unseen. Swiping an entry
  left offers **Read**/**Unread** and **Clear** for that one.
- The screen shows the 100 most recent entries. Clearing deletes the rows.

To check it: after the end-to-end test above, the bell shows a red dot, and the history lists
the reminder under **Today**. Tapping it opens the activity on Home and the dot goes away.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `[push] No EAS projectId in the app config` | Project not linked to EAS | `npx eas-cli@latest init`, then restart Metro |
| `Default FirebaseApp is not initialized` | Build made without `google-services.json` | Put the file at the root, `npx expo prebuild --clean -p android`, rebuild |
| Token errors such as `SERVICE_NOT_AVAILABLE`, `FIS_AUTH_ERROR`, `TOO_MANY_REGISTRATIONS` | Emulator without Play services, stale Play services, or no network | Use a "Google Play" image; update Play services from the Play Store; sign into a Google account; cold boot |
| `send-reminder` sent, but `check-receipts` reports `InvalidCredentials` | No FCM V1 key in EAS for this package | Redo [step 3](#3-upload-the-fcm-v1-key-to-eas-credentials) |
| Receipt says `MismatchSenderId` | `google-services.json` and the uploaded key come from different Firebase projects | Download both from the same project |
| No `deliver-care-reminder` run appears | No device registered for the user, the time was already past when saved, or the Inngest Dev Server wasn't running | Check `push_tokens`; pick a time a few minutes ahead; start the dev server |
| Pending reminders vanished after restarting the Inngest Dev Server | The dev server keeps sleeping runs in memory | Wait for the next :00/:30 cron run, or send `care/reminders.sync` |
| Receipt is `ok` but nothing shows | Notifications off for PETTO, the channel muted, or Do Not Disturb on | Check the emulator's Settings → Apps → PETTO → Notifications |
| Notification shows a white square icon | Old build from before the notifications plugin was added | Rebuild (prebuild + run) |
| The shade shows Expo's "A" icon next to the notification | A build from before the PETTO app icon was set. Android 16 and later, and iOS, show the app's *launcher* icon on notifications; the status bar shows the small PETTO glyph | Rebuild (`npx expo prebuild --clean -p android`, then `npx expo run:android`); if the launcher still shows the old icon, uninstall and reinstall |
| Receipt is `ok` but the notification never appeared, and logcat shows `GCM … result=CANCELLED` | The app was force-stopped (Settings → Force stop, or `adb shell am force-stop`). Android drops pushes for a force-stopped app until it's opened again | Open PETTO once, then test again |

## iOS: configured, not verified

**Nothing on iOS has been tested.** Treat iOS push as unverified until you've run the test
above on an iPhone.

Already in place:

- The `expo-notifications` plugin adds the `aps-environment` entitlement at prebuild.
- Permission, token registration, foreground display, and tap handling are the same code as
  Android, with the iOS permission options set.
- The server sends to iOS tokens the same way. Expo routes them to APNs. Firebase and
  `GoogleService-Info.plist` are **not** needed for iOS.

Still to do once you have a paid Apple Developer Program membership:

1. The bundle ID is `com.houcinebousfiha.petto`. EAS registers it with Apple during step 2.
2. Create the APNs key:
   - Run `npx eas-cli@latest credentials -p ios`, or start a first
     `npx eas-cli@latest build -p ios --profile development`.
   - Answer **yes** to "Set up Push Notifications for your project" and to generating a new
     Apple Push Notifications service key.
3. Register your iPhone with `npx eas-cli@latest device:create`, then build the development
   profile.
4. Run the same end-to-end test.
   - iOS shows the permission prompt only once, which is why the app asks with a soft prompt
     first.
   - Reminders can't break through Focus modes unless the Time Sensitive entitlement is added
     later.

## Reference

| What | Where |
|---|---|
| Heads-up choices, suggested lead and default per activity type | `src/server/care/remind-before.ts` |
| The "Remind me before" picker | `src/components/RemindBeforePicker.tsx` |
| Planning horizon, catch-up window, lateness limit | same file |
| Notification wording (reminder and heads-up), emoji per activity type, iOS relevance per type | `src/server/notifications/reminder-copy.ts` |
| App icon (also shown on notifications) and splash logo | `assets/images/app-icon.png`, `adaptive-icon-foreground.png`, `adaptive-icon-monochrome.png`, `splash-logo.png`, generated from `design/app-logo.png` |
| Android channel ID, tap payload | `src/server/notifications/care-reminder-payload.ts` |
| Expo Push API client, error hints | `src/server/notifications/expo-push.ts` |
| Inngest functions | `src/server/inngest/reminder-functions.ts` |
| Device registration endpoint | `src/server/routes/api/push-tokens+api.ts` |
| App-side registration, prompt, tap handling | `src/hooks/use-push-notifications.ts`, `src/utils/push-notifications.ts` |
| Notification history: screen, app-side store, API | `src/app/notifications.tsx`, `src/hooks/use-notifications.ts`, `src/server/routes/api/notifications+api.ts`, `src/server/routes/api/notifications/[id]+api.ts` |

Events:

- `care/plan.created`, `care/plan.updated`, and `care/occurrence.acted`: sent by the API routes.
- `care/reminders.sync`: re-plans for a `planId`, `petId`, or `userId`, or for everyone if the
  data is empty.
- `care/reminder.scheduled`: internal, one per reminder.
- `care/plan.deleted`: cancels that plan's sleeping runs.

### Production notes

- **Inngest Cloud:**
  - Set `INNGEST_SIGNING_KEY` and `INNGEST_EVENT_KEY` and drop `INNGEST_DEV`.
  - Usage: the planner cron is about 1,440 runs (roughly 4,000 executions) a month, and each
    reminder costs about 5 executions (run, sleep, send, receipt checks). Compare that with the
    free plan's 50,000 executions.
- **Enhanced push security:** set `EXPO_ACCESS_TOKEN` on the server only if you turn it on for
  the Expo account.
- **Server-side times:** the reminder pipeline never uses the server's clock zone. Activities
  created on the server (default and AI-generated plans) use the owner's zone. The app reports
  it with each new pet and each device registration.
