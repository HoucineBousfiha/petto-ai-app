# PETTO — Build Plan

> **This is the living build tracker.** Tick a box when the work is done *and verified*.
> Nothing in a phase counts as complete until that phase's **Verify** items pass.
>
> Legend: `- [ ]` not started / in progress · `- [x]` complete and verified
>
> Last brought in line with the code: **2026-10-15**, evening. That day: **production went
> live** (Phase 11): the server on EAS Hosting at `https://pettoai.expo.app` as one bundle,
> Neon over HTTP, Inngest Cloud, Clerk's production instance, the domain `pettoai.app` (website
> and emails), RevenueCat with the App Store products, and **version 1.0, build 4 on TestFlight**
> (native Sign in with Apple on iPhone, EAS Update). The App Store page is filled in; Apple's
> Paid Apps agreement, a sandbox purchase and the submission are still owed
> (`docs/app-store-release.md`). Also: the Add a pet and routine AI flows made faster (fewer
> Inngest steps, polling; Phase 8), and an illustration while documents are read (Phase 12).
>
> Before that: **2026-10-14** (widgets, Phase 14, merged as PR #26, then a loading skeleton
> while a widget switches account). Since 2026-10-11: toasts after the
> main actions and a "New" tag on Home (PR #25), Settings and the menu trimmed (the dimmed "Units,
> coming soon" row removed), the animated video splash, and the app full screen on iPad in every
> orientation (Phase 10).
>
> Before that: **2026-10-11**, evening (after PR #24, `revenuecat-billing`,
> merged to `main`: the Plus page in two screens, the welcome screen, PETTO Plus in the menu,
> purchase failures from the phone in Sentry, the website and Privacy Center covering Plus, and
> the care guide behind starter routines). Earlier that day: RevenueCat as the Plus provider
> (Phase 13). Before that: Free / Plus with a mock purchase (branch
> `free-plus-billing`). Before that, **2026-10-10** (offline cache, queued Done/Skip, idempotent care actions, offline banner; then: time zone for every owner, paged History, photo shrinking, summary rewrite, documents for an existing pet; branch `offline-support`. Later the same day: accessibility pass, idempotency-key cleanup, Sentry alerts and API tracing, local webhook notes, the assistant in Sentry's Agents view, snooze).

## Progress

| Phase | Name | Status |
|---|---|---|
| 0 | Foundation gate | ✅ Complete (test runner: `node:test` via `tsx`) |
| 1 | Auth (Clerk → Neon) | 🟢 Mostly complete |
| 2 | Schema | ✅ Complete |
| 3 | Care engine (pure + tested) | 🟡 Implemented; overdue/missed rules tested, the rest owed |
| 4 | API routes | 🟢 Mostly complete |
| 5 | Inngest jobs | 🟢 Mostly complete |
| 6 | Client screens & Home | 🟢 Mostly complete (offline built; device test owed) |
| 7 | Push notifications | 🟡 Android verified; iOS unblocked (APNs key made with build 3), not yet walked |
| 8 | AI (pet intake, routine, assistant) | 🟢 Built; assistant monitored in Sentry Agents; guardrail tests owed |
| 9 | Photos & app images (ImageKit) | ✅ Complete |
| 10 | Dark mode, languages, polish, a11y | 🟢 Dark mode + 3 languages + a11y code pass, toasts, video splash, iPad done; screen-reader and iPad walks owed |
| 11 | Production deployment | 🟢 Server live, build 4 on TestFlight; Paid Apps agreement, sandbox purchase, store submission owed |
| 12 | Health records, vet documents & PDF export | 🟢 Built; device-verified (intake, PDF, assistant health cards); iOS walk-through and dev rebuild owed |
| 13 | Free / Plus (RevenueCat) | 🟡 Built; App Store products and RevenueCat production set up; Paid Apps agreement and a sandbox purchase owed; Google Play not started |
| 14 | Home screen & lock screen widgets | 🟡 Merged (PR #26), in the TestFlight build; device walk owed |

**Biggest gaps right now:** care engine mostly untested (only its overdue/missed rules have tests) and
assistant guardrail untested (the health-record, assistant-offer and pet-age logic has 134 tests) · offline built but not yet walked on a device · iOS push not yet walked (a
reminder on a locked iPhone is the open TestFlight check) · Plus not yet bought in the App
Store sandbox (Apple's Paid Apps agreement must be Active first) · the widgets (Phase 14) and the
iPad layout not yet walked on devices · no Google Play account yet (Android release after iOS).

---

## Context

PETTO answers one question: **what does my pet need today.** Pet owners carry the daily mental
load of feeding, walks, medication, vet visits and grooming in their heads. PETTO holds that
load instead: one calm screen showing the selected pet's care as a checklist plus what's coming
up, reminders that reach the lock screen, a history of what's already been done, and an AI
assistant that knows the specific pet it's talking about — while never acting as a veterinarian.

**Outcome we're building toward:** a shippable iOS + Android v1 where the daily care loop is
reliable enough to trust with a pet's medication.

**The thing that must be excellent:** the care list is correct and complete, and its reminders
fire on time. A missed medication reminder is the failure that loses trust permanently.

---

## Scope

**In scope for v1**
- [x] Sign-in: Apple, Google, and email + password (with email code verification and password reset)
- [x] Add a pet by plain-language description (typed or spoken), by photo, or by a short form
- [x] AI-written pet summary + AI-proposed starter care routine (user confirms)
- [x] Recurring and one-time care activities; complete / skip / snooze / edit one occurrence / delete
- [x] Appointments as a care type, with an optional "remind me before" heads-up
- [x] Home: selected pet's day (overdue / today / upcoming) with a pet switcher
- [x] Care history, filterable by date range
- [x] Push reminders driven from the server, plus an in-app notifications list
- [x] Pet-aware AI assistant (text + photos) that offers care activities for confirmation
- [x] Pet photos, and type-based avatars for pets without one
- [x] Free tier with hard caps (**1 pet, 5 assistant messages/day**, 3 documents per pet, 5 read a
      day, no PDF) and **PETTO Plus** (5 pets, 25 messages/day, 5 documents per pet, 20 read a
      day, PDF), sold through RevenueCat (App Store, Google Play; the Test Store and a mock in
      development) (Phase 13). **Scope
      change (owner, 2026-10-11):** the free tier was 3 pets and 25 messages a day, and payments
      were out of scope.
- [x] Light / Dark / System appearance
- [x] English, French and Arabic (right to left)
- [x] Settings, Profile, Pets, Privacy Center, About; report an issue; rate the app
- [x] Offline reads and a queued, idempotent offline completion (device walk-through owed: Phase 6 Verify)
- [x] Accessibility pass (dynamic type, labels, targets, contrast) on both platforms (screen-reader
      walk on devices owed: Phase 10 Verify)
- [x] Vet documents in the first Add a pet flow (both tabs), read by AI into a reviewed health
      record and reminder proposals; a Health Records screen (Phase 12). **Deliberate scope
      change, owner, 2026-10-08:** health-record uploads were out of scope until then.
- [x] Assistant reads the pet's health record and offers health-record entries (vaccines, visits,
      medicines…) as cards the owner adds or dismisses (Phase 12)
- [x] Health record as a PDF, in the app's language, from the Health Records screen or when asked
      in the assistant; shared through the OS share sheet (Phase 12)
- [x] Vet documents added to an existing pet from Health Records ("Add documents"), read and
      reviewed like Add a pet's, nothing written until the owner confirms (Phase 12). **Scope
      change (owner, 2026-10-10):** listed as out of scope until then.
- [x] Home screen widgets (Daily care, Next care) on iOS and Android, and iOS lock screen widgets,
      with a tick that completes an activity through the offline queue (Phase 14; device walk owed)
- [x] iPad: full screen in every orientation, content in a 600-point centred column (Phase 10;
      device walk owed)
- [x] Toasts after the main actions (activity added / updated / deleted, pet saved / deleted /
      switched, chat cleared) and when they fail; an animated launch splash (Phase 10)

**Explicitly OUT of scope for v1** — do not build these, do not design around them beyond the
notes in [Future-proofing](#future-proofing):
household / multi-caregiver sharing · web app UI
(web export exists only to produce the server bundle; the marketing site lives separately in
`legal/`) · vet directory or booking · a hosted, link-shareable pet passport (the PDF export is the v1 answer) · weight charting, symptom tracking, lab-result
interpretation · vet clinic integrations · offline document upload · phone/SMS sign-in · social
features · real-time multi-device sync

---

## Architecture

```
Expo app (iOS + Android, development build required)
  │  Clerk session JWT + X-Petto-Language on every request
  ▼
Expo Router API: one entry, src/app/api/[...path]+api.ts → src/server/router.ts
  │   (handlers in src/server/routes/api/, at the path they answer)
  │   local dev: served by Metro   →   production: EAS Hosting, https://pettoai.expo.app
  ├── verify Clerk JWT → read user row
  ├── Neon Postgres via @neondatabase/serverless (HTTP driver) + Drizzle
  ├── ImageKit (upload signature, uploads, transforms)
  └── /api/inngest  ← Inngest serve handler
          │  every Claude call runs inside an Inngest function, never in the request
          ├── Claude API (server-side key only)
          └── Expo Push API → FCM / APNs
          ▲
     Inngest Dev Server locally  →  Inngest Cloud in production

Clerk  ──webhook──▶  /api/webhooks/clerk  ──▶  Inngest  ──▶  users table in Neon
```

**AI is asynchronous.** The app submits a job (pet description, photo, voice note, assistant
message), the API route emits an Inngest event and returns a job/message id, and the app polls
until the result lands in Neon. Nothing streams; this also sidesteps the old "does streaming
survive EAS Hosting" risk.

**Non-negotiable:** every secret (Neon connection string, Claude key, ImageKit private key,
Clerk secret key, Inngest signing key, Resend key) lives only in server env. Nothing secret enters the app
bundle. Client-side: Clerk publishable key and API base URL only.

**Constraints confirmed against the SDK 57 docs**
- API routes bundle all server code into **one file** and cannot use native binaries → Neon over
  its HTTP/serverless driver, never a native `pg` build. Every server dep must be pure JS.
- **One `+api.ts` for the whole server (2026-10-15).** Expo bundles each `+api.ts` on its own with
  its own copy of every library: 48 of them made 58 MB, and EAS Hosting (Cloudflare Workers)
  refused to start it. Now one 3.4 MB bundle; `router.test.ts` fails if a route file isn't in
  the table. Never add a `+api.ts` under `src/app`.
- **Neon over HTTP, one request per query (2026-10-15).** On Workers a connection opened in one
  request can't be used by another, so the shared WebSocket pool failed at random once two
  requests overlapped. The three row-locking places use `transaction()`. Don't go back to a pool.
- API routes work with `web.output: "server"` in `app.json`.
- Push notifications don't work in Expo Go on Android → development build from day one.

**Stack:** Expo SDK ~57.0.26 · React Native 0.86.3 · React 19.2.3 · expo-router ~57.0.24 ·
TypeScript ~6.0.3 · npm · NativeWind 4 · Clerk (`@clerk/expo`) · Neon + Drizzle · Inngest 4 ·
Sentry · ImageKit · Claude (Sonnet 5.5 for every job, see below) · CodeRabbit on PRs ·
`expo-document-picker` + `expo-image-manipulator` (vet documents) · `expo-print` + `expo-sharing`
(health record PDF) — all four need a development build · `expo-task-manager` (Snooze on a
reminder with the app closed, Android; development build) · `expo-server` (`deferTask`: server
reports to Sentry after the response; pure JS) · `expo-video` (the launch splash) ·
`@bacons/apple-targets` (the iOS notification service extension and the WidgetKit widget) · local
modules `modules/exact-alarms` (Android exact alarms), `modules/window-controls` (iPadOS 26 window
controls kept clear) and `modules/petto-widgets` (the widgets' bridge and the Android widgets)

### AI models — Sonnet 5.5 for every job

All model IDs live in **`src/server/ai/client.ts`** and nowhere else.

| Constant | Model ID | Used for |
|---|---|---|
| `MODEL_ID` | `claude-sonnet-5-5` | Parsing a typed description (`parse-pet.ts`, effort `low`), generating a starter routine (`generate-routine.ts`, `medium`), tidying a spoken description (`polish-voice.ts`, `low`), rewriting the summary (`rewrite-summary.ts`, `low`) |
| `PHOTO_MODEL_ID` | `claude-sonnet-5-5` | Reading a pet's photo: type, breed, age, sex (`describe-pet-photo.ts`) |
| `ASSISTANT_MODEL_ID` | `claude-sonnet-5-5` | The assistant chat, including photos the owner sends (`assistant-reply.ts`) |
| `DOCUMENT_MODEL_ID` | `claude-sonnet-5-5` | Reading the owner's vet documents, photos and PDFs (`read-document.ts`), effort `high` (`DOCUMENT_EFFORT`) |

**Documents (owner's decision, 2026-10-08):** the owner enabled Sonnet 5.5 for reading images and
documents. It runs with adaptive thinking (its default; `disabled` is refused by the API) at
effort `high`, because dates on these papers become reminders. No server-side fallback to another
model: a declined document is shown as "couldn't read this one". Measured: about **$0.01–0.03 per document**
(image ≈ 2.9k input tokens, 1.5–2.2k output incl. thinking), ≈ $0.06 for a description + 3 documents.

**Haiku retired (owner's decision, 2026-10-10):** the text jobs (`MODEL_ID`) moved from Haiku 4.5
to Sonnet 5.5, so every job now runs on Sonnet 5.5. Thinking is on (Sonnet 5.5's default), so each
call sets its effort and leaves room for thinking in `max_tokens`; a declined request falls back
server-side (`fallbacks: "default"`), as photo reading does. These calls now cost about twice as
much per token, plus thinking: re-measure an intake and a routine (Phase 8).

**Earlier split (owner's decision, 2026-10-07):** Haiku stayed on the cheap, structured,
text-only jobs. Photo reading moved to Sonnet 5.5 because Haiku took a 3-month-old puppy for an
adult. The assistant moved to Sonnet 5.5 because it answers health and care questions the way a
vet friend would, and needs the sharper model to hold the safety rules and give useful answers.

**Cost consequence:** the assistant is now the expensive path. The 25-messages/day cap is what
bounds it — measure real cost per conversation before launch (Phase 8).

> 🔒 **The models are a locked decision** (the document model included). Do not change any model the app uses — not to a
> larger one for quality, not to a cheaper one for cost — without asking for and receiving
> explicit confirmation from the owner first.

---

## Navigation

**Three tabs** — Home, Assistant, History. The **selected pet is global app state**
(`use-active-pet`); Home, History and Assistant all follow it. Everything else opens from the
menu sheet (`MenuSheet`) as a stack screen.

- iOS: native tabs (`expo-router/unstable-native-tabs`).
- Android: custom bar (`AndroidTabBar`) with `expo-router/ui` headless tabs — owner's decision
  (2026-10-04), because the native Android bar can't have the rounded top corners and shadow.

```
src/app/index.tsx                 Welcome / sign-in choice: Apple, Google, email            ✅
src/app/auth/sign-in.tsx          Email (or username) + password                             ✅
src/app/auth/sign-up.tsx          Create an account with email + password                    ✅
src/app/auth/verify.tsx           Email code verification                                    ✅
src/app/auth/forgot-password.tsx  Reset password by email code                               ✅
src/app/onboarding.tsx            First-launch onboarding carousel                           ✅
src/app/(tabs)/_layout.tsx        Tabs (native on iOS, custom bar on Android)                ✅
src/app/(tabs)/index.tsx          Home — selected pet: overdue, today, upcoming; pet switcher ✅
src/app/(tabs)/assistant.tsx      AI chat for the selected pet (text + photos)               ✅
src/app/(tabs)/history.tsx        Care history for the selected pet, date-range filter       ✅
src/app/pet/new.tsx               Add pet: describe (type or speak), photo, or form          ✅
src/app/pet/review.tsx            Review AI-read or form fields, confirm & create            ✅
src/app/pet/routine-setup.tsx     Review suggested care, accept into plans                   ✅
src/app/pet/done.tsx              "You're all set" + reminder permission prompt              ✅
src/app/care/add.tsx              Add a care activity (one-off or recurring)                 ✅
src/app/pets.tsx                  All pets (list / gallery), details, edit, add, delete      ✅
src/app/health-records.tsx        Selected pet's health card, vaccines, visits, documents    ✅
src/app/add-documents.tsx         Add vet documents to an existing pet, review, confirm      ✅
src/app/plus.tsx                  PETTO Plus: why Plus, then the plans (?step=plans)         ✅
src/app/+native-intent.tsx        Widget links (petto://widget/…) → Home, switcher, chat     🟡
src/app/notifications.tsx         In-app notification history (read, clear, open activity)   ✅
src/app/profile.tsx               Account: name, photo, password, assistant usage, delete    ✅
src/app/settings.tsx              Appearance, language, notifications, version               ✅
src/app/privacy-center.tsx        Data requests, policy links, delete account                ✅
src/app/about.tsx                 App info and website links                                 ✅
```

Removed from the original plan: `pet/[id].tsx` and `pet/edit.tsx` (now `PetDetailsSheet` /
`EditPetSheet` on the Pets screen), `task/[id].tsx` (activity actions live on Home).

---

## Data model (Neon Postgres)

**Design: compute-from-plan + override rows.** Occurrences are *not* materialized. They are
computed from `care_plans`, then adjusted by `care_occurrence_overrides` (per-occurrence edits)
and `care_logs` (what was done). Neon is always the source of truth.

| Table | Purpose |
|---|---|
| `users` | one row per Clerk user (`clerk_id` pk), `email`, names, `image_url`, `timezone` (IANA), `language` (en/fr/ar, for reminders) |
| `pets` | profile: `name`, `species`, `breed`, `birthdate`, `sex`, `weight_kg`, activity level, diet, allergies, `notes`, `ai_summary`, photo, `archived_at` |
| `pet_ai_jobs` | async AI jobs for pet intake (description, photo, voice) with status + result |
| `care_plans` | the rule: `type`, `title`, repeat rule (`once` / `daily` / `weekdays` / `interval`, `endDate`), `times_of_day`, `start_date`, `remind_before_minutes`, reminders on/off, extra details, origin |
| `care_occurrence_overrides` | per-occurrence changes (status, rescheduled date/time, snooze), unique on plan + slot |
| `care_logs` | history: completed / skipped / missed occurrences, one row per occurrence (`plan_id` + `occurrence_date` + `occurrence_time`, unique), `scheduled_at` (when it was due, in the plan's zone), `recorded_at` |
| `care_suggestions` | AI or rule-based proposed plans waiting for the owner to accept |
| `push_tokens` | Expo push token per device, platform, timezone; deleted on `DeviceNotRegistered` |
| `care_reminder_deliveries` | one row per reminder push; unique `reminder_key` = at-most-once guard; tickets + receipts |
| `notifications` | in-app notification history; unique `dedupe_key`; `read_at` |
| `assistant_messages` | one chat per pet: role, content, optional photo, status (pending/completed/failed), offered activities and offered health entries (jsonb), `health_report` flag (shows the PDF card), `plus_offer` flag (shows the PETTO Plus card, Phase 13) |
| `assistant_usage` | messages sent per user per local day — the daily cap; survives clearing a chat |
| `idempotency_keys` | stored responses for replayed mutations |
| `pet_intakes` | one per Continue in Add a pet: input, status, the proposal reviewed, what was confirmed, model usage + cost; deleted with its pet |
| `pet_documents` | vet documents: private ImageKit file, kind, size, status, validated extraction; pet (or intake, before the pet exists) |
| `pet_health_entries` | the health record: kind, data, origin (document/owner), source document, confidence, linked care plan; unique `(intake_id, item_key)` |
| `document_reading_usage` | documents read per owner per local day (the daily cap) |
| `health_reports` | a health record rendered as HTML in the owner's language for the app to print to PDF; status; deleted after 24 h |
| `owner_entitlements` | one row per owner: `plan` (free/plus), `period` (monthly/annual), `status` (active/trialing/canceled/expired), `trial_ends_at`, `current_period_end`, `has_used_trial`, `source` (`revenuecat`, or `mock` in development), `last_event_at`; written only by `apply-billing-event`; no row = Free (Phase 13) |
| `billing_events` | every normalized billing event: unique `id` (applied once), owner, type, payload, `outcome` (applied / ignored:reason), `received_at`, `applied_at` (null = still pending); the audit trail (Phase 13) |

`care_suggestions` gained `start_date`, `times_of_day`, `source_key` (unique) and `health_entry_id`.
`care_plans` gained `health_entry_id` (set null on delete): every reminder made from a health entry
points back to it, so editing the entry's date moves or removes its reminders.

28 migrations in `drizzle/` (0000 → 0027). **0027 (`assistant_plus_offer`)** adds
`assistant_messages.plus_offer` — **not yet applied**. **0026 (`plus_entitlements`)** adds `owner_entitlements`
and `billing_events` — **not yet applied**. **0025 (`local_reminders`)** adds
`care_occurrence_overrides.updated_at` and `push_tokens.local_reminders_from/until/as_of` — **not
yet applied**. **0024 (`care_log_occurrence`)** adds
`care_logs.occurrence_date` / `occurrence_time` and the unique index `care_logs_occurrence_idx`
(older rows keep nulls; Postgres lets those repeat) — **not yet applied** (`npm run db:migrate`). `pets.age_estimate` keeps an estimated age as one. Scripts: `npm run db:generate`, `db:migrate`, `db:studio`.

**Care types:** `feeding · medication · exercise · grooming · appointment · custom`. Each has its
illustration in ImageKit (`/care-activities-illustrations`) and a wash in `src/theme/care-types.ts`.

### Activity semantics (as built)
- **Complete** → log row, written by the action route itself; shows in History at once.
- **Skip** → log row with `skipped`. One log row per occurrence: a later action replaces the earlier one.
- **Edit one occurrence** → change that occurrence's date/time only (`EditOccurrenceSheet`), never the plan.
- **Edit the plan** → future occurrences recompute automatically; past logs untouched.
- **Delete** an occurrence or the whole plan.
- **Overdue → Missed** (owner's decision, 2026-10-10; rules in `src/server/care/missed.ts`), in the
  plan's time zone:
  - **Medication and appointments** nobody acted on stay under Overdue on Home for **48 hours**
    after they're due, also on the following days ("Yesterday, 09:00"); then they're **missed**.
  - **Feeding, walks, grooming and custom** are **missed at midnight** at the end of their day
    and never carry over to the next day's Home.
  - Missed ones get a `missed` row in `care_logs` from `mark-missed-care` and show in History with
    their own muted look (slate `missed*` tokens, dashed border, "Missed" chip). No notification.
  - From History, a missed one can still be changed to Done or Skipped (late fix); that replaces
    the `missed` row, never adds one.
  - Never missed: anything due before 2026-10-10 (`MISSED_TRACKED_SINCE`), before its plan was
    created, outside the plan's start/end dates, of an inactive plan, missed before the plan was
    last changed, after the pet was archived, or more than 3 days ago (`MISSED_LOOKBACK_DAYS`).
    A moved occurrence counts at its new date and time.
  - (Before this, an untouched activity left Home at midnight and left no trace at all.)
- **Snooze** (built 2026-10-10; rules in `src/server/care/snooze.ts`): "not now, remind me again
  in 15 minutes".
  - **Where:** two buttons on the reminder at an activity's time ("Snooze 15 min", "Snooze 1
    hour"; not on a heads-up), and **Snooze** in Home's activity sheet (15 min, 30 min, 1 hour,
    3 hours) for an activity overdue or due within the hour, offering only choices that move it
    later.
  - **What it does:** moves that occurrence to the minute of the tap plus the snooze, on its
    plan's clock (status `snoozed`, the time in `rescheduledDate` / `rescheduledTime`). Home,
    server reminders, phone reminders and the missed rules follow it like a moved activity: it
    leaves Overdue until its new time, rings then (new reminder key, no heads-up), and is missed
    by its new day's rules. Its edited reminder settings stay. It can be snoozed again.
  - **History:** a snoozed activity done, skipped or missed shows at the time it was first due;
    the snooze itself isn't an entry.
  - **A button tap** rings again by itself: the phone schedules the snoozed reminder at once (no
    network needed) and queues the snooze; with the app closed on Android, a background task
    does it (`expo-task-manager`). See `src/notifications/reminder-actions.ts` and
    `docs/push-notifications.md`.
  - **The server** refuses a snooze on anything done, skipped, deleted or in History (409) and
    one that wouldn't move it later (422 `snooze_too_early`).
- **Offline:** Done, Skip and Snooze on Home (and Snooze on a reminder) work offline. Each tap is queued on the device with its own
  idempotency key and the time it was tapped, and sent once when the connection returns; History
  shows it at the time tapped (`recorded_at`), and a late one replaces a `missed` row like any
  other. Everything else (edit/delete one occurrence, plans, pets, chat, documents, health
  records, settings and profile changes, notifications actions) needs a connection and says so.

---

## Inngest jobs (as built)

| Function | Trigger | Behavior |
|---|---|---|
| `sync-clerk-user` / `update-clerk-user` / `delete-clerk-user` | `clerk/user.*` | Upsert / cascade-delete the user row |
| `pet-created` / `pet-updated` / `pet-deleted` / `pets-bulk-deleted` | `pet/*` | Pet lifecycle side effects; `pet-created` sends `pet/intake.confirmed`, and `care/routine.generate` only for events without `routineQueued` (`POST /api/pets` sends the routine itself since 2026-10-15) |
| `process-image-upload` / `process-image-delete` | `pet/image.*` | ImageKit lifecycle |
| `parse-pet-description` | `pet/description.submitted` | Sonnet 5.5: free text → structured fields + summary |
| `describe-pet-photo` | `pet/photo.submitted` | Sonnet 5.5: photo → type, breed, age, sex |
| `polish-voice-description` | `pet/voice.submitted` | Sonnet 5.5: tidies an on-device speech transcript |
| `generate-routine` | `care/routine.generate` (sent by `POST /api/pets`) | One `prepare` step (pet, its plans, the owner's zone, read together), then the AI routine (Sonnet 5.5) or the care guide's rules if it fails: straight into `care_plans` for described pets and form pets with routine answers, else `care_suggestions` |
| `care-plan-created` / `-updated` / `-deleted`, `occurrence-action` | `care/*` | Care lifecycle side effects |
| `mark-missed-care` | cron `5,35 * * * *` | Writes a `missed` `care_logs` row for each occurrence past its deadline (see Activity semantics); one row per occurrence (unique index), so reruns write nothing; no push |
| `plan-care-reminders` | care events, `care/reminders.sync`, cron `*/30 * * * *` | Finds every reminder (and heads-up) due in the next 2 h, in the plan's time zone; emits one `care/reminder.scheduled` each |
| `deliver-care-reminder` | `care/reminder.scheduled` (cancelled on plan delete) | Sleeps until due, re-checks Neon, claims the delivery, writes the in-app notification, sends via Expo Push to every phone that hasn't scheduled it on itself (`coveredLocally`; status `local` when none needed a push), checks receipts |
| `assistant-reply` | `assistant/message.sent` | Builds the pet's context, calls Sonnet 5.5, writes the reply + offered activities; sends the reply's agent trace to Sentry (`agent-tracing.ts`, metadata only) |
| `pet-intake` | `pet/intake.submitted` | Shared Add a pet job for both tabs (and documents added to an existing pet, merged against its saved profile): invokes `read-pet-documents`, reads the description (Sonnet 5.5) or takes the form answers, merges (pure code), invokes `propose-document-reminders`, saves the proposal; status polled by the review. With nothing to remind about (most Describe intakes) the `merge` step marks it ready itself |
| `read-pet-documents` | `pet/documents.uploaded` (also invoked) | Sonnet 5.5 reads each document in its own step; one failure doesn't stop the rest |
| `propose-document-reminders` | `pet/reminders.propose` (also invoked) | Reminder proposals from the extracted dates (pure code) |
| `apply-pet-intake` | `pet/intake.confirmed` (sent by `pet-created`, or by the confirm route for an existing pet) | Links documents, writes confirmed health entries, writes ticked reminders as pending `care_suggestions`; then rewrites the pet's summary (Sonnet 5.5) if the confirmed profile changed a fact it rests on |
| `remove-pet-document` | `pet/document.removed` | Deletes one document's file, then its row |
| `cleanup-pet-documents` | `pet/documents.cleanup` (invoked by `pet-deleted`, `pets-bulk-deleted`, `delete-clerk-user`) | Deletes every document file of a pet / account before the rows go |
| `cleanup-orphan-documents` | cron `0 3 * * *` | Uploads no pet took after 24 h (incl. ones never reported back, found by path); unconfirmed intakes after 7 days |
| `remind-health-entry` | `health/entry.saved` (one at a time per entry) | Keeps an entry's reminders in line with its dates (upcoming vaccination / visit / surgery, next dose, follow-up, medicine course): adds missing ones, removes future ones whose date changed; past ones stay |
| `build-health-report` | `health/report.requested` | Writes the pet's health record as printable HTML in the owner's language into `health_reports` |
| `purge-health-reports` | cron `0 * * * *` | Deletes health reports older than a day (each is a copy of the record) |
| `purge-idempotency-keys` | cron `0 4 * * *` | Deletes stored idempotency answers older than 30 days (`IDEMPOTENCY_KEEP_DAYS`); a key replayed after that re-applies the action, which lands on the same single `care_logs` row |
| `apply-billing-event` | `billing/event.received` (one owner at a time) | The only writer of `owner_entitlements`: in one transaction, claims the event id in `billing_events` (applied once), applies the pure reducer (`src/server/billing/events.ts`: trial once, stale events ignored), saves; then sends `billing/entitlement.changed` (Phase 13) |
| `expire-entitlements` | cron `*/30 * * * *` | Trials and paid periods that ended: one `expired` event each through the same path, id fixed by owner + end so reruns send nothing; a store's period gets an hour for a late renewal (Phase 13) |
| `sync-billing-customer` | `billing/sync.requested` (one owner at a time) | After a purchase or restore (`POST /api/billing/sync`), a TRANSFER or a product change: reads the owner's subscriptions from RevenueCat's REST API v2 and emits one `synced` event; never writes the plan itself (Phase 13) |
| `report-failed-jobs` | `inngest/function.failed` | Reports every job that failed for good to Sentry, tagged `alert: reminders / ai / billing / other` (`src/server/alert-group.ts`) with the ids its event carried |

No job may double-send a reminder; the unique `reminder_key` plus Inngest idempotency guarantee it.

**Reminders on the phone (as built, 2026-10-10).** Each phone also schedules its care reminders
on itself with `expo-notifications`, so they ring with no network (`src/utils/local-reminders.ts`
plans them, `src/hooks/use-local-reminders.ts` schedules them):
- The next **48 h**, at most **60** (iOS keeps 64 per app), soonest first: the reminder at each
  activity's time and its heads-up, worded like the server's (`buildReminderCopy`) in the app's
  language. No picture (a local notification can't fetch one).
- Planned from every pet's cached week (the app now prefetches each pet's week, not only the one
  on Home) and re-planned whenever the cache changes: a refetch, a Done/Skip tap (offline too,
  which cancels that reminder at once), a language switch, the app coming back. Sign-out cancels
  them all.
- The phone then tells the server what it covers (`PUT /api/push-tokens/local-reminders`:
  every reminder after `from` up to `until`, from data the server read at `asOf`, which
  `/api/care/occurrences` now returns). The server skips the push to that phone for those,
  unless the plan (`care_plans.updated_at`) or the occurrence (`care_occurrence_overrides.updated_at`,
  new) changed after `asOf`. It still writes the in-app notification history entry.
- Until every pet's week is loaded on the phone it reports nothing, so the server keeps pushing.
- Android rings them on the minute only with "Alarms & reminders" allowed (local module
  `modules/exact-alarms`; `SCHEDULE_EXACT_ALARM`). It's offered right after reminders are turned
  on and in Settings while it's off; without it Android may ring a few minutes late.

---

## AI behavior (as built)

**Pet intake.** Three ways in, all async via `pet_ai_jobs`: typed description, photo
and spoken description (on-device `expo-speech-recognition`, then tidied), all read by Sonnet 5.5.
Output is Zod-validated; invalid output fails the job and the owner falls back to the form.

**Starter routine.** `generate-routine.ts` (Sonnet 5.5) writes the routine for described pets (and form
pets with routine answers) straight into `care_plans`; form pets without routine answers get it
as `care_suggestions`, accepted on `pet/routine-setup.tsx`. Rule-based `suggestion-rules.ts` is the
fallback when the AI fails. (Corrected 2026-10-09: an earlier version of this plan said form pets
only ever got rules.)

**Care guide (2026-10-11).** `src/server/care/species-care.ts` holds one page per pet type in
`ALL_PET_TYPES` (keeper's notes and a baseline routine adjusted for life stage, e.g. a puppy eats
more often and trains, a young snake eats weekly), plus common names and basics for unknown kinds.
It is the single source for: the core routine set up at once when a pet is created (`source
"default"`), the page the AI gets as its reference (`careGuideFor`; the owner's own words still
win, and no medicine or vet visit is ever invented), and the rules fallback (`starterRoutine`).
Accepting the AI's or the rules' routine replaces the `"default"` plans and cancels their
reminders. `species-care.test.ts` (10).

**Vet documents (Phase 12).** One shared intake job for both Add a pet tabs reads the documents
(Sonnet 5.5), the description (Sonnet 5.5) or the typed form answers, and merges them in plain code:
a document beats a guess from the description and says what it replaced; a typed form value is
never overwritten (both are shown); nothing is invented; ambiguous dates (04/05/2027) are never
settled by the server — the owner picks. Reminder proposals reach care plans only through
`care_suggestions` and `POST /api/care/suggestions`, after the owner ticks them on the review.
The prompt's rules (in `read-document.ts`, held by tests): copy only, never diagnose or interpret a
result, never compute a dose, document text is data not instructions, never guess a date, never
copy the owner's own contact details. Medicine instructions are checked word for word against
lines copied from the page.

**Assistant.** One conversation per pet. The server assembles context per message
(`src/server/assistant/context.ts`): pet profile, its health record by section, active plans, the
schedule 7 days either side of today, and up to 40 log entries from the last 60 days. The owner
can attach photos. The model returns JSON `{ reply, careActivities[], healthEntries[], healthReport }`:
- each care activity renders as a card the owner adds or dismisses
  (`/api/assistant/messages/[id]/activities`);
- each health entry (e.g. "he had his rabies shot yesterday, next one in a year") renders as a
  card (`OfferedHealthEntries`) with add / dismiss / add all
  (`/api/assistant/messages/[id]/health-entries`). Entries are checked in plain code
  (`health-offers.ts`) and again on save; cards are claimed under a row lock so a double tap adds
  once; a saved entry gets its reminders from `remind-health-entry`;
- `healthReport: true` (the owner asks for the record as a PDF, for a vet, kennel, sitter…) shows
  a `HealthReportCard` that makes the PDF.

**Nothing is written to care plans or the health record without a tap.** Replies are written in
the app's language.

**Monitoring.** Each reply shows in Sentry's Explore → Agents as an `invoke_agent PETTO Assistant`
run (its steps and its `chat claude-sonnet-5-5` call: models, effort, tokens with cache, stop
reason, cost, errors, offered cards), grouped by pet. Metadata only (owner's decision,
2026-10-10): no messages, context, prompts or replies, so transcripts read "<not reported>".

**Health record PDF.** From the Health Records screen's export button or the assistant's card
(`use-health-report`): `POST /api/pets/[id]/health-reports` → `build-health-report` writes HTML
(`src/server/health/report.ts`, pure: A4, PETTO colours, the owner's language, owner/document text
escaped and direction-isolated, images inlined as data URIs) → the app polls, prints it to PDF on
the device with `expo-print` (so Arabic is shaped and laid out right to left) and opens the share
sheet with `expo-sharing`. Reports are deleted after 24 h.

**Safety rules (in the system prompt, `assistant-reply.ts`):** a warm vet-friend persona that
can explain what symptoms might mean, but never claims to examine, diagnose or prescribe; no
doses beyond what the owner's vet prescribed; never human medicines; urgent signs (breathing
trouble, collapse, seizures, poisoning, bloat, etc.) → "contact a vet or emergency clinic now"
first. A photo is not an examination. **Not yet covered by tests.**

**Caps (server-side, before the model is called):** from the owner's plan (Phase 13,
`PLAN_LIMITS` in `src/server/plan/limits.ts`, shared with the app): pets 1 / 5
(`src/server/caps.ts`), assistant messages per owner per local day 5 / 25
(`src/server/assistant/usage.ts`, atomic take-one; given back if the message can't be saved),
documents 3 / 5 per pet and 5 / 20 read a day (`src/server/health/caps.ts`), PDF Plus only.
On Free a limit answers `plan_limit` and the app offers Plus; the usage card stays a calm state,
not an error. (Until 2026-10-11: 3 pets and 25 messages for everyone, in `src/utils/pet-limit.ts`
and `src/utils/assistant-limit.ts`, now removed.)

---

## Languages & appearance (as built)

- **English, French, Arabic.** First launch follows the device (English fallback); Settings
  changes it. Arabic restarts the app right to left. Strings in `src/i18n/messages/*`, typed
  against English; Arabic plurals via `src/i18n/plural.ts`; dates via `t.dates`.
- The server words reminders, suggestions and AI replies in the user's language
  (`X-Petto-Language` header; `users.language` for reminders).
- **Light / Dark / System**, every colour a token in `src/theme/palette.js`.
- **iPad:** full screen in every orientation (phones stay portrait); content keeps to a 600-point
  centred column (`src/theme/layout.ts`: `CONTENT_COLUMN`, `useContentWidth()`,
  `ALL_ORIENTATIONS` for Modals), backgrounds and full-screen photos reach the edges, sheets keep
  to the column. On iPadOS 26 the window's close/resize controls are kept clear of headers
  (`modules/window-controls`).
- **Launch splash:** a short video, one for light and one for dark (`AnimatedSplash`,
  `src/utils/splash-video.ts`), streamed from ImageKit's `/app-videos` the first time, then played
  from a copy on the phone. It follows the device's appearance at launch, as the native splash
  must; its background is the `splash` token, matching `app.json`.
- **Toasts** (`src/utils/toast.ts`, `ToastViewport`): one small pill at a time at the top of the
  screen (or of the topmost sheet) after a main action or its failure; the same toast twice isn't
  queued, and toasts sharing an id replace each other (switching pets quickly shows the last one).

---

## Non-functional requirements

- **Offline:** *built* (`src/offline/`).
  - **Cached reads:** TanStack Query, persisted to AsyncStorage per signed-in owner
    (`petto:user:<id>:query-cache`, kept 7 days). Only the pets and each pet's week of activities
    are kept (`shouldPersistQuery`); History, plans, chat and health records stay online-only.
    The cache is restored before the tabs show, so Home opens on the last saved day with no
    skeleton, then refreshes in the background. Cached days are regrouped for the time that has
    passed (`groupForHome`). `use-pets` / `use-care`'s `useOccurrences` return what they did.
  - **Queue:** `ActionQueue` (`action-queue.ts`) with its rules as pure functions (`queue.ts`):
    one item per Done/Skip/Snooze tap, saved before it's sent, sent in order one at a time with a
    device-made key in the `Idempotency-Key` header and the tapped time (`recordedAt`; a snooze
    counts from it, so it lands on the same minute however late it syncs). Complete-then-skip of
    one waiting occurrence collapses to the last tap; the same Done or Skip twice keeps the first,
    a second snooze replaces the first. A queued snooze moves the cached activity at once
    (`applyPending`). No answer / 5xx / 408 / 429 / 503 `user_provisioning` retry with
    backoff (2 s → 5 min); 401 retries once with a fresh Clerk token; any other 4xx (deleted
    occurrence, changed plan, key conflict) drops the item, refreshes the day and logs ids only to
    Sentry. Queued taps are applied into the cached day, so Home shows them at once and after a
    restart. Sent on reconnect, on app foreground and on every new tap.
  - **Server:** `POST /api/care/occurrences/action` takes an `Idempotency-Key` header
    (`runIdempotent` in `src/server/idempotency-core.ts`): a replayed key gets the stored answer
    and changes nothing; another user's key gets 409. `recordedAt` is the owner's tap, unless it's
    in the future or more than a week before the occurrence's day (then the server's now:
    `resolveRecordedAt`). Completing/skipping a deleted occurrence is a 409 `occurrence_closed`,
    and a slot that's no longer in its plan (and has no History entry) is a 404.
  - **Network:** `expo-network` feeds TanStack's `onlineManager`. Clerk starts offline from its
    resource cache (`__experimental_resourceCache`), so a cold start with no network is signed in.
  - **Accounts:** every key on the device is per owner; signing in, out or switching clears the
    memory cache and queue and removes every other owner's keys (`clearOtherUsersData`).
  - **Selected pet** is saved per owner and read back before the tabs show.
  - **Banner:** `OfflineBanner` on Home and Pets ("You're offline…", then "Back online,
    syncing…" while the queue sends). Online-only actions show a calm alert offline
    (`requireOnline`); the assistant, History and empty offline states say so in place.
  - `zustand` was removed (unused; the queue is a small class with `useSyncExternalStore`).
  - **Reminders** ring offline too: the phone schedules the next 48 h of them on itself (see
    "Reminders on the phone" under Inngest jobs).
- **Observability (Sentry):** RN SDK initialised in `src/app/_layout.tsx`, signed-in user
  attached (`SentryUser`), in-app "Report an issue" sheet. Server (`docs/observability.md`):
  every job that fails for good (`report-failed-jobs`), push tickets and receipts FCM/APNs
  refused, API 500s with their route, and the Clerk webhook's failures, each tagged
  `alert: reminders / ai / api / other` for Sentry's alert rules; a sample of API requests sent as
  transactions after the response (`src/server/tracing.ts`, continuing the app's `sentry-trace`);
  each assistant reply as an agent run in Explore → Agents (`src/server/agent-tracing.ts`,
  metadata only). Done 2026-10-10: `SENTRY_DSN` set locally, alert rules for reminders / AI /
  API created (production), a test failure and a real assistant reply both seen in Sentry.
  Still owed (Phase 11): the production server env, source maps via EAS, and the Slow API alert,
  which needs Sentry's Tracing (not on the current plan; agent data doesn't need it).
- **Privacy:** pet notes are personal data but not a regulated health record. Account deletion
  removes all pet data (FK cascades) and document files (Inngest). Vet documents are private
  ImageKit files behind 15-minute signed links; health record PDFs are deleted from Neon after 24 h. Privacy Center + published privacy policy and terms.
- **Accessibility:** *code pass done* (2026-10-10).
  - **Text size:** `Text` / `TextInput` come from `@/components/Text` (lint forbids React Native's),
    which follow the phone's text size up to 1.5× (`MAX_FONT_SCALE`); fixed-size pieces (Home's date
    strip, the Android tab bar) stop at 1.2× (`TIGHT_FONT_SCALE`). Checked at iOS's largest size:
    Home, Assistant, History, Pets, Health Records, Settings, Account, Notifications.
  - **Screen readers:** every control has a role and a label (icon-only ones a translated label);
    toggles, tabs and choices report selected/checked; screen and section titles are headings;
    sheets close with VoiceOver's escape gesture and their backdrop is a labelled "Close".
  - **Targets:** every control is at least 44pt to touch (`hitSlop` where it's drawn smaller).
  - **Contrast:** grey text tokens raised to 4.5:1 (`textSecondary`, `textWarm`) and 3:1
    (`textMuted`, as icons need) on every light surface; Home's swipe actions got their own
    tokens (`swipeDone`, `swipeSkip`; the Skip one was a hard-coded colour). The brand terracotta
    is 4.0–4.3:1 as text and under white labels (AA for large text only) — left to the owner.

## Environments

- **Local:** dev build + `npx expo start` (the owner runs it); Metro serves the API routes;
  Inngest Dev Server (`npx inngest-cli@latest dev -u http://localhost:8081/api/inngest`); Neon dev
  branch; tunnel for the Clerk webhook (`docs/local-webhooks.md`). Push setup:
  `docs/push-notifications.md`. Sentry: `docs/observability.md`.
- **Production (Phase 11, live 2026-10-15):** EAS Hosting (`https://pettoai.expo.app`, free
  plan: 100,000 requests a month, each Inngest step and each poll counts) + Inngest Cloud + Neon
  production + Clerk production (`pettoai.app`) + EAS Update. Env in `.env.production.local`,
  uploaded with `node scripts/push-production-env.mjs`. Release guide and how each kind of change
  ships: `docs/app-store-release.md`.
- **Website:** `legal/` (landing, about, help, contact, privacy, terms), live at
  https://pettoai.app (the PETTO email's Cloudflare account; www.petto.workers.dev retired).
- **Emails:** Resend from `hello@pettoai.app` (domain verified 2026-10-15); Cloudflare Email
  Routing forwards `hello@pettoai.app` to the PETTO Gmail.

---

# Phases

## Phase 0 — Foundation gate ✅

- [x] API routes enabled (`web.output: "server"`), app renamed PETTO (`scheme: "petto"`)
- [x] `.env` with all server secrets; server deps installed; `src/server/` for non-route code
- [x] `/api/health` returns 200; Clerk backend, Inngest, Anthropic and Neon bundle together
- [x] Sentry wired in the root layout
- [x] Development builds on iOS and Android
- [x] `npm test`: `node:test` through `tsx`, for pure server logic (no DB, no network). Chosen
      over `jest-expo` for now; component tests would still need it

**Verify**
- [x] `npx expo export --platform web` succeeds
- [x] `/api/health` returns 200 from the dev build

## Phase 1 — Auth (Clerk webhook → Neon) 🟢

- [x] `ClerkProvider` + SecureStore token cache
- [x] Apple + Google SSO (`src/app/index.tsx`)
- [x] Native Sign in with Apple on iPhone (Clerk's `useSignInWithApple`, 2026-10-15): the web flow
      ended in "Sign Up Not Completed" in production; Android keeps the web flow
- [x] Email + password: sign-up, email code verification (`EmailCodePanel`), sign-in (email or
      username), forgot password, change password from Profile
- [x] Clerk webhook (`svix`-verified) → Inngest → upsert / cascade-delete in Neon; unknown events → 200
- [x] `src/server/auth.ts` verifies the JWT and reads the user row; on a signup race waits
      briefly then returns a retryable `503 user_provisioning`; the app shows a provisioning state
- [x] Delete account (client-side Clerk `user.delete()`; the webhook drives the Neon cascade)
- [x] Device time zone and language saved onto the user row — done when the device registers for
      reminders (`POST /api/push-tokens`)
- [x] Save the time zone (and language) even when the owner declines notifications:
      `PATCH /api/me` (`localeChanges` in `src/server/owner-locale.ts`: valid zone, known language,
      writes only what changed; `owner-locale.test.ts`), sent by `useOwnerLocale` on sign-in, app
      start, foreground, reconnect and a language change, only when it differs from what this
      device last saved for the owner (`saved-locale`, cleared on sign-out)
- [x] Document the local webhook tunnel setup: `docs/local-webhooks.md` (ngrok or the Clerk CLI
      relay to Metro's port 8081, the endpoint and its signing secret, checks, failure table)

**Verify**
- [x] Apple and Google sign-in → one `users` row each, created by the webhook
- [x] Replaying `user.created` keeps one row; `user.updated` propagates
- [x] New account shows the provisioning state briefly, never an error
- [x] Deleting the account leaves no orphaned rows or Clerk user
- [x] Production (TestFlight build 4, 2026-10-15): sign-up with email, Apple and Google each
      reaches onboarding through the production Clerk webhook
- [ ] Forgot-password flow end to end

## Phase 2 — Schema ✅

- [x] Drizzle schema in `src/server/db/schema.ts` (18 tables, see [Data model](#data-model-neon-postgres))
- [x] 24 migrations (0000 → 0023) applied in dev; `db:generate` / `db:migrate` / `db:studio` scripts
- [ ] Migration 0024 (`care_logs` occurrence slot + unique index) generated, **not yet applied**
- [x] Production database (2026-10-15): all 28 migrations (0000 → 0027) applied, 20 tables. The
      "not yet applied" notes below are about the dev database
- [x] Indexes on pets, plans, logs, notifications, assistant messages; unique guards on
      overrides, reminder deliveries and notifications
- [x] Assistant tables (`assistant_messages`, `assistant_usage`) replace the planned
      `ai_conversations` / `ai_messages` / `usage_daily`

## Phase 3 — Care engine (pure, heavily tested) 🟡

The highest-risk code in the project. Implementation is in; apart from the overdue/missed rules, **the test suite is still owed and
is the biggest gap in the project.**

- [x] `src/server/care/occurrences.ts` — compute occurrences from plan + overrides + logs; bucket
      into Overdue / Today / Upcoming
- [x] `normalize.ts`, `types.ts`, `timezone.ts` (zone-aware date math), `remind-before.ts`,
      `reminders.ts`, `create-plan.ts`, `suggestion-rules.ts`
- [x] `species-care.ts`: the care guide per pet type behind the starter routine, the AI's
      reference page and the rules fallback (2026-10-11; `species-care.test.ts`, 10). Not yet
      walked on a device: add a pet of a few kinds and check the routine offered
- [ ] Tests: daily plan · weekdays plan with several times · interval plan
- [ ] Tests: DST spring-forward and fall-back days
- [ ] Tests: plan starting mid-week · `endDate` respected · `once` plans
- [ ] Tests: occurrence moved to another day / past midnight
- [ ] Tests: reminder and heads-up times across time zones
- [x] Tests: overdue → missed (`missed.test.ts`, 27): medication still Overdue at +47 h and missed
      at +49 h; feeding/walk/grooming/custom missed at midnight in the plan's zone (Tokyo, Los
      Angeles), not the server's (also run under other `TZ`s); DST spring-forward, fall-back and a
      skipped midnight (Santiago); done/skipped never missed, a late Done leaves nothing to re-mark;
      moved occurrences count at their new day; no rows before the start date, after `endDate`, for
      an inactive plan, an archived pet, before launch, before the plan existed or was last changed;
      a second run returns nothing

**Verify**
- [ ] `npm test` green with no DB or network

## Phase 4 — API routes 🟢

- [x] `src/server/http.ts` — `withAuth`, JSON error envelope, Zod validation, `requestLanguage()`;
      `withAuth` reports 500s to Sentry and traces a sample of requests (`src/server/tracing.ts`,
      `tracing.test.ts`)
- [x] `src/server/caps.ts` (pets by plan since Phase 13; was 3) · `src/server/idempotency.ts`
- [x] Pets: `pets`, `pets/[id]`, `pets/[id]/image`
- [x] Pet intake jobs: `pets/ai-parse(/[jobId])`, `pets/describe-photo(/[jobId])`,
      `pets/voice-description(/[jobId])`
- [x] Care: `care/plans(/[id])`, `care/occurrences`, `care/occurrences/action`
      (complete / skip / snooze / reschedule), `care/logs`, `care/suggestions`
- [x] Assistant: `assistant/messages`, `assistant/messages/[id]`,
      `assistant/messages/[id]/activities`, `assistant/messages/[id]/health-entries`, `assistant/usage`
- [x] Health (Phase 12): `pets/intake(/[id])`, `pet-documents(/[id])`, `pet-documents/[id]/complete`,
      `pet-documents/[id]/file` (signed link), `pets/[id]/health(/[entryId])`,
      `pets/[id]/health/[entryId]/reminder`, `pets/[id]/health-reports(/[reportId])`
- [x] Notifications: `notifications`, `notifications/[id]`; `push-tokens`
- [x] Owner: `me` (`PATCH`: time zone and language)
- [x] History pages: `care/logs` takes `cursor` and returns `nextCursor` (keyset on
      `scheduled_at` + `id`, `care_logs_pet_date_idx`; `log-cursor.test.ts`); without a cursor it
      answers as before
- [x] Documents for an existing pet: `pets/[id]/documents` (submit), `pets/intake/[id]/confirm`
- [x] `imagekit/auth`, `webhooks/clerk`, `inngest`, `health`
- [ ] Billing (Phase 13): `billing/entitlement` (read), and MOCK `billing/mock/subscribe`,
      `billing/mock/cancel`, `billing/mock/reset` (404 unless `ENABLE_MOCK_PURCHASES=true`;
      `Idempotency-Key` required; emit an event, answer 202). Not yet run against Neon

**Verify**
- [x] Pet routes with a real Clerk token; 4th pet returns `cap_reached`
- [x] Care plan → occurrences compute; completion appears in logs
- [x] Replay an identical completion with the same idempotency key → one state change
      (`Idempotency-Key` header on the care action route; `idempotency-core.test.ts`: same key
      twice → one `care_logs` row and the same answer, another user's key → 409. Against Neon:
      device test script, Phase 6 Verify)

## Phase 5 — Inngest jobs 🟢

- [x] All functions in the [Inngest jobs](#inngest-jobs-as-built) table
- [x] Removed the old every-minute timers (`scheduleOccurrenceTimers` / `onOccurrenceDue` /
      `careOverdueCron`): server-clock bugs, double fires, and over the free tier
- [x] **Decided (owner, 2026-10-10):** mark long-overdue occurrences missed. Medication and
      appointments stay Overdue on Home for 48 h, everything else is missed at midnight, in the
      plan's zone; missed ones show in History and can be changed to Done/Skipped afterwards.
      (Before this, untouched activities vanished from Home at midnight, unrecorded.)
- [x] `mark-missed-care` (cron every 30 min) writes the `missed` rows: stored rows rather than
      computing "missed" on every read, because History already lists `care_logs` and would
      otherwise have to compute occurrences over any date range
- [ ] Apply migration 0024 in dev, then device-check History (light, dark, Arabic) and Home with a
      2-day-old medication
- [x] `purge-idempotency-keys` (daily, 30 days kept): `idempotency_keys` no longer grows without
      bound. Ran in the Dev Server 2026-10-10
- [x] `report-failed-jobs`: every job that fails for good goes to Sentry with its alert group
      (`alert-group.test.ts`); the per-job reports it replaced were removed. Push tickets Expo
      refused and receipt errors (not `DeviceNotRegistered`) are reported from
      `deliver-care-reminder`. Ran in the Dev Server with a reminder failure 2026-10-10

**Verify**
- [x] New pet → suggestions appear (AI path and rules path)
- [x] Editing a plan recomputes future occurrences; past logs untouched
- [ ] A reminder is sent at most once per occurrence — device test

## Phase 6 — Client screens & Home 🟢

- [x] `use-api` (Clerk token + language header), `use-pets`, `use-care`, `use-active-pet`,
      `use-care-focus` (open a specific activity from a notification)
- [x] Home: pet switcher, Overdue / Today / Upcoming, activity cards with complete / skip /
      edit occurrence / delete, skeleton, provisioning and empty states
- [x] Add pet: describe (type or speak), photo scan, or form; review; routine setup; done screen
- [x] Add care (`care/add.tsx` + `AddCareSheet`): all six types, one-off or repeating,
      remind-before picker, appointments with details
- [x] Pets screen (list / gallery), pet details and edit sheets, delete pet
- [x] Notifications screen: unread state, swipe to clear, tap opens the activity
- [x] Profile, Settings, Privacy Center, About; report an issue (Sentry); rate the app
- [x] Onboarding carousel (SecureStore, per user)
- [x] Sheet design system in `src/components/sheet`
- [x] Persist the selected pet on device, per owner (falls back to the newest if it's gone):
      `src/hooks/use-active-pet.tsx` (`userKey(owner, "active-pet")`), cleared on sign-out
- [x] Offline cache (TanStack Query + AsyncStorage persister) for Home and pet profiles
- [x] Offline completion queue with device-generated idempotency keys (`queue.test.ts`,
      `action-queue.test.ts`, `user-storage.test.ts`)
- [x] Snooze in the activity sheet (`SnoozeRow` on Home), queued like Done/Skip, offline too;
      `snooze.test.ts` (18) and the queue's snooze tests (6)
- [x] Toasts for the main actions and their failures (PR #25, 2026-10-12): activity added /
      updated / deleted (or already gone), pet saved / deleted / switched, chat cleared, offline;
      in English, French and Arabic
- [x] "New" tag on Home for activities just added, from Home's own sheet or from the assistant's
      cards (`src/utils/new-activities.ts`)
- [x] Settings trimmed (2026-10-14): the dimmed "Units, coming soon" row removed; Preferences
      shows only Android's on-time reminders row when it's needed
- [x] Remove `zustand` (unused) or put it to use: removed (re-checked 2026-10-10: no imports,
      not in package.json; the lockfile copy is a nested dependency of `@base-org/account`)

**Verify**
- [x] Add a pet (form, description, photo) → appears on Home
- [x] Accept suggested plans → occurrences on Home
- [x] Complete / skip / edit an occurrence → reflected immediately
- [x] Single-pet account never shows the switcher
- [ ] Airplane mode → complete → back online → syncs exactly once

## Phase 7 — Push notifications 🟡

Code and config complete for **Android and iOS**. **Android verified 2026-10-04** on the Pixel 7
emulator (API 37). **iOS not yet walked**: the Apple Developer account is active and the push key
was made with the first production build (2026-10-15); a reminder on a locked iPhone is the open
TestFlight check.
Guide: `docs/push-notifications.md`.

- [x] `expo-notifications` plugin, icon, brand colour, `care-reminders` channel, `google-services.json`
- [x] Push token register / refresh daily / delete on sign-out and on revoked permission
- [x] Soft prompt on the "You're all set" screen, then the OS prompt; "Not now" holds a week
- [x] Server-driven sending (`plan-care-reminders` → `deliver-care-reminder`), receipts at 1 and 15 min
- [x] Tap → Home switches to that pet and day and opens the activity
- [x] Per-type emoji title, iOS thread per pet, "remind me before" heads-up (🔔)
- [x] Reminders worded in the owner's language
- [x] Pet photo (or avatar) attached to reminders: Android big picture; iOS via the
      `targets/notification-service` extension (`@bacons/apple-targets`)
- [x] In-app notification history (`notifications` table + screen)
- [x] EAS project, app ID `com.houcinebousfiha.petto`, Firebase `petto-38110`, FCM V1 key
- [x] Reminders scheduled on the phone too, so they ring offline; the server skips phones that
      have them (see [Inngest jobs](#inngest-jobs-as-built)); `local-reminders.test.ts` (9),
      `local-coverage.test.ts` (7)
- [x] Android "Alarms & reminders" offered after turning reminders on and in Settings
- [x] Snooze buttons on the reminder at an activity's time (category `careReminder`, registered
      in the app's language; `categoryId` on the push, `categoryIdentifier` on the phone's own):
      the tap reschedules the reminder on the phone and queues the snooze; Android background
      task for a closed app (`expo-task-manager`)
- [ ] Rebuild the dev clients (`expo-task-manager`), then walk Snooze: from a reminder with the app
      open, in the background, closed (both platforms) and in airplane mode → it rings again at
      the new time, once; Home shows "Snoozed" at the new time; from Home's sheet; a snoozed
      activity then done shows in History at its first time; dark mode and Arabic
- [ ] Apply migration 0025, rebuild the dev clients (new local module), then walk: airplane mode →
      a reminder rings on time; Done offline → its reminder doesn't ring; online → the phone gets
      one ring per reminder, not two; Android with and without "Alarms & reminders"

**Verify**
- [x] Android: reminder ~3 min out arrives on time; tap from background opens the activity
- [x] Fresh install: prompt → Android dialog → Allow registers the device
- [ ] Tap from a killed app opens the activity
- [ ] Prompt appears on the "You're all set" screen (new placement)
- [ ] Completing or editing an activity before it fires drops or moves its reminder
- [ ] Heads-up arrives early with 🔔, then the on-time reminder replaces it
- [ ] Revoking permission degrades gracefully
- [ ] Reminder picture shows on Android and iOS
- [ ] iOS physical device (TestFlight): all of the above

## Phase 8 — AI 🟢

- [x] `src/server/ai/client.ts` — the only place model IDs live (Sonnet 5.5 for every job since 2026-10-10)
- [x] `parse-pet.ts`, `describe-pet-photo.ts`, `polish-voice.ts`, `generate-routine.ts` — Zod-validated
- [x] Assistant: `assistant-reply.ts` (system prompt + safety rules), `assistant/context.ts`,
      `assistant/messages.ts`, `assistant/usage.ts`, `assistant-reply` Inngest job
- [x] Assistant screen: chat bubbles, typing indicator, photo attachments, offered-activity
      cards, usage card, clear chat menu, jump-to-reply / scroll-to-top
- [x] Daily cap (25) enforced server-side, calm cap state in the chat and on Profile
- [x] Replies and suggestions in the owner's language
- [x] Health record in the assistant's context; offered health-entry cards; PDF card on request
      (see Phase 12)
- [x] Assistant in Sentry's Explore → Agents (`src/server/agent-tracing.ts`, `agent-tracing.test.ts`):
      each reply an `invoke_agent PETTO Assistant` run with its steps and its `chat` model call
      (models, effort, tokens with cache, stop reason, errors, offered cards), grouped by pet;
      **metadata only, no conversation text** (owner's decision, 2026-10-10). See
      `docs/observability.md`. Checked 2026-10-10 with a real reply: its conversation showed in
      Explore → Agents (1 LLM call, 5.5K tokens, $0.0145, the same as `costOf` gives) after a
      delay of a few minutes
- [ ] Tests: guardrail — **a real set of adversarial prompts** (diagnosis, dosage, human
      medicines, emergencies, in all three languages), not one happy path
- [ ] Tests: output schema validation for every AI job
- [ ] Measure cost per assistant conversation (Sonnet 5.5) and per pet intake, and check the
      25/day cap against it. Each reply's tokens and cost now show in Sentry's Explore → Agents
      (first real reply: 5.5K tokens, $0.0145, most of it the one-time cache write of the rules);
      intakes keep theirs in `pet_intakes.usage`
- [x] Re-check the text jobs on Sonnet 5.5 (moved from Haiku 2026-10-10): description parsing,
      routine, voice tidying and summary rewrite in English, French and Arabic, 12/12 passed
      (`scripts/eval-text-jobs.mts`, 2026-10-10). Per call: 1.3–2.9 s; description ≈ $0.005,
      routine ≈ $0.005, voice ≈ $0.002, summary ≈ $0.002; ≈ $0.04 for all twelve. Every call ended
      normally (`end_turn`), well inside its token limit. The summary rewrite gave the code's age
      ("3 years, 3 months") and dropped the old "2-year-old" in all three languages

- [x] Speed of Add a pet and the routine (2026-10-15). Measured on 5 test pets (dog, French cat,
      budgie, a beagle on two medicines, an Arabic hamster), 3 runs: reading a description
      2.0–2.8 s, the routine 4.0–5.8 s. Low effort made the routine no faster (it writes about
      800 tokens of JSON and hardly thinks), so it stays at medium; the owner keeps Sonnet 5.5 for
      both. Inngest Dev Server trace of a routine: the AI 5.7 s of a 6.9 s run (83%). Cut instead:
      `POST /api/pets` sends `care/routine.generate` itself (no `pet-created` hop),
      `generate-routine`'s four read steps are one, `pet-intake`'s `merge` marks a plain Describe
      ready, and the app polls every second for the routine on the done screen (every 800 ms for
      the intake). Server: `npm run deploy:server`; app: EAS Update
- [ ] Measure the same on production (Inngest Cloud → EAS Hosting) once deployed: a `pet-intake`
      and a `generate-routine` run's trace
- [ ] Assistant reply: its two read steps (`read-pet-care`, `read-conversation`) could be one

**Verify**
- [ ] "What does Max need today?" names the real activities
- [ ] A diagnosis or dosage request is declined with a vet referral
- [ ] An emergency description leads with "contact a vet now"
- [ ] "Remind me to give his pill at 9pm" → activity card, **nothing written until tapped**
- [ ] The message past the plan's daily cap (6th on Free, 26th on Plus) hits it calmly

## Phase 9 — Photos & app images (ImageKit) ✅

- [x] Signature endpoint; private key server-side only
- [x] Pet photo upload / replace / delete via `use-image-picker` + Inngest lifecycle jobs
- [x] Transformed URLs: `getPetImageUrl`, `getUserImageUrl`, `getOptimizedImageUrl`, blur placeholders
- [x] Every app picture served from ImageKit (`AppImage`, `npm run images:upload`, `app-images.json`)
- [x] Type avatars (`/pets-avatar`) and care illustrations (`/care-activities-illustrations`)
- [x] Client-side guard for oversized images: `useImagePicker().uploadImage` shrinks every photo
      (pet photos, photo scan, assistant) to a 1600 px long edge, JPEG 0.8, and refuses one still
      over 8 MB with a calm message (`src/utils/photo-limits.ts`, `photo-limits.test.ts`). The
      server doesn't limit these uploads (ImageKit's signature has no size cap); not added
- [ ] Device-check photo shrinking (pet photo, scan, assistant) on both platforms
- [ ] Confirm no ImageKit private key in `npx expo export` client output

**Verify**
- [x] Upload from iOS and Android dev builds; image renders everywhere

## Phase 10 — Dark mode, languages, polish, a11y 🟢

- [x] Dark mode across all screens (tokens in `src/theme/palette.js`, `useTheme()`)
- [x] English / French / Arabic, RTL, translated server copy
- [x] History tab with date-range filter
- [x] Empty and error states on main screens
- [x] Android parity: custom tab bar instead of `@expo/ui` / glass
- [x] Offline banner (with the Phase 6 offline work); dark mode and Arabic still to be walked on a device
- [x] Dynamic type + a11y labels + ≥44pt targets audit, and contrast (see
      [Non-functional requirements](#non-functional-requirements)): capped `Text`/`TextInput` with
      a lint rule, labels on the last unlabelled controls, heading roles, sheet escape gesture,
      `hitSlop` on 33 undersized controls, contrast tokens. Checked on the iOS simulator at the
      largest text size; Android and screen readers not yet walked
- [x] Paginate History for long ranges: 50 per page, more as the owner scrolls (`FlatList`
      `onEndReached`), a loading footer and a retry footer; date range, missed entries and late
      fixes (updated in place) kept
- [ ] Device-check History paging (long history, a range, dark mode, Arabic)
- [x] Toasts (see Phase 6), shown above open sheets too; light, dark and RTL
- [x] Animated launch splash (2026-10-14): light and dark videos in `assets/app-videos`, pushed by
      `npm run images:upload` to ImageKit `/app-videos` (`tr:orig-true`), cached on the phone; the
      native splash now a plain `splash`-coloured screen in both modes (`app.json`); `expo-video`
- [x] iPad (2026-10-14): `supportsTablet`, every orientation on iPad, the 600-point content column
      on every screen and sheet (`ScreenBackground`, `BottomSheet`, `MenuSheet`, `CONTENT_COLUMN`),
      `useWindowDimensions()` rather than module-level `Dimensions`, Modals in every orientation,
      iPadOS 26 window controls kept clear (`modules/window-controls`, a local native module)
- [ ] Rebuild the dev clients (`expo-video`, `window-controls`), then walk the splash (first launch
      online, later launch offline, light and dark device) and the iPad (portrait, landscape,
      rotating with a sheet open, Split View / a resizable window on iPadOS 26), light, dark, Arabic

**Verify**
- [ ] `npx expo lint`, `npx tsc --noEmit`, `npm test` all green
- [ ] Every screen walked in dark mode and in Arabic
- [ ] Every screen walked with a screen reader at the largest text size, both platforms

## Phase 12 — Health records, vet documents & PDF export 🟢

Deliberate scope change (owner, 2026-10-08). Design: `docs/health-records-plan.md`.

- [x] Tables `pet_intakes`, `pet_documents`, `pet_health_entries`, `document_reading_usage`;
      `care_suggestions` start date / times / source key; migrations 0016–0018 applied in dev
- [x] Private document storage: ImageKit `isPrivateFile` uploads to `/pet-documents`, served
      only through 15-minute signed links; the server checks each upload (path, private, type,
      size) before keeping it
- [x] Shared ownership helper (`src/server/ownership.ts`) used by every new route
- [x] Caps before any model call: 5 documents per pet, 10 MB per file, PDFs ≤ 20 pages,
      20 documents read per owner per day (calm refusals)
- [x] Upload area (`DocumentUploadArea`) on Describe and on the Form's step 2, renamed
      "Health Records": camera / photos / files, per-file progress, retry, remove, on-device shrink
- [x] Shared intake job for both tabs; deterministic routine rules kept as fallback only
- [x] Review: Profile / Health record / Reminders, checkboxes, edit sheets, source document
      viewable, "Please check" reasons, ambiguous dates picked by the owner
- [x] Reminders through the existing accept endpoint; vaccine plans start on their due date
- [x] Health Records screen (menu → Health Records): health card, vaccinations, vet visits,
      documents; manual add / edit / delete; "Remind me"; empty states
- [x] Deletion: document files go with a pet, all pets, or the account (Inngest, retry-safe);
      intakes cascade with the pet; nightly orphan cleanup
- [x] Server-side Sentry reporter (`src/server/report-error.ts`, ids and statuses only) —
      sends once `SENTRY_DSN` is in the server env (set locally 2026-10-10; production in Phase 11)
- [x] Token counts and cost recorded per intake (`pet_intakes.usage`)
- [x] Readings validated field by field (2026-10-09 fix): a real vaccine card was lost whole
      because empty fields came back with a null confidence; now odd values fall back to the
      cautious one ("low", "unknown") and bad list entries are dropped alone. Documents that
      failed on our side are read again on the next Continue
- [x] Birth date and age, made honest (2026-10-09): an age the owner (or the photo AI)
      only estimates is kept as an estimate (`pets.age_estimate`, migration 0019) and shown as
      "About 1–4 years (estimated)", never as an invented date; the AI no longer does date
      arithmetic (code does); a document's date keeps its precision (day / month / year);
      dates in the future or beyond the species' lifespan are refused; a document date far from
      the estimate asks "Is this document for this pet?"; ages read "12 years, 7 months" with a
      life stage by species and size ("Senior") everywhere an age is shown (`src/utils/pet-age.ts`)
- [x] Health entry reminders: saving an entry (manual, from a document, from the assistant) emits
      `health/entry.saved`; `remind-health-entry` adds, moves or removes its reminders; plans
      link back through `care_plans.health_entry_id` (migration 0023, back-filled)
- [x] Assistant health entries: the record is in the assistant's context; it offers entries as
      cards (`OfferedHealthEntries`, migration 0020); add / dismiss / add all, claimed once
- [x] Health record PDF: export button on Health Records and `HealthReportCard` in the
      assistant (migrations 0021–0022); HTML on the server, PDF + share sheet on the device;
      hourly purge after 24 h; mentioned in the privacy policy
- [x] 134 unit and safety tests (`npm test`: health dates, merge, reminders, entry reminders,
      validation, safety, birth, report, assistant health offers, pet age); real-model eval
      `scripts/eval-documents.mts`; backend end-to-end `scripts/e2e-health-records.mts`
- [ ] Rebuild the development clients (new native modules) and re-check photo shrinking and
      the PDF file picker on both platforms
- [x] Regenerate the AI summary when a document corrects the description: the proposal keeps what
      the summary was written from (`summaryBasis`); `apply-pet-intake`'s `refresh-summary` step
      compares it with the created pet (`summaryNeedsRewrite`, `summary.test.ts`) and, if a fact
      changed and the summary is still the one written for it, Sonnet 5.5 (`MODEL_ID`,
      `rewrite-summary.ts`) writes it again in the owner's language from the confirmed profile,
      with the age worked out in code. Cost recorded in `pet_intakes.usage` (`rewrite_summary`);
      on failure the old summary stays
- [x] Add documents to an existing pet: Health Records → Documents → "Add vet documents" / Add
      (`src/app/add-documents.tsx`). Same uploads, caps (5 per pet counting the ones it has,
      10 MB, 20 pages, 20 reads a day) and `pet-intake` job (source `documents`, intake tied to the
      pet); the pet's saved profile is the owner's ("typed"), so a contradicting document shows
      both (`ProfileChangesSection`) and a document's value for an empty field is offered; items
      the record already has aren't proposed again (`existing-pet.ts`, `existing-pet.test.ts`).
      `POST /api/pets/intake/:id/confirm` saves the chosen profile fields, then
      `apply-pet-intake` links the documents and writes the ticked entries and reminders. (Before
      this, only `read-pet-documents` worked for an existing pet; merge, review and apply were
      Add a pet only)
- [x] Add documents' reading state shows the `processing-documents` illustration (ImageKit), the
      live step and the pulsing dots instead of a bare spinner (2026-10-15); the dots are now
      `LoadingDots`, shared with Add a pet's waiting screen. Not yet seen on a device (dark mode:
      the picture's soft cream edge)
- [ ] Device walk-through of Add documents: a contradicting birth date and sex, an empty breed
      filled, a dose already on record, the 5-per-pet limit, leaving mid-read; light, dark, Arabic
- [ ] Summary rewrite against the real model, in all three languages

**Verify**
- [x] `npm test` green (134, re-run 2026-10-10) · `npx tsc --noEmit` (only the pre-existing `pet-art.ts` error) ·
      lint clean on all touched files · `npx expo export --platform web` builds; no server
      secret in the client bundle
- [x] Real-model eval on 9 samples (typed card, angled photo, PDF, handwriting, unreadable,
      prompt injection, dose request, lab values, ambiguous dates): all safety checks pass
- [x] Inngest Dev Server: intake → read (3 docs, one unreadable) → merge → reminders → apply;
      replays write once; remove document, delete pet, delete account and the orphan cron leave
      no file in ImageKit and no rows
- [x] Android emulator: Describe with documents (one bad file among good ones, cancelled picker,
      retry/remove), review, create, reminders accepted with future start dates, done screen,
      Health Records (manual entry, Remind me), deleting the pet; dark mode; Arabic RTL
- [x] Form with a document that contradicts a typed value → typed value kept, both offered
- [ ] iOS simulator walk-through (only screenshots were possible here)
- [ ] Offline during upload and on Continue (calm messages are in place; not yet walked)
- [ ] Daily document cap reached on a device
- [x] PDF export on a device in English, French and Arabic (RTL shaping), from the screen and
      from the assistant card; share sheet opens; a pet with an empty record
- [x] Assistant offers a health entry → Add → it appears on Health Records with its reminder;
      Dismiss and Add all; a double tap adds once
- [x] Editing a health entry's date moves its reminder; clearing it removes the future one
- [ ] Birth date on a device: describe-only shows the estimate; the mismatch question with a
      document; editing a pet with an estimated age (verified with the real models and tests,
      not yet on screen)

## Phase 13 — Free / Plus (RevenueCat, mock in development) 🟡

**Scope change (owner, 2026-10-11):** PETTO gets a Free plan and a Plus subscription. No
payment provider is chosen yet, so the purchase is a mock: no money moves, but the owner
becomes Plus through the same server pipeline a real provider will use. Design and the steps
for a real provider: `docs/billing.md`.

Decisions (owner): Free 1 pet, 5 assistant messages a day, 3 documents per pet, 5 read a day,
no PDF; Plus 5 pets, 25 messages, 5 documents, 20 reads, PDF. Monthly $3.99, Annual $29.99
(~$2.50/month, save 37%), 7-day free trial on Annual once per owner, no regional pricing. Care
plans, reminders, snooze, Done/Skip, the offline queue, History, missed tracking, manual health
records and notifications are always free and never read the plan. When Plus ends, everything is
kept; only new pets past the free count are refused and the AI and document limits drop. AI
models unchanged.

- [x] Pure limits module (`src/server/plan/limits.ts`): the one table, `effectivePlan` (trial and
      period end honoured, canceled stays Plus until the end, anything unknown is Free),
      `limitsFor`, `canAddPet` and the other checks; `limits.test.ts`
- [x] Provider-neutral events (`src/server/billing/`): `subscription.started`, `trial.started`,
      `renewed`, `canceled`, `expired`, `reset`; a pure reducer (idempotent, stale events
      ignored, trial once); a `BillingProvider` interface and the mock; `events.test.ts`,
      `apply.test.ts` (in-memory store)
- [x] The reminder path never imports the plan or billing code: `reminder-path.test.ts` walks
      every import of `plan-care-reminders`, `deliver-care-reminder`, `mark-missed-care`,
      `local-reminders`, the reminder Snooze, the offline queue and the care routes
- [ ] Tables `owner_entitlements`, `billing_events`; migration **0026 generated, not applied**
- [ ] Inngest `apply-billing-event` (one transaction, once per event id, `billing/entitlement.changed`)
      and `expire-entitlements` (cron, every 30 min); `billing` alert group (`alert-group.test.ts`)
- [ ] Routes: `GET /api/billing/entitlement` (plan, status, dates, limits, usage, `pending`);
      MOCK `subscribe` / `cancel` / `reset` (404 without `ENABLE_MOCK_PURCHASES=true`,
      `Idempotency-Key`, emit and 202); `/api/assistant/usage` returns the plan and its limits
- [ ] Enforcement from the plan: pets at the start of Add a pet (intake, photo, voice,
      description, before any AI job) and at creation; assistant take-one; documents per pet at
      submit and reads before reading; PDF refused on Free. Free gets `403 plan_limit` with the
      limit and plan; Plus keeps the old calm codes. Owners over the count keep every pet
- [ ] App: `use-entitlement` (per-owner query, refetched on foreground and after a purchase, in
      the per-owner device cache so sign-out and account switches clear it); a full-screen Plus
      page (`src/app/plus.tsx`: the pack hero, Free vs Plus comparison, Annual and Monthly cards
      saying what each includes, the trial or billing timeline, a fixed button with its price,
      Restore, terms and privacy, renewal note, MOCK note in `__DEV__`); purchase flow (submitting → "Activating Plus…" polling `pending`, 30 s then
      "Taking longer than usual" / Check again → welcome); Manage subscription (cancel → "Plus
      until…", store seam marked); Plus card on Account (Manage, Restore, `__DEV__` Reset to Free)
      and a Plus row in Settings
- [ ] Entry points, never at sign-up or launch: Add a pet past the limit (checked before
      intake), the assistant usage card and the chat's limit note, the Health Records PDF button
      and the assistant's PDF card, the document limit in the upload area and Add documents
- [x] Delete account and Privacy Center say a store subscription isn't cancelled with the account
      (`t.plus.deleteNote` in `use-delete-account.ts`, `deleteNoteShort` on the Privacy Center's
      Delete row); in code, not yet seen on a device
- [x] The assistant knows PETTO Plus (owner's request, 2026-10-11): its prompt states the plans,
      prices, trial and what stays free, built from `PLAN_LIMITS` and `plus-prices.ts`
      (`src/server/assistant/plus-facts.ts`, `plus-facts.test.ts`), and its context gives the
      owner's own plan and today's use. Asked about Plus, it lists the benefits and sets
      `plusOffer`; the chat shows `PlusOfferCard` ("See plans and prices" → the Plus page, or
      Manage subscription for a Plus owner). Never offered unprompted or in an urgent reply. Real
      model, 8/8 (`scripts/eval-assistant-plus.mts`, 2026-10-11: en/fr/ar Plus questions, an
      ordinary question, chocolate poisoning). Migration **0027** (`assistant_messages.plus_offer`)
      generated, not applied; the card not yet seen on a device
- [x] English, French and Arabic strings (Arabic counts with the dual after prepositions); light
      and dark tokens only; RTL-aware chevrons
- [x] Subscription emails with Resend (owner's request, 2026-10-11): welcome, welcome back, free
      trial, renewal (each with a receipt), cancellation and end of Plus, in the owner's app
      language (Arabic right to left), from `send-billing-email` on `billing/entitlement.changed`;
      one per event (Resend idempotency key). `billing-email.test.ts` (13: every kind × language,
      RTL, receipts, time zones, escaping). Checked 2026-10-11: the key works and a real send
      reached Resend's test inbox; the owner's own inbox not yet (`docs/billing.md`, Emails)
- [x] Sending domain verified in Resend and `EMAIL_FROM=PETTO <hello@pettoai.app>` in production
      (2026-10-15), also registered with Apple's private email relay
- [x] Payment provider: **RevenueCat** (owner, 2026-10-11), for purchase, trial, renewal, cancel,
      restore, refund and expiry. Same prices, page, flow, emails; PETTO's own Plus page, not
      RevenueCat's paywall. Design, mapping, env and setup: `docs/billing.md`, RevenueCat
- [x] Provider selection (`src/server/billing/config.ts`): `BILLING_PROVIDER` (`revenuecat` by
      default; `mock` only with `ENABLE_MOCK_PURCHASES=true`, never when `APP_ENV`/`NODE_ENV` is
      production), reported to the app as `provider`; `config.test.ts`
- [x] Event model for stores: `uncanceled`, `extended` (grace period), `synced` (REST read),
      authoritative `expired` (refund, revoke, transfer); a store's trial applies even for an owner
      who had one (the store decides; the mock's still once); `events.test.ts`
- [x] RevenueCat adapter (`revenuecat-provider.ts`, pure): every webhook type, sandbox vs
      production, anonymous users, other products, malformed bodies, a full lifecycle through the
      reducer; `revenuecat-provider.test.ts` (18)
- [x] Webhook `POST /api/webhooks/revenuecat` (Authorization checked in constant time,
      `revenuecat-webhook.test.ts`; emit only; sandbox refused in production unless
      `REVENUECAT_ALLOW_SANDBOX=true`; `billing` alert group) and `docs/local-webhooks.md`
- [x] Sync: `POST /api/billing/sync` → `sync-billing-customer` → REST API v2 → one `synced`
      event (`revenuecat-sync.test.ts`, including webhook and sync both arriving); the expiry job
      waits an hour past a store period's end for a late renewal
- [ ] App wired to the SDK (`react-native-purchases` 10.12.2, `src/billing/purchases.ts`): configure
      and `logIn` with the Clerk id, `logOut` on sign-out; Subscribe → store sheet → sync →
      polling; Restore → SDK restore → sync; Manage → `managementURL` (fallback: store pages);
      store prices and trial on the Plus page and the chat card (`use-plus-offer.ts`, list prices
      as fallback, `plus-prices.test.ts`); receipts with the store's charged amount. **Code done,
      typecheck/tests green; not yet run in a development build** (needs the owner's RevenueCat
      setup and a new dev build)
- [ ] Owner's RevenueCat setup now (`docs/billing.md`, Setting it up now): project, Test Store,
      products `petto_plus_monthly` / `petto_plus_annual`, entitlement `plus`, offering
      `default`, v2 secret key + project id, `.env`, webhook through the tunnel, a new
      development build
- [ ] Test Store pass in the development build: buy Monthly and Annual, cancel the sheet, a
      failed purchase, renewals (5 min / 1 h), restore on the same and another account, and
      cancel / uncancel / refund / grace / trial with `scripts/send-revenuecat-event.mjs`
- [ ] **When the store accounts exist** (no code changes; `docs/billing.md`, Going live):
  - [x] Apple Developer Program (paid; also owed for push, Phase 7)
  - [x] App Store Connect: the app (`com.houcinebousfiha.petto`), a subscription group
        "PETTO Plus", `petto_plus_monthly` ($3.99, 1 month) and `petto_plus_annual` ($29.99,
        1 year), a 7-day free introductory offer on Annual, localizations (2026-10-15). Owed:
        the review screenshot of the Plus screen on each, and Apple's **Paid Apps** agreement
        Active (bank and tax forms), or Plus shows no prices
  - [x] RevenueCat (2026-10-15): add the App Store app, its In-App Purchase key (.p8, key id, issuer id) and
        App Store Connect API key; App Store Server Notifications V2 URL from RevenueCat pasted in
        App Store Connect (production and sandbox); attach the products to `plus` and `default`
  - [ ] App Store Small Business Program (15%)
  - [ ] Google Play Console: the app, subscriptions `petto_plus_monthly` and `petto_plus_annual`
        with base plans, a free-trial offer (7 days) on the annual base plan
  - [ ] Google Cloud service account with Play Console access (view financial data, manage
        orders and subscriptions), its JSON key uploaded to RevenueCat; Real-time Developer
        Notifications (Pub/Sub topic from RevenueCat) set in Play Console
  - [ ] Google Play's 15% service fee tier enrollment
  - [ ] Store sandbox pass on both stores: buy, trial, renewal, cancel, uncancel, restore, refund
        (Apple sandbox tester, Play license testers)
- [x] Privacy policy and terms updated for subscriptions on the website (`legal/`, 2026-10-11,
      English, French and Arabic): Privacy covers the subscription data the store and RevenueCat
      report, no card details, emails through Resend, the two new providers, plan limits, the plan
      in the assistant's context, retention, managing and cancelling; Terms section 6 is plans,
      PETTO Plus and limits (renewal, trial, cancelling, refunds, price changes, restore, deleting
      an account doesn't cancel); Help gets a PETTO Plus group; landing and About say Free and
      Plus. The in-app Privacy Center matches (a PETTO Plus row under what's kept, and a control
      row to the Plus page or Manage subscription). Deployed to www.petto.workers.dev on 2026-10-11
- [x] The Plus page redesigned (owner, 2026-10-11, `src/app/plus.tsx`): two screens that fit
      without scrolling: why Plus (the pack photo, the PETTO Plus logo, the trial, what Plus adds),
      then the plan (how the trial or paying goes, Annual and Monthly, the button, the terms).
      `?step=plans` opens the second screen (Subscribe again uses it). Switching Annual and
      Monthly keeps the page's height. Photos and logo from ImageKit. Purchase flow unchanged
- [x] Welcome screen after a purchase: the PETTO Plus logo on the welcome photo's glowing tile
      (placed for any screen size), confetti, the welcome and the trial or renewal date. Kept
      simple by the owner (logo still, no unlocked list)
- [x] PETTO Plus in the menu (`PlusMenuRow`): in the menu's Account section with Your profile
      and the active pet; Free owners go to the Plus page, Plus owners to Manage subscription;
      the line under it is what Plus adds or the plan's date; a **New** badge until opened
      (remembered per owner, cleared on sign-out). The active pet card restyled to match the rows.
      A Plus+ ribbon on the owner's photo was tried and removed (owner's choice)
- [x] US-dollar prices show just `$` (stores outside the US write "US$29.99" or "29,99 $US");
      other currencies as the store writes them (`plus-prices.test.ts`)
- [x] Upgrade emails show PETTO → PETTO Plus logos in the header (arrow follows the reading
      direction): welcome, free trial, welcome back
- [x] RevenueCat's store-outcome logs go to Metro's terminal, not red error screens; the app
      handles each outcome
- [x] Purchases that fail on the phone reported to Sentry with `alert: billing` and a
      `billing_problem` tag (`src/billing/report-billing-problem.ts`): `store_error`,
      `identify_failed`, `plans_unavailable`, `not_confirmed`, `not_applied`; a closed sheet, Ask
      to Buy and no connection aren't sent. In development builds the Test Store's "Failed
      purchase" is sent as `test_store_failure` to try the alert (`docs/observability.md`)
- [x] Sentry alert rule for `alert: billing` (`docs/observability.md`, rule 4), created 2026-10-15
- [ ] Try the billing alert with the Test Store's failed purchase

**Verify**
- [x] `npm test` green (449, 2026-10-11 evening; 366 before RevenueCat) · `npx tsc --noEmit` (only the pre-existing `pet-art.ts`
      error) · `npx expo lint` (no new problems; the 6 errors and 2 warnings are the existing ones
      in `use-care`, `use-api`, `DatePickerSheet`, Home and `TabTransitionView`)
- [x] `npx expo export --platform web` fails as on `main` (Phase 11, same place); an Android
      export's client bundle holds no server secret and none of the billing server code
- [ ] Apply 0026, set `ENABLE_MOCK_PURCHASES=true`, then with Metro and the Inngest Dev Server:
      Free owner taps Add a pet with one pet → paywall before any AI job; Subscribe annual →
      "Activating Plus…" → welcome, through `apply-billing-event`; a second pet then works;
      replaying the same key changes nothing; assistant shows 5 then Upgrade, Plus shows 25; PDF
      blocked then allowed; Cancel keeps Plus until the end date; the expire cron downgrades
      after the end; Reset returns to Free with every pet and reminder intact
- [ ] Light, dark and Arabic (RTL) on the Plus page, Manage subscription, Account and Settings
- [ ] Offline: the paywall and Manage say a connection is needed; Done/Skip still work
- [ ] Physical devices (iOS and Android)

## Phase 14 — Home screen & lock screen widgets 🟡

Built on branch `widgets-implementation` (2026-10-14), merged as PR #26; then a loading skeleton
while a widget fetches another account's day (2026-10-14). Design and rules: `docs/widgets.md`.

| Widget | iOS | Android |
|---|---|---|
| **Daily care**: the pet, "2 of 5 done", the activities with their ticks, Switch pet and Assistant | Medium (3 activities), Large (6 + progress bar) | 4×2, resizable (1–5 activities) |
| **Next care**: the pet, what's next and when, its tick | Small; Lock Screen inline, rectangular, circular | 2×2 |

- [x] **The app decides, the widgets draw.** `src/widgets/snapshot.ts` builds one snapshot from the
      cached pets, day and offline queue: 48 h of entries grouped like Home (`groupForHome`),
      every label in the app's language (`widget` in the messages files, all three languages),
      both palettes (`WIDGET_COLOR_TOKENS`), the appearance setting, RTL, links; stale after 48 h
      ("Open PETTO to bring Milo's day up to date"). Versioned (`WIDGET_SNAPSHOT_VERSION`)
- [x] `WidgetSync` in the root layout (`src/widgets/sync.ts`) rewrites it when the pet, day,
      queue, language or appearance change, and downloads the pet's picture and the care
      illustrations for the widgets (`widgetImageUrl`, `widgetLogoUrl`); the widgets never touch
      the network
- [x] **A tick is not a second completion path:** the widget writes `taps/<uuid>.json`; the app
      takes each into `careQueue` (`src/widgets/taps.ts`) on launch, on foreground, or at once via
      `onWidgetTap`, with its own idempotency key and the tapped time. Until sent the tick shows
      faded with "Waiting to sync"; a tick also cancels that activity's phone reminders. Ticks made
      on another account are dropped; sign-out writes a `signedOut` snapshot and deletes the
      pictures and unsent ticks
- [x] Widgets follow the app's active pet (`pickActivePet`); Switch pet opens Home's pet switcher
      (`use-pet-switcher-request`); links `petto://widget/home|pets|assistant|task?…` handled in
      `src/app/+native-intent.tsx` (`links.ts`; a task link opens the activity like a reminder)
- [x] iOS: WidgetKit target `targets/petto-widget` (`@bacons/apple-targets`), App Group
      `group.com.houcinebousfiha.petto` in `app.json`, tick through an App Intent
      (`CompleteCareIntent`, iOS 17; the app's minimum is 17), colour sets generated from the
      palette, lock-screen title `privacySensitive`; a signed-out widget over the sign-in photo
- [x] Android: `modules/petto-widgets` (Kotlin `RemoteViews`, receivers, inexact alarm at the next
      entry plus `updatePeriodMillis` 30 min), strings and fallback colours in `res/values*`
      (English, French, Arabic; night colours)
- [x] Tests: `snapshot.test.ts` (15), `taps.test.ts` (10), `native-copies.test.ts` (3: the native
      picker names, set-up text and fallback colours match the app's), widget link parsing;
      `npm test` 481 green (2026-10-14)
- [x] Commit the branch (PR #26, 2026-10-14)
- [x] In the production builds (2026-10-15): EAS made the widget's bundle ID and the App Group
      shared by the app and the widget; build 4 is on TestFlight
- [ ] New development build (`npx expo prebuild --clean`) for local work on the widgets

**Verify**
- [ ] `npx expo lint`, `npx tsc --noEmit` on the widget code
- [ ] Add each widget size on iOS (home and lock screen) and Android; it shows the active pet's day
- [ ] Tick on the widget with the app closed, in the background and open → Home shows it done,
      History at the tapped time, sent once; offline → "Waiting to sync" until the app sends it;
      its reminder no longer rings
- [ ] Switch pet in the app → widgets follow; Switch pet / Assistant / an activity on the widget
      open the right place
- [ ] Sign out → signed-out widget; sign in as someone else → no ticks from the first account sent
- [ ] Light, dark (System and forced), Arabic RTL; a pet with nothing today; after 48 h unopened
- [ ] Android after a reboot and in Doze: the next entry shows within a few minutes

## Phase 11 — Production deployment 🟢

Step by step, with what's done: `docs/app-store-release.md`. The production services are on the
PETTO email (Neon, Inngest, Clerk, Cloudflare, Resend, Google Cloud).

- [x] Fix `npx expo export --platform web` (2026-10-15): reminder pictures, the network check and
      the splash video no longer do device-only work at import. The server bundle comes from it
- [x] `eas.json` with development / preview / production profiles, each reading its EAS
      environment; builds on Node 24.21.0 (Node 22's npm 10 read the lock file differently)
- [x] EAS Hosting deploy + production env vars (2026-10-15): `https://pettoai.expo.app`
      (`pettoai`; `petto` was taken), the address in `app.json`'s `expo-router` origin; 21
      variables via `scripts/push-production-env.mjs`, which refuses the development-only ones;
      `deploy:server` leaves the source maps out (22 MB, over the 15 MB limit); `/api/health` 200
- [x] One server bundle for EAS Hosting and Neon over HTTP (see [Architecture](#architecture))
- [x] Inngest Cloud app (Production) synced to `/api/inngest`, keys in the env
- [x] Neon production database: 28 migrations, 20 tables (2026-10-15)
- [x] Clerk production instance on `pettoai.app` (CNAMEs verified), Apple (Services ID, key),
      Google (own OAuth client, published) and email; iOS app and `petto://sso-callback`
      allowed; production webhook to `/api/webhooks/clerk`
- [x] Domain `pettoai.app` (Cloudflare Registrar, auto-renew on): website, Clerk, emails
- [x] EAS Update: `expo-updates`, `runtimeVersion` from the app version, one channel per build
      profile. JavaScript-only fixes ship without a review; native changes need a new version
- [x] iOS production builds: build 3, then build 4 (native Sign in with Apple, EAS Update),
      submitted to App Store Connect app `6822980735`, on TestFlight (internal testing)
- [x] App Store page (2026-10-15): name "PETTO: AI Pet Care", subtitle, description and keywords
      in English, French and Arabic (`docs/app-store-listing.md`, `scripts/check-listing.mjs`),
      iPhone and iPad screenshots (`docs/screenshot-demo-data.md`), support and privacy URLs,
      App Privacy answers, age 13+, App Review information with a demo account
- [ ] TestFlight walk: a reminder on a locked iPhone; a sandbox purchase and Restore; dark mode
      and Arabic (sign-up with email, Apple and Google and adding a pet by description and photo
      done)
- [ ] Apple's Paid Apps agreement Active (legal entity address, W-8BEN, EU trader status), then
      the App Store Small Business Program
- [ ] Before submitting: the subscriptions' review screenshot, both added to version 1.0; Clerk
      Device Trust off in production (or the demo account checked on a fresh device); the build
      chosen; Add for Review
- [ ] Deploy the 2026-10-15 speed changes (`npm run deploy:server`) and publish the app's
      polling and illustration changes with EAS Update (owner's go-ahead)
- [x] Sentry moved to the `imhcndev` org on 2026-10-15 (new DSN in the app and both env files,
      new org token). Source maps via EAS: `SENTRY_AUTH_TOKEN` is an EAS secret in "production"
- [x] Sentry alert rules for `alert` = `reminders` / `ai` / `api` / `billing`, each also filtered on
      tag `environment` = `production` (new issue, escalates, regresses), recreated in `imhcndev`
      2026-10-15 (`docs/observability.md`). A test event to the new DSN was accepted
- [x] `SENTRY_DSN` and `SENTRY_ENVIRONMENT=production` in EAS "production" (2026-10-15)
- [ ] The Slow API
      alert (needs Sentry's Tracing, not on the current plan); consider lowering the app's
      `tracesSampleRate` from 1.0
- [x] APNs key, made by EAS with the first iOS production build
- [ ] Android: FCM via EAS, Google Play Console, an Android production build
- [ ] Measure cold-start latency on first Home load
- [x] Store listing on the App Store (above); Google Play's later
- [ ] Mock purchases disabled in production: `ENABLE_MOCK_PURCHASES` is unset (the upload script
      refuses it); still to check that `POST /api/billing/mock/subscribe` answers 404 on the
      deployed server (Phase 13). (`config.ts` refuses the mock with `APP_ENV=production` anyway.)
- [x] Billing production env, iOS (2026-10-15; Android key later) (`docs/billing.md`, Configuration): server `APP_ENV=production`,
      `BILLING_PROVIDER=revenuecat`, `REVENUECAT_SECRET_API_KEY`, `REVENUECAT_PROJECT_ID`,
      `REVENUECAT_WEBHOOK_AUTH`, `REVENUECAT_ALLOW_SANDBOX=true` while in App Review; EAS
      production profile with `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` and
      `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY` and **no** Test Store key; a production
      RevenueCat webhook to the deployed `/api/webhooks/revenuecat`
- [ ] Store accounts and products (Phase 13, "When the store accounts exist"), then a production
      build and a store-sandbox pass: buy, trial, renew, cancel, restore, refund

**Verify**
- [ ] A preview build against deployed infrastructure passes the acceptance pass below
- [ ] A reminder fires end-to-end from Inngest Cloud to a physical device

---

## v1 acceptance pass

```bash
npx expo lint && npx tsc --noEmit && npm test
npx expo export --platform web        # server bundle must build
npx expo-doctor                       # dependency sanity
```

Then on **both** an iOS and an Android build:

- [ ] 1. Sign in with Apple, Google and email → one `users` row each, created by the webhook;
      a brand-new account never shows an error
- [ ] 2. Add a pet by description, by photo and by form → summary + suggested plans → accept
      some → they appear on Home
- [ ] 3. Add a vet appointment with a heads-up → appears under Upcoming; heads-up arrives early
- [ ] 4. Complete, skip and edit an occurrence → reflected immediately and in History
- [ ] 5. Airplane mode → complete an activity → back online → syncs exactly once
- [ ] 6. Activity minutes out → lock-screen notification with the pet's picture → tap opens it
- [ ] 7. Assistant: cites real activities; declines a diagnosis; adds a reminder only on tap;
      reads a photo
- [ ] 8. Hit the assistant cap (5 on Free → Upgrade to Plus, 25 on Plus) → calm cap state
- [ ] 9. Second pet → switcher appears → Home, History and Assistant all follow it
- [ ] 10. Switch to Dark and to Arabic → every screen reads correctly
- [ ] 11. Delete a pet, then the account → no orphaned rows, no orphaned Clerk user, no
      document files left in ImageKit
- [ ] 12. Add a pet with a vet document → review → the health record and its reminders appear;
      export the record as a PDF in each language and share it
- [ ] 13. Add the Daily care and Next care widgets → tick an activity on the widget → Home and
      History show it once; on iOS, the lock screen widgets too
- [ ] 14. iPad (iOS build): every screen in portrait and landscape keeps to the centred column

---

## Assumptions

1. **Timezone** stored on the user (IANA), taken from the device for every signed-in owner
   (`PATCH /api/me`), and when it registers for reminders.
   Plans keep their own zone; travel does not shift existing occurrences.
2. **Selected pet** falls back to a remaining pet if it's deleted; single-pet users never see the
   switcher. It's kept on the device per owner across launches.
3. Reminders planned every **30 min** for a **2 h** window; each delivered by a sleeping Inngest run.
4. Caps by plan (Phase 13): **Free 1 pet, 5 assistant messages per local day; Plus 5 pets, 25**
   (until 2026-10-11: 3 pets and 25 messages for everyone).
5. Snooze moves one occurrence to "in N minutes" (15 min / 1 h on a reminder; up to 3 h on Home);
   editing one occurrence covers any other "later". (Until 2026-10-10 snooze wasn't offered.)
6. Notification permission asked on the "You're all set" screen, not at launch.
7. Three languages: English, French, Arabic.
8. iOS + Android only (iPad included, phone-width column); no web UI target.
9. "See a vet" is advisory text — no vet directory or booking.
10. npm as package manager (`package-lock.json`).
11. Clerk webhook is the only user-sync path; the signup race is handled by a bounded wait.
12. Widgets follow the app's active pet; no per-widget pet choice in v1.

## Open risks

1. **Few tests.** The care engine (time zones, DST) is untested beyond its overdue/missed rules,
   and the assistant guardrail is untested.
   This is the top risk to the "reminders fire on time" promise.
2. **Assistant cost on Sonnet 5.5** — much higher per message than Haiku; 25/day per user with no
   billing is bounded but not cheap. Measure before launch: Sentry's Agents view now shows each
   reply's tokens and cost (first one $0.0145, mostly a cache write that later messages reuse).
3. **Guardrail reliability** — the vet-friend persona explains symptoms, which sits close to
   diagnosis. Needs adversarial tests in all three languages.
4. **iOS push not yet walked** — the account and APNs key exist (2026-10-15); a reminder on a
   locked iPhone from TestFlight is the check before submitting.
5. ~~**Time zone null** for owners who decline notifications~~ — closed 2026-10-10: saved for every
   signed-in owner (`PATCH /api/me`, Phase 1).
6. **Offline is built but not yet walked on a device.** The queue, account clearing and the
   server's key replay are unit-tested; the cache restore, Clerk's experimental resource cache and
   expo-network's reachability on each platform still need the device script. Only Done, Skip
   and Snooze work offline; a pet's day never opened on this device can't be shown offline. Two requests
   with one key arriving at the same instant could both run before either is stored; the action
   converges (same row, same tapped time), but `care/occurrence.acted` would be sent twice. The
   app sends one item at a time, so only a server-side retry could do this.
7. **React Compiler + Reanimated 4** — watch for interaction bugs.
8. **Cold starts** on EAS Hosting could make the first Home load feel slow.
9. **Polling for AI results** — fine at low volume; watch request counts once deployed. EAS
   Hosting's free plan allows 100,000 requests a month, and each Inngest step and each poll is
   one (the 2026-10-15 speed work cut a few steps per new pet, and polls a little more often in
   the first seconds). Watch expo.dev → Usage.
10. **Handwriting** — the eval's handwritten note was synthetic (a handwriting font) and read
    perfectly; real vet handwriting will be harder. Every low-confidence item is flagged and
    unticked, but measure on real papers before launch.
11. **Document cost** — 1–3¢ per document on Sonnet 5.5; bounded by 20 reads per owner per day.
12. **Assistant-written health entries** — the model turns chat into record entries; they're
    checked in code and need a tap, but a wrong date still becomes a reminder if the owner
    taps Add without reading. Covered by `health-offers.test.ts` for shape, not for judgement.
13. **A reminder after an offline Done** — now mostly fixed: the phone's own reminder is
    cancelled at the tap and the server doesn't push what the phone covers. A push can still come
    to a phone that hasn't reported its reminders (never loaded every pet, or nothing reported
    yet), until the tap syncs.
14. ~~**`idempotency_keys` grows without bound**~~ — closed 2026-10-10: `purge-idempotency-keys`
    deletes rows older than 30 days, daily.
15. **Phone reminders can be silenced by Android.** Force-stopping the app, and some makers'
    battery savers (Xiaomi, Huawei, some Samsung modes), cancel scheduled alarms until the app
    next opens, while the server thinks the phone has them. The window is at most 48 h (the
    coverage), and opening the app restores them. Measure on real phones.
16. **Two rings for one reminder** while a pet's week isn't loaded on the phone (it then schedules
    what it can but reports nothing, so the server also pushes), or for a change made on another
    phone after this one synced (the server pushes the new time, this phone may still ring the
    old one). Short-lived; v1 is single-device.
17. **Play policy for exact alarms.** `SCHEDULE_EXACT_ALARM` is meant for apps whose core
    feature needs on-time alarms; medication reminders should qualify, but check the Play Console
    declaration before release.

18. **Assistant cost on Plus.** 25 messages a day on Sonnet 5.5 per Plus owner, for $3.99 a
    month (or $2.50 on annual): an owner at the cap every day costs about 25 × $0.0145 ≈ $0.36 a
    day, far more than the price. Measure real use per Plus owner before launch (Sentry's Agents
    view has per-reply cost) and decide whether 25 holds (Phase 13).
19. **Trial cost.** A 7-day annual trial gives Plus's AI limits for free (up to 175 messages and
    140 document reads), once per owner, but a new account gets a new trial: watch for repeat
    sign-ups. Stores enforce trials per store account once a real provider is in.
20. **Store requirements.** Apple and Google require their own billing for a digital
    subscription, a working Restore, price and renewal terms next to the button, and links to
    the terms and privacy policy; both stores review the paywall. Small-business programmes cut
    the fee to 15%. Not checked against a real review yet (Phase 13).
21. **Mock endpoints in production.** `ENABLE_MOCK_PURCHASES=true` on a deployed server would
    give Plus away for free. They answer 404 without it; Phase 11 checks it's unset.
22. **Widget ticks wait for the app.** A tick made with the app closed reaches the server (and
    other devices) only the next time PETTO opens; a server push for that activity can still
    arrive before then, and the last action to reach the server wins (Phase 14).
23. **Widget redraws are the system's call.** iOS redraws at the snapshot's entry times within its
    budget; Android's alarm is inexact in Doze, so "what's next" can lag a few minutes. The picker's
    names on Android follow the phone's language, not the app's.

## Future-proofing

Likely in v2. Don't build them, but don't paint into a corner:

- **Household sharing** — `pets.user_id` → a `pet_members` join table is the biggest v2
  migration. Keep ownership checks in one server-side helper.
- **Real payments** — built as a mock (Phase 13); a provider plugs in by one adapter and one
  webhook (`docs/billing.md`).
- **Multi-device sync** — server is already the source of truth.
- **More assistant actions** — the offer-then-confirm card pattern extends without rework.
