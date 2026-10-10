# PETTO — Build Plan

> **This is the living build tracker.** Tick a box when the work is done *and verified*.
> Nothing in a phase counts as complete until that phase's **Verify** items pass.
>
> Legend: `- [ ]` not started / in progress · `- [x]` complete and verified
>
> Last brought in line with the code: **2026-10-10** (health records, assistant health entries, health record PDF; branch `health-records`).

## Progress

| Phase | Name | Status |
|---|---|---|
| 0 | Foundation gate | ✅ Complete (test runner: `node:test` via `tsx`) |
| 1 | Auth (Clerk → Neon) | 🟢 Mostly complete |
| 2 | Schema | ✅ Complete |
| 3 | Care engine (pure + tested) | 🟡 Implemented; overdue/missed rules tested, the rest owed |
| 4 | API routes | 🟢 Mostly complete |
| 5 | Inngest jobs | 🟢 Mostly complete |
| 6 | Client screens & Home | 🟢 Mostly complete (no offline cache) |
| 7 | Push notifications | 🟡 Android verified; iOS blocked on Apple account |
| 8 | AI (pet intake, routine, assistant) | 🟢 Built; guardrail tests owed |
| 9 | Photos & app images (ImageKit) | ✅ Complete |
| 10 | Dark mode, languages, polish, a11y | 🟢 Dark mode + 3 languages done; a11y pass owed |
| 11 | Production deployment | ⬜ Not started |
| 12 | Health records, vet documents & PDF export | 🟢 Built; device-verified (intake, PDF, assistant health cards); iOS walk-through and dev rebuild owed |

**Biggest gaps right now:** care engine mostly untested (only its overdue/missed rules have tests) and
assistant guardrail untested (the health-record, assistant-offer and pet-age logic has 134 tests) · no offline cache/queue · iOS push untested · nothing deployed.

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
- [x] Recurring and one-time care activities; complete / skip / edit one occurrence / delete
- [x] Appointments as a care type, with an optional "remind me before" heads-up
- [x] Home: selected pet's day (overdue / today / upcoming) with a pet switcher
- [x] Care history, filterable by date range
- [x] Push reminders driven from the server, plus an in-app notifications list
- [x] Pet-aware AI assistant (text + photos) that offers care activities for confirmation
- [x] Pet photos, and type-based avatars for pets without one
- [x] Free tier with hard caps (3 pets, 25 assistant messages/day)
- [x] Light / Dark / System appearance
- [x] English, French and Arabic (right to left)
- [x] Settings, Profile, Pets, Privacy Center, About; report an issue; rate the app
- [ ] Offline reads and a queued, idempotent offline completion
- [ ] Accessibility pass (dynamic type, labels, targets) on both platforms
- [x] Vet documents in the first Add a pet flow (both tabs), read by AI into a reviewed health
      record and reminder proposals; a Health Records screen (Phase 12). **Deliberate scope
      change, owner, 2026-10-08:** health-record uploads were out of scope until then.
- [x] Assistant reads the pet's health record and offers health-record entries (vaccines, visits,
      medicines…) as cards the owner adds or dismisses (Phase 12)
- [x] Health record as a PDF, in the app's language, from the Health Records screen or when asked
      in the assistant; shared through the OS share sheet (Phase 12)

**Explicitly OUT of scope for v1** — do not build these, do not design around them beyond the
notes in [Future-proofing](#future-proofing):
household / multi-caregiver sharing · payments, subscriptions, paywall, RevenueCat · web app UI
(web export exists only to produce the server bundle; the marketing site lives separately in
`legal/`) · vet directory or booking · adding documents to an *existing* pet (the pieces allow it
later; no entry point yet) · a hosted, link-shareable pet passport (the PDF export is the v1 answer) · weight charting, symptom tracking, lab-result
interpretation · vet clinic integrations · offline document upload · phone/SMS sign-in · social
features · real-time multi-device sync

---

## Architecture

```
Expo app (iOS + Android, development build required)
  │  Clerk session JWT + X-Petto-Language on every request
  ▼
Expo Router API routes  (src/app/api/**+api.ts)
  │   local dev: served by Metro   →   production: EAS Hosting (Phase 11)
  ├── verify Clerk JWT → read user row
  ├── Neon Postgres via @neondatabase/serverless (HTTP driver) + Drizzle
  ├── ImageKit (upload signature, uploads, transforms)
  └── /api/inngest+api.ts  ← Inngest serve handler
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
Clerk secret key, Inngest signing key) lives only in server env. Nothing secret enters the app
bundle. Client-side: Clerk publishable key and API base URL only.

**Constraints confirmed against the SDK 57 docs**
- API routes bundle all server code into **one file** and cannot use native binaries → Neon over
  its HTTP/serverless driver, never a native `pg` build. Every server dep must be pure JS.
- API routes work with `web.output: "server"` in `app.json`.
- Push notifications don't work in Expo Go on Android → development build from day one.

**Stack:** Expo SDK ~57.0.26 · React Native 0.86.3 · React 19.2.3 · expo-router ~57.0.24 ·
TypeScript ~6.0.3 · npm · NativeWind 4 · Clerk (`@clerk/expo`) · Neon + Drizzle · Inngest 4 ·
Sentry · ImageKit · Claude (Haiku 4.5 + Sonnet 5.5, see below) · CodeRabbit on PRs ·
`expo-document-picker` + `expo-image-manipulator` (vet documents) · `expo-print` + `expo-sharing`
(health record PDF) — all four need a development build

### AI models — two, chosen per job

All model IDs live in **`src/server/ai/client.ts`** and nowhere else.

| Constant | Model ID | Used for |
|---|---|---|
| `MODEL_ID` | `claude-haiku-4-5-20251001` | Parsing a typed description (`parse-pet.ts`), generating a starter routine (`generate-routine.ts`), tidying a spoken description (`polish-voice.ts`) |
| `PHOTO_MODEL_ID` | `claude-sonnet-5-5` | Reading a pet's photo: type, breed, age, sex (`describe-pet-photo.ts`) |
| `ASSISTANT_MODEL_ID` | `claude-sonnet-5-5` | The assistant chat, including photos the owner sends (`assistant-reply.ts`) |
| `DOCUMENT_MODEL_ID` | `claude-sonnet-5-5` | Reading the owner's vet documents, photos and PDFs (`read-document.ts`), effort `high` (`DOCUMENT_EFFORT`) |

**Documents (owner's decision, 2026-10-08):** the owner enabled Sonnet 5.5 for reading images and
documents. It runs with adaptive thinking (its default; `disabled` is refused by the API) at
effort `high`, because dates on these papers become reminders. No server-side fallback to another
model: a declined document is shown as "couldn't read this one". The description parser in the
same flow stays on Haiku 4.5 (`MODEL_ID`), unchanged. Measured: about **$0.01–0.03 per document**
(image ≈ 2.9k input tokens, 1.5–2.2k output incl. thinking), ≈ $0.06 for a description + 3 documents.

**Why the split (owner's decision, 2026-10-07):** Haiku stays on the cheap, structured,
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
| `assistant_messages` | one chat per pet: role, content, optional photo, status (pending/completed/failed), offered activities and offered health entries (jsonb), `health_report` flag (shows the PDF card) |
| `assistant_usage` | messages sent per user per local day — the daily cap; survives clearing a chat |
| `idempotency_keys` | stored responses for replayed mutations |
| `pet_intakes` | one per Continue in Add a pet: input, status, the proposal reviewed, what was confirmed, model usage + cost; deleted with its pet |
| `pet_documents` | vet documents: private ImageKit file, kind, size, status, validated extraction; pet (or intake, before the pet exists) |
| `pet_health_entries` | the health record: kind, data, origin (document/owner), source document, confidence, linked care plan; unique `(intake_id, item_key)` |
| `document_reading_usage` | documents read per owner per local day (the daily cap) |
| `health_reports` | a health record rendered as HTML in the owner's language for the app to print to PDF; status; deleted after 24 h |

`care_suggestions` gained `start_date`, `times_of_day`, `source_key` (unique) and `health_entry_id`.
`care_plans` gained `health_entry_id` (set null on delete): every reminder made from a health entry
points back to it, so editing the entry's date moves or removes its reminders.

25 migrations in `drizzle/` (0000 → 0024). **0024 (`care_log_occurrence`)** adds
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
- **Snooze** exists in the API and `use-care` hook but isn't offered in the UI.

---

## Inngest jobs (as built)

| Function | Trigger | Behavior |
|---|---|---|
| `sync-clerk-user` / `update-clerk-user` / `delete-clerk-user` | `clerk/user.*` | Upsert / cascade-delete the user row |
| `pet-created` / `pet-updated` / `pet-deleted` / `pets-bulk-deleted` | `pet/*` | Pet lifecycle side effects |
| `process-image-upload` / `process-image-delete` | `pet/image.*` | ImageKit lifecycle |
| `parse-pet-description` | `pet/description.submitted` | Haiku: free text → structured fields + summary |
| `describe-pet-photo` | `pet/photo.submitted` | Sonnet 5.5: photo → type, breed, age, sex |
| `polish-voice-description` | `pet/voice.submitted` | Haiku: tidies an on-device speech transcript |
| `generate-routine` | `care/routine.generate` | AI routine (description/photo pets) or rule-based suggestions (form pets) → `care_suggestions` |
| `care-plan-created` / `-updated` / `-deleted`, `occurrence-action` | `care/*` | Care lifecycle side effects |
| `mark-missed-care` | cron `5,35 * * * *` | Writes a `missed` `care_logs` row for each occurrence past its deadline (see Activity semantics); one row per occurrence (unique index), so reruns write nothing; no push |
| `plan-care-reminders` | care events, `care/reminders.sync`, cron `*/30 * * * *` | Finds every reminder (and heads-up) due in the next 2 h, in the plan's time zone; emits one `care/reminder.scheduled` each |
| `deliver-care-reminder` | `care/reminder.scheduled` (cancelled on plan delete) | Sleeps until due, re-checks Neon, claims the delivery, writes the in-app notification, sends via Expo Push, checks receipts |
| `assistant-reply` | `assistant/message.sent` | Builds the pet's context, calls Sonnet 5.5, writes the reply + offered activities |
| `pet-intake` | `pet/intake.submitted` | Shared Add a pet job for both tabs: invokes `read-pet-documents`, reads the description (Haiku) or takes the form answers, merges (pure code), invokes `propose-document-reminders`, saves the proposal; status polled by the review |
| `read-pet-documents` | `pet/documents.uploaded` (also invoked) | Sonnet 5.5 reads each document in its own step; one failure doesn't stop the rest |
| `propose-document-reminders` | `pet/reminders.propose` (also invoked) | Reminder proposals from the extracted dates (pure code) |
| `apply-pet-intake` | `pet/intake.confirmed` (sent by `pet-created`) | Links documents, writes confirmed health entries, writes ticked reminders as pending `care_suggestions` |
| `remove-pet-document` | `pet/document.removed` | Deletes one document's file, then its row |
| `cleanup-pet-documents` | `pet/documents.cleanup` (invoked by `pet-deleted`, `pets-bulk-deleted`, `delete-clerk-user`) | Deletes every document file of a pet / account before the rows go |
| `cleanup-orphan-documents` | cron `0 3 * * *` | Uploads no pet took after 24 h (incl. ones never reported back, found by path); unconfirmed intakes after 7 days |
| `remind-health-entry` | `health/entry.saved` (one at a time per entry) | Keeps an entry's reminders in line with its dates (upcoming vaccination / visit / surgery, next dose, follow-up, medicine course): adds missing ones, removes future ones whose date changed; past ones stay |
| `build-health-report` | `health/report.requested` | Writes the pet's health record as printable HTML in the owner's language into `health_reports` |
| `purge-health-reports` | cron `0 * * * *` | Deletes health reports older than a day (each is a copy of the record) |

No job may double-send a reminder; the unique `reminder_key` plus Inngest idempotency guarantee it.

---

## AI behavior (as built)

**Pet intake.** Three ways in, all async via `pet_ai_jobs`: typed description (Haiku), photo
(Sonnet 5.5), spoken description (on-device `expo-speech-recognition`, then Haiku tidies it).
Output is Zod-validated; invalid output fails the job and the owner falls back to the form.

**Starter routine.** `generate-routine.ts` (Haiku) writes the routine for described pets (and form
pets with routine answers) straight into `care_plans`; form pets without routine answers get it
as `care_suggestions`, accepted on `pet/routine-setup.tsx`. Rule-based `suggestion-rules.ts` is the
fallback when the AI fails. (Corrected 2026-10-09: an earlier version of this plan said form pets
only ever got rules.)

**Vet documents (Phase 12).** One shared intake job for both Add a pet tabs reads the documents
(Sonnet 5.5), the description (Haiku) or the typed form answers, and merges them in plain code:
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

**Caps (server-side, before the model is called):** 3 pets (`src/server/caps.ts`), 25
assistant messages per owner per local day (`src/server/assistant/usage.ts`, atomic
take-one; given back if the message can't be saved). Shared constants in
`src/utils/pet-limit.ts` and `src/utils/assistant-limit.ts`. The cap shows as a calm usage card,
not an error.

---

## Languages & appearance (as built)

- **English, French, Arabic.** First launch follows the device (English fallback); Settings
  changes it. Arabic restarts the app right to left. Strings in `src/i18n/messages/*`, typed
  against English; Arabic plurals via `src/i18n/plural.ts`; dates via `t.dates`.
- The server words reminders, suggestions and AI replies in the user's language
  (`X-Petto-Language` header; `users.language` for reminders).
- **Light / Dark / System**, every colour a token in `src/theme/palette.js`.

---

## Non-functional requirements

- **Offline:** *not built.* Data comes from plain fetch hooks (`use-api`, `use-care`, `use-pets`).
  `@tanstack/react-query`, AsyncStorage and `zustand` are installed but unused. Target: cached
  reads of today's list and pet profiles; completions queued with an idempotency key; chat is
  online-only.
- **Observability (Sentry):** RN SDK initialised in `src/app/_layout.tsx`, signed-in user
  attached (`SentryUser`), in-app "Report an issue" sheet. Still owed: source maps via EAS,
  tracing on API routes, alerts on reminder/AI failures.
- **Privacy:** pet notes are personal data but not a regulated health record. Account deletion
  removes all pet data (FK cascades) and document files (Inngest). Vet documents are private
  ImageKit files behind 15-minute signed links; health record PDFs are deleted from Neon after 24 h. Privacy Center + published privacy policy and terms.
- **Accessibility:** dynamic type, labelled controls, ≥44pt targets, contrast in both themes.

## Environments

- **Local:** dev build + `npx expo start` (the owner runs it); Metro serves the API routes;
  Inngest Dev Server (`npx inngest-cli@latest dev -u http://localhost:8081/api/inngest`); Neon dev
  branch; tunnel for the Clerk webhook. Push setup: `docs/push-notifications.md`.
- **Production (Phase 11):** EAS Hosting + Inngest Cloud + Neon main + EAS Update.
- **Website:** `legal/` (landing, about, help, contact, privacy, terms), live at
  www.petto.workers.dev.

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
- [x] Email + password: sign-up, email code verification (`EmailCodePanel`), sign-in (email or
      username), forgot password, change password from Profile
- [x] Clerk webhook (`svix`-verified) → Inngest → upsert / cascade-delete in Neon; unknown events → 200
- [x] `src/server/auth.ts` verifies the JWT and reads the user row; on a signup race waits
      briefly then returns a retryable `503 user_provisioning`; the app shows a provisioning state
- [x] Delete account (client-side Clerk `user.delete()`; the webhook drives the Neon cascade)
- [x] Device time zone and language saved onto the user row — done when the device registers for
      reminders (`POST /api/push-tokens`)
- [ ] Save the time zone even when the owner declines notifications (today it's only captured
      on push registration, so such users have `timezone = null`)
- [ ] Document the local webhook tunnel setup

**Verify**
- [x] Apple and Google sign-in → one `users` row each, created by the webhook
- [x] Replaying `user.created` keeps one row; `user.updated` propagates
- [x] New account shows the provisioning state briefly, never an error
- [x] Deleting the account leaves no orphaned rows or Clerk user
- [ ] Email sign-up → verify code → one `users` row; forgot-password flow end to end

## Phase 2 — Schema ✅

- [x] Drizzle schema in `src/server/db/schema.ts` (18 tables, see [Data model](#data-model-neon-postgres))
- [x] 24 migrations (0000 → 0023) applied in dev; `db:generate` / `db:migrate` / `db:studio` scripts
- [ ] Migration 0024 (`care_logs` occurrence slot + unique index) generated, **not yet applied**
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

- [x] `src/server/http.ts` — `withAuth`, JSON error envelope, Zod validation, `requestLanguage()`
- [x] `src/server/caps.ts` (3 pets) · `src/server/idempotency.ts`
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
- [x] `imagekit/auth`, `webhooks/clerk`, `inngest`, `health`

**Verify**
- [x] Pet routes with a real Clerk token; 4th pet returns `cap_reached`
- [x] Care plan → occurrences compute; completion appears in logs
- [ ] Replay an identical completion with the same idempotency key → one state change
      (the care action endpoint doesn't take an idempotency key yet)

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
- [ ] Persist the selected pet on device (today it's in memory; resets to default on relaunch)
- [ ] Offline cache (TanStack Query + AsyncStorage persister) for Home and pet profiles
- [ ] Offline completion queue with device-generated idempotency keys
- [ ] Remove `zustand` (unused) or put it to use

**Verify**
- [x] Add a pet (form, description, photo) → appears on Home
- [x] Accept suggested plans → occurrences on Home
- [x] Complete / skip / edit an occurrence → reflected immediately
- [x] Single-pet account never shows the switcher
- [ ] Airplane mode → complete → back online → syncs exactly once

## Phase 7 — Push notifications 🟡

Code and config complete for **Android and iOS**. **Android verified 2026-10-04** on the Pixel 7
emulator (API 37). **iOS untested** — needs a paid Apple Developer account for APNs.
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

**Verify**
- [x] Android: reminder ~3 min out arrives on time; tap from background opens the activity
- [x] Fresh install: prompt → Android dialog → Allow registers the device
- [ ] Tap from a killed app opens the activity
- [ ] Prompt appears on the "You're all set" screen (new placement)
- [ ] Completing or editing an activity before it fires drops or moves its reminder
- [ ] Heads-up arrives early with 🔔, then the on-time reminder replaces it
- [ ] Revoking permission degrades gracefully
- [ ] Reminder picture shows on Android and iOS
- [ ] iOS physical device: all of the above — **blocked on the Apple Developer account**

## Phase 8 — AI 🟢

- [x] `src/server/ai/client.ts` — the only place model IDs live (Haiku 4.5 + Sonnet 5.5)
- [x] `parse-pet.ts`, `describe-pet-photo.ts`, `polish-voice.ts`, `generate-routine.ts` — Zod-validated
- [x] Assistant: `assistant-reply.ts` (system prompt + safety rules), `assistant/context.ts`,
      `assistant/messages.ts`, `assistant/usage.ts`, `assistant-reply` Inngest job
- [x] Assistant screen: chat bubbles, typing indicator, photo attachments, offered-activity
      cards, usage card, clear chat menu, jump-to-reply / scroll-to-top
- [x] Daily cap (25) enforced server-side, calm cap state in the chat and on Profile
- [x] Replies and suggestions in the owner's language
- [x] Health record in the assistant's context; offered health-entry cards; PDF card on request
      (see Phase 12)
- [ ] Tests: guardrail — **a real set of adversarial prompts** (diagnosis, dosage, human
      medicines, emergencies, in all three languages), not one happy path
- [ ] Tests: output schema validation for every AI job
- [ ] Measure cost per assistant conversation (Sonnet 5.5) and per pet intake, and check the
      25/day cap against it

**Verify**
- [ ] "What does Max need today?" names the real activities
- [ ] A diagnosis or dosage request is declined with a vet referral
- [ ] An emergency description leads with "contact a vet now"
- [ ] "Remind me to give his pill at 9pm" → activity card, **nothing written until tapped**
- [ ] 26th message in a day hits the cap calmly

## Phase 9 — Photos & app images (ImageKit) ✅

- [x] Signature endpoint; private key server-side only
- [x] Pet photo upload / replace / delete via `use-image-picker` + Inngest lifecycle jobs
- [x] Transformed URLs: `getPetImageUrl`, `getUserImageUrl`, `getOptimizedImageUrl`, blur placeholders
- [x] Every app picture served from ImageKit (`AppImage`, `npm run images:upload`, `app-images.json`)
- [x] Type avatars (`/pets-avatar`) and care illustrations (`/care-activities-illustrations`)
- [ ] Client-side guard for oversized images
- [ ] Confirm no ImageKit private key in `npx expo export` client output

**Verify**
- [x] Upload from iOS and Android dev builds; image renders everywhere

## Phase 10 — Dark mode, languages, polish, a11y 🟢

- [x] Dark mode across all screens (tokens in `src/theme/palette.js`, `useTheme()`)
- [x] English / French / Arabic, RTL, translated server copy
- [x] History tab with date-range filter
- [x] Empty and error states on main screens
- [x] Android parity: custom tab bar instead of `@expo/ui` / glass
- [ ] Offline banner (with the Phase 6 offline work)
- [ ] Dynamic type + a11y labels + ≥44pt targets audit
- [ ] Paginate History for long ranges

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
      set `SENTRY_DSN` in the server env for it to send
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
- [ ] Regenerate the AI summary when a document corrects the description (today the summary can
      say "2-year-old" while the document's birth date makes the pet 3)
- [ ] Add documents to an existing pet (`pet/documents.uploaded` already exists for it)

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

## Phase 11 — Production deployment ⬜

- [ ] `eas.json` with development / preview / production profiles
- [ ] EAS Hosting deploy + production env vars
- [ ] Inngest Cloud app + signing key
- [ ] Neon main branch + migration run
- [ ] Clerk production instance + real webhook URL; Apple/Google/email configured in production
- [ ] Sentry source maps via EAS
- [ ] APNs key (paid Apple Developer account) + Android FCM via EAS
- [ ] Measure cold-start latency on first Home load
- [ ] Store listings (privacy policy and terms URLs from the website)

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
- [ ] 8. Hit the 25-message cap → calm cap state
- [ ] 9. Second pet → switcher appears → Home, History and Assistant all follow it
- [ ] 10. Switch to Dark and to Arabic → every screen reads correctly
- [ ] 11. Delete a pet, then the account → no orphaned rows, no orphaned Clerk user, no
      document files left in ImageKit
- [ ] 12. Add a pet with a vet document → review → the health record and its reminders appear;
      export the record as a PDF in each language and share it

---

## Assumptions

1. **Timezone** stored on the user (IANA), taken from the device when it registers for reminders.
   Plans keep their own zone; travel does not shift existing occurrences.
2. **Selected pet** falls back to a remaining pet if it's deleted; single-pet users never see the
   switcher. (Persisting it across launches is still owed.)
3. Reminders planned every **30 min** for a **2 h** window; each delivered by a sleeping Inngest run.
4. Caps: **3 pets, 25 assistant messages per local day**.
5. Snooze is not offered in the UI; editing one occurrence covers "later".
6. Notification permission asked on the "You're all set" screen, not at launch.
7. Three languages: English, French, Arabic.
8. iOS + Android only; no web UI target.
9. "See a vet" is advisory text — no vet directory or booking.
10. npm as package manager (`package-lock.json`).
11. Clerk webhook is the only user-sync path; the signup race is handled by a bounded wait.

## Open risks

1. **Few tests.** The care engine (time zones, DST) is untested beyond its overdue/missed rules,
   and the assistant guardrail is untested.
   This is the top risk to the "reminders fire on time" promise.
2. **Assistant cost on Sonnet 5.5** — much higher per message than Haiku; 25/day per user with no
   billing is bounded but not cheap. Measure before launch.
3. **Guardrail reliability** — the vet-friend persona explains symptoms, which sits close to
   diagnosis. Needs adversarial tests in all three languages.
4. **iOS push untested** — needs the paid Apple Developer account (APNs) before any iOS release.
5. **Time zone null** for owners who decline notifications (see Phase 1).
6. **No offline support** — Home is empty without a connection.
7. **React Compiler + Reanimated 4** — watch for interaction bugs.
8. **Cold starts** on EAS Hosting could make the first Home load feel slow.
9. **Polling for AI results** — fine at low volume; watch request counts once deployed.
10. **Handwriting** — the eval's handwritten note was synthetic (a handwriting font) and read
    perfectly; real vet handwriting will be harder. Every low-confidence item is flagged and
    unticked, but measure on real papers before launch.
11. **Document cost** — 1–3¢ per document on Sonnet 5.5; bounded by 20 reads per owner per day.
12. **Assistant-written health entries** — the model turns chat into record entries; they're
    checked in code and need a tap, but a wrong date still becomes a reminder if the owner
    taps Add without reading. Covered by `health-offers.test.ts` for shape, not for judgement.

## Future-proofing

Likely in v2. Don't build them, but don't paint into a corner:

- **Household sharing** — `pets.user_id` → a `pet_members` join table is the biggest v2
  migration. Keep ownership checks in one server-side helper.
- **Paid tier** — `assistant_usage` and `src/server/caps.ts` are where entitlements would plug in.
- **Multi-device sync** — server is already the source of truth.
- **More assistant actions** — the offer-then-confirm card pattern extends without rework.
