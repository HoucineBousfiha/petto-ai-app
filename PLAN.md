# PETTO — Build Plan

> **This is the living build tracker.** Tick a box when the work is done *and verified*.
> Nothing in a phase counts as complete until that phase's **Verify** items pass.
>
> Legend: `- [ ]` not started / in progress · `- [x]` complete and verified

## Progress

| Phase | Name | Status |
|---|---|---|
| 0 | Foundation gate | ✅ Complete |
| 1 | Auth (Clerk → Neon) | 🟡 In progress |
| 2 | Schema | 🟢 Mostly complete |
| 3 | Task engine (pure + tested) | 🟡 In progress (impl, no tests) |
| 4 | API routes: pets & tasks | 🟢 Mostly complete |
| 5 | Inngest jobs (Dev Server) | 🟢 Mostly complete |
| 6 | Client data layer & Home | 🟡 In progress |
| 7 | Push notifications | 🟡 Android: delivery + tap verified on emulator; iOS blocked on Apple account |
| 8 | AI (summary + assistant) | 🟡 In progress |
| 9 | Photos (ImageKit) | 🟢 Mostly complete |
| 10 | History tab, polish, a11y | ⬜ Not started |
| 11 | Production deployment | ⬜ Not started |

---

## Context

PETTO answers one question: **what does my pet need today.** Pet owners carry the daily mental
load of feeding, walks, medication, vet visits and grooming in their heads. PETTO holds that
load instead: one calm screen showing the selected pet's care as a checklist plus what's coming
up, reminders that reach the lock screen, a timeline of what's already been done, and an AI
assistant that knows the specific pet it's talking about — while never acting as a veterinarian.

The repo started as a bare Expo SDK 57 starter, so this is greenfield. Every decision below was
chosen deliberately in a requirements interview; remaining guesses are labelled in
[Assumptions](#assumptions).

**Outcome we're building toward:** a shippable iOS + Android v1 where the daily care loop is
reliable enough to trust with a pet's medication.

**The thing that must be excellent:** the care list is correct and complete, and its reminders
fire on time. A missed medication reminder is the failure that loses trust permanently.

---

## Scope

**In scope for v1**
- [x] Apple + Google sign-in
- [ ] Add a pet by plain-language description or short form
- [ ] AI-written pet summary + AI-proposed starter care schedule (user confirms)
- [ ] Recurring and one-time care tasks; complete / snooze / reschedule
- [ ] Appointments (vet, grooming) as typed tasks with a location and earlier reminder
- [ ] Home: selected pet's today + upcoming, with a pet switcher
- [ ] Care history timeline
- [ ] Push reminders driven from the server
- [ ] Pet-aware AI assistant that proposes actions for confirmation
- [ ] Pet photos
- [ ] Free tier with hard usage caps

**Explicitly OUT of scope for v1** — do not build these, do not design around them beyond the
notes in [Future-proofing](#future-proofing):
household / multi-caregiver sharing · payments, subscriptions, paywall, RevenueCat · web app UI
(web export exists only to produce the server bundle) · vet directory or booking · health-record
uploads, weight charting, symptom tracking · email or phone sign-in · social features ·
real-time multi-device sync · i18n (English only)

---

## Architecture

```
Expo app (iOS + Android, development build required)
  │  Clerk session JWT on every request
  ▼
Expo Router API routes  (src/app/api/**+api.ts)
  │   local dev: served by Metro   →   production: EAS Hosting (Phase 11)
  ├── verify Clerk JWT → read user row
  ├── Neon Postgres via @neondatabase/serverless (HTTP driver)
  ├── Claude API (server-side key only)
  ├── ImageKit upload-signature endpoint
  └── /api/inngest+api.ts  ← Inngest serve handler
          ▲
     Inngest Dev Server locally  →  Inngest Cloud in production

Clerk  ──webhook──▶  /api/webhooks/clerk  ──▶  users table in Neon
```

**Non-negotiable:** every secret (Neon connection string, Claude key, ImageKit private key,
Clerk secret key, Inngest signing key) lives only in server env. Nothing secret enters the app
bundle. Client-side: Clerk publishable key and API base URL only.

**Constraints confirmed against the SDK 57 docs**
- API routes bundle all server code into **one file** and cannot use native binaries → Neon over
  its HTTP/serverless driver, never a native `pg` build. Every server dep must be pure JS.
- API routes on SDK 57 work with `web.output: "server"` (confirmed in practice; the `{ apiRoutes:
  true }` plugin option was not required). Currently set in `app.json`.
- Push notifications don't work in Expo Go on Android → development build from day one.

**Stack (fixed, nothing swapped):** Expo SDK ~57.0.25 · React Native 0.86.3 · React 19.2.3 ·
expo-router ~57.0.23 · TypeScript ~6.0.3 · npm · Clerk · Neon Postgres · Inngest · Sentry ·
ImageKit · **Claude Haiku 4.5** · CodeRabbit on PRs

### AI model — Claude Haiku 4.5 (the app's only model)

**Model ID: `claude-haiku-4-5`** — used for *both* AI paths: the pet profile summary and the
assistant chat. One model, one code path, one cost profile.

| | |
|---|---|
| Model ID | `claude-haiku-4-5` (never date-suffixed) |
| Context window | 200K tokens |
| Pricing | $1.00 / 1M input · $5.00 / 1M output |
| Thinking | `thinking: {type: "enabled", budget_tokens: N}` — `budget_tokens` must be < `max_tokens`, min 1024. **Adaptive thinking is not supported.** |
| `output_config.effort` | **Not supported — errors on Haiku 4.5.** Do not send it. |
| Tool use | Supported (needed for the proposal tools and the structured summary) |
| Streaming | Supported |

**Why this is a real choice, not a default:** Haiku 4.5 is the cheapest current Claude model,
which is what makes a free tier with no billing provider viable. The tradeoff is capability —
the assistant's answers will be less nuanced than a larger model's, and **the never-diagnose
guardrail needs firmer testing here** because a smaller model holds a nuanced safety
instruction less reliably. Budget real effort for the guardrail tests in Phase 8.

**Upgrade path if assistant quality disappoints:** switching the chat path to Claude Sonnet 5
(`claude-sonnet-5`, 1M context, $2/$10 per MTok) is a one-line model-ID change *plus* two API
differences — Sonnet 5 uses `thinking: {type: "adaptive"}` instead of `budget_tokens`, and it
*does* accept `output_config.effort`. Keep the model ID and thinking config in one module
(`src/server/ai/client.ts`) so this stays a one-file change.

> 🔒 **The model is a locked decision.** Do not change the model the app uses — not to a larger
> one for quality, not to a cheaper one for cost — without asking for and receiving explicit
> confirmation first. If Phase 8 testing suggests Haiku 4.5 isn't holding the guardrail or
> answering well enough, raise it and ask; don't swap it.

---

## Navigation — four tabs

The **selected pet is global, persisted app state**; Home, History and Assistant all follow it.

```
src/app/(tabs)/_layout.tsx     Native tabs via NativeTabs (expo-router/unstable-native-tabs) ✅
src/app/(tabs)/index.tsx       Home — selected pet: today, upcoming, pet switcher             ✅ (static data)
src/app/(tabs)/history.tsx     Care timeline for the selected pet                              🟡 (shell, wired to logs)
src/app/(tabs)/assistant.tsx   AI chat, scoped to the selected pet                             ⬜ (placeholder)
src/app/profile.tsx            Account; lists all pets; delete pet, delete account             ✅ (moved out of tabs)
src/app/index.tsx              Auth — Apple + Google SSO                                        ✅
src/app/pet/new.tsx            Add pet (plain language or form)                                 ✅
src/app/pet/review.tsx         Review AI-parsed or manual fields, confirm & create              ✅
src/app/pet/[id].tsx           View pet profile, delete pet                                    ✅
src/app/pet/edit.tsx           Edit pet (takes id via search params)                             ✅
src/app/pet/routine-setup.tsx  Review AI-generated / manual care suggestions, accept into plans ✅ (new)
src/app/care/add.tsx           Add care activity (replaces task/new.tsx) — one-off or recurring ✅ (new)
src/app/task/[id].tsx          Task detail: complete, snooze, reschedule                       ⬜ (actions live inline on Home instead)
```

**Reusable components** built in `src/components/`:
`BottomSheet`, `FormRow`, `PrimaryButton`, `TabSwitcher`, `AddPetSheet`, `AddCareSheet`,
`CareActivitySkeleton`, `DatePickerSheet`, `MenuSheet`, `ImageSourceSheet`,
`ImageWithSkeleton`, `UploadProgressOverlay`, `ScreenBackground`, `TabTransitionView`

**Additional screens** (not in original plan):
```
src/app/onboarding.tsx         First-launch onboarding carousel                                ✅
src/app/pet/done.tsx           Pet creation success screen with care task preview               ✅
```

**Additional hooks:**
`useOnboarding` (SecureStore-backed, tracks onboarding completion per user),
`useActivePet` (global selected-pet context), `useCare` (fetch/mutate occurrences, logs, plans,
suggestions), `useImagePicker`

---

## Data model (Neon Postgres)

| Table | Purpose | Key fields |
|---|---|---|
| `users` | one row per Clerk user | `clerk_user_id` unique, `timezone` (IANA, required), `email`, `deleted_at` |
| `pets` | pet profile | `user_id`→users cascade, `name` required, `species`, `breed`, `birthdate`, `sex`, `weight_kg`, `photo_file_id`, `photo_url`, `notes`, `ai_summary`, `archived_at` |
| `care_plans` | the recurrence **rule** | `pet_id`, `type`, `title`, `freq` (none/daily/weekly/monthly), `interval`, `byweekday[]`, `times_of_day[]`, `reminder_lead_minutes`, `start_date`, `end_date`, `active`, `origin` (user/ai_suggested) |
| `task_occurrences` | concrete **materialized** rows | `pet_id`, `care_plan_id` (null for one-offs), `type`, `title`, `due_at` timestamptz, `due_local_date`, `status`, `completed_at`, `snoozed_until`, `reminder_sent_at`, `location`, **unique(`care_plan_id`,`due_at`)** |
| `push_tokens` | device targets | `user_id`, `token` (Expo push token) unique, `platform`, `device_name`, `timezone`, `last_seen_at`; rows deleted on `DeviceNotRegistered` |
| `care_reminder_deliveries` | one row per reminder push | `reminder_key` unique (at-most-once guard), `plan_id`, occurrence slot, `due_at`, `remind_at`, `status` (sending/sent/failed/no_devices), title/body, Expo tickets + receipts |
| `ai_conversations` / `ai_messages` | chat history | `pet_id`, `role`, `content`, `proposals` jsonb, `model`, token counts |
| `usage_daily` | cap enforcement | unique(`user_id`,`day`), `ai_messages`, `tokens_in`, `tokens_out` |
| `idempotency_keys` | offline sync safety | `key` pk, `user_id`, `endpoint`, stored response |

`type` enum drives icon, copy and default reminder lead:
`feeding · walk · medication · appointment · grooming · other`.
Appointments are occurrences with a `location` and a longer default lead (24h vs 0m).

**Source of truth: Neon, always.** The client holds a cache, never an authority.

### Task semantics
- **Complete** → `status=done`, `completed_at`; appears in history.
- **Snooze** → fixed offsets (15m / 1h / 3h / tomorrow); mutates that occurrence only.
- **Reschedule** → pick a datetime; mutates that occurrence only, never the plan.
- **Overdue** → `pending` and past due shows in a distinct Overdue group; after **48h** the
  sweeper sets `status=missed` and it leaves Home for history.
- **Editing a care plan** → delete future `pending` occurrences for that plan, regenerate.

---

## Inngest jobs

| Job | Trigger | Behavior |
|---|---|---|
| `generate-occurrences` | daily cron | Maintain a **30-day horizon** for every active care plan. Idempotent via `unique(care_plan_id, due_at)`. Fan-out per pet. |
| `dispatch-reminders` | cron every 5 min | `pending` where `due_at − reminder_lead ≤ now` and `reminder_sent_at is null` → Expo Push API → stamp `reminder_sent_at`. Disable tokens on `DeviceNotRegistered`. **Built as** `plan-care-reminders` (care-plan/occurrence events + 30-min cron → one `care/reminder.scheduled` event per reminder due in the next 2 h) and `deliver-care-reminder` (sleeps until the reminder time, re-checks Neon, sends via Expo Push → FCM/APNs). See Phase 7. |
| `sweep-overdue` | hourly cron | `pending` and `due_at < now − 48h` → `missed`. |
| `onboard-pet` | event `pet.created` | Haiku 4.5 → structured fields + summary + suggested care plans, stored as **pending suggestions**, never live rows. |
| `resync-plan` | event `care_plan.changed` | Regenerate future occurrences for that plan. |

No job may double-send a reminder or double-create an occurrence; Inngest retries plus the
unique constraints guarantee this.

---

## AI behavior

**Both paths run on `claude-haiku-4-5`.** See [AI model](#ai-model--claude-haiku-45-the-apps-only-model).

**Summary + schedule proposal** (one-shot, schema-constrained tool call): free text →
`{fields, summary, suggested_plans[]}`, rendered as editable checkboxes. Invalid output is
discarded and the user falls back to the form.

**Assistant:** the server assembles context per message — pet profile, active care plans,
today's occurrences, last 7 days of care. Proposal tools (`propose_care_plan`,
`propose_one_off_task`) return confirmation cards; **no tool call writes to the database without
a user tap.**

**Safety guardrails (non-negotiable):** never diagnose, never prescribe, never give dosages.
Symptom or emergency language triggers a clear "contact your veterinarian" response with an
urgency signal. Enforced in the system prompt and asserted in tests — and tested harder than it
would need to be on a larger model, since Haiku 4.5 holds nuanced instructions less reliably.

**Cost control:** Haiku 4.5's $1/$5 per-MTok rate is the cheapest current option, which is what
makes the free tier viable. Plus a bounded context window and caps enforced server-side *before*
the model is called. 200K context is far more than the assistant needs — context assembly should
stay well under it, not grow to fill it.

---

## Non-functional requirements

- **Offline:** today's list and pet profiles cached and readable; completions apply
  optimistically and queue with an idempotency key; AI chat is online-only.
- **Caps (free tier):** 3 pets, 20 assistant messages/day. Cap hit → calm explanatory state, not
  an error. `usage_daily` doubles as the future entitlements table.
- **Observability (Sentry):** RN SDK with the Expo plugin, source maps via EAS, tracing on API
  routes. Alert on reminder-dispatch failures, generator failures, AI errors, cap-hit spikes.
  Track task completion rate and reminder delivery rate.
- **Privacy:** pet notes are personal data but not a regulated health record; no HIPAA/GDPR
  regime assumed. Account deletion removes all pet data.
- **Accessibility:** dynamic type, labelled controls, ≥44pt targets, contrast in light and dark
  (`userInterfaceStyle: automatic` already set).

## Environments

- **Local (the default for most of the build):** `npx expo start` with a dev build; Metro serves
  the API routes; **Inngest Dev Server** (`npx inngest-cli@latest dev`) against local
  `/api/inngest`; Neon dev branch; `cloudflared` tunnel for the Clerk webhook. No cloud deploy.
- **Production (Phase 11):** EAS Hosting + Inngest Cloud + Neon main + EAS Update for JS-only
  fixes.

---

## New dependencies

Install Expo packages with `npx expo install`. Server deps must be pure JS (no native binaries)
to survive single-file bundling.

| Purpose | Package |
|---|---|
| Auth | `@clerk/clerk-expo`, `@clerk/backend`, `expo-secure-store`, `svix` |
| DB | `@neondatabase/serverless`, `drizzle-orm`, `drizzle-kit` |
| Jobs | `inngest` |
| AI | `@anthropic-ai/sdk` (model `claude-haiku-4-5`) |
| Client data | `@tanstack/react-query`, `@tanstack/query-async-storage-persister`, `@react-native-async-storage/async-storage` |
| App state | `zustand` |
| Time | `luxon` |
| Push / media | `expo-notifications`, `expo-image-picker` |
| Errors | `@sentry/react-native` |
| Tests | `jest-expo`, `jest` |

---

# Phases

Ordered so each phase is verifiable before the next depends on it.

## Phase 0 — Foundation gate ✅

**This is a gate, not setup.** It proves the architecture before any product code exists.

- [x] Read `https://docs.expo.dev/versions/v57.0.0/` + the API-routes page; confirm the SDK 57
      `apiRoutes` config key
- [x] Enable API routes in `app.json` — used `web.output: "server"` (SDK 57 supports this;
      the `{ apiRoutes: true }` plugin option was not needed)
- [x] Rename app to PETTO (`name`, `slug`, `scheme: "petto"`)
- [x] Add `.env` with all required env vars
- [x] Install all server dependencies
- [x] Create `src/app/api/health+api.ts` — returns 200 JSON. Clerk backend, Inngest, Anthropic
      and Neon are imported and used in other route files, validating bundling.
- [x] Create `src/server/` for non-route server code (routes stay thin)
- [x] Wire Sentry in `src/app/_layout.tsx`
- [ ] Add `jest-expo` + a `test` script
- [x] Create the first development build (`npx expo run:ios`, `npx expo run:android`)

**Verify**
- [x] `npx expo export --platform web` succeeds with all four SDKs imported
- [x] `/api/health` returns 200 from the dev build

> ⚠️ **If the export fails**, stop: the co-located API routes don't work and the API must become
> a separate service. This is the one finding that invalidates the architecture — far cheaper to
> learn here than in week three.

## Phase 1 — Auth (Clerk webhook → Neon) 🟡

**Clerk webhook → Neon is THE user-sync mechanism.** User rows are created by the webhook, not
lazily by request handlers.

- [x] `ClerkProvider` + SecureStore `tokenCache` in the root layout
- [x] Auth screen with Apple + Google SSO on a single page (`src/app/index.tsx`)
- [x] Native Apple sign-in configured (Clerk + `app.json`)
- [x] Native Google sign-in configured (Clerk + `app.json`)
- [x] `src/app/api/webhooks/clerk+api.ts` — `svix` signature verification against `CLERK_WEBHOOK_SIGNING_SECRET`
  - [x] `user.created` / `user.updated` → synced to Neon via Inngest
  - [x] `user.deleted` → cascade-delete user + all pet data
  - [x] unknown event types → 200 and ignore (so Clerk stops retrying)
  - [x] 4xx on bad signature, 5xx on real failure so Clerk retries
- [x] `upsertUserFromClerk()` — idempotent on `clerk_user_id`, lives in
      `src/server/inngest/functions.ts` (syncUser / updateUser) rather than a separate `users.ts`
- [x] `src/server/auth.ts` — verify JWT per request and **read** the user row; never writes. On a
      missing row (signup race) polls ~2s (3 retries × 700ms), then returns retryable `503 user_provisioning`
- [x] Client: "Setting up your account" state for `user_provisioning`, with retry button
      (in Home screen, checks `error === "provisioning"`)
- [ ] Local dev: `cloudflared tunnel --url http://localhost:8081`, register
      `<tunnel>/api/webhooks/clerk` in the Clerk **dev** instance, subscribe to the three events
- [x] `DELETE /api/account` — implemented via Clerk client-side `user?.delete()` in Profile tab;
      the webhook drives the Neon cascade. No server-side `/api/account` endpoint needed.
- [ ] Capture the device IANA timezone after sign-in and `PATCH` it onto the user row

**Verify**
- [x] Sign in with Apple and with Google on both dev builds → exactly one `users` row each,
      created **by the webhook** (confirm in Clerk's delivery log)
- [x] Replay a `user.created` delivery from the Clerk dashboard → still one row
      (upsert uses `onConflictDoUpdate`)
- [x] Change your name in Clerk → `user.updated` propagates to Neon
- [x] Brand-new account's first launch shows the provisioning state briefly, never a hard error
- [x] Delete the account → no orphaned rows, no orphaned Clerk user
      (FK cascades on `users.clerkId`, Clerk user deleted client-side)

## Phase 2 — Schema 🟢

- [x] Drizzle schema in `src/server/db/schema.ts`
      **Implemented:** `users`, `pets`, `pet_ai_jobs`, `care_plans`,
      `care_occurrence_overrides` (snooze/reschedule overrides on top of computed occurrences),
      `care_logs` (completed/missed history), `care_suggestions` (AI/manual proposals),
      `push_tokens`, `care_reminder_deliveries`, `idempotency_keys`. **Design note:** chose a **compute-from-plan +
      override-rows** model instead of fully-materialized `task_occurrences` — occurrences are
      computed from `care_plans` and modified by `care_occurrence_overrides` and `care_logs`.
      Still missing from original plan: `ai_conversations`, `ai_messages`, `usage_daily`.
- [x] Index on `(user_id)` for pets
- [x] Care indexes on care_plans and care_logs (pet_id, timestamps)
- [x] Idempotency guaranteed by compute-from-plan model + unique constraints on override rows
      (plan_id + occurrence_slot)
- [x] `drizzle.config.ts` + migrations (4 migration files in `drizzle/`)
- [ ] Neon dev branch + `db:migrate` / `db:studio` scripts documented
- [x] `src/server/db/index.ts` — Neon serverless driver + Drizzle instance

**Verify**
- [x] Migrations apply cleanly (4 migrations shipped and used in dev)
- [ ] Seed a user + pet + care plan + occurrences and query them back (manual test only so far)

## Phase 3 — Task engine (pure, heavily tested) 🟡

The highest-risk code in the project. Pure functions, no DB, no network.
Implementation landed; **test suite still owed** — this is the biggest gap in the project right now.

- [x] `src/server/care/occurrences.ts` — compute + classify occurrences from a plan + overrides +
      logs, bucket into Today / Overdue / Upcoming
- [x] `src/server/care/normalize.ts` — normalize recurrence rules and time-of-day inputs
- [x] `src/server/care/types.ts` — shared care-plan / occurrence types
- [x] `src/server/care/suggestion-rules.ts` — deterministic manual care suggestions from pet info
      (species, age, etc.) as a fallback when AI generation is skipped
- [ ] Tests: daily plan
- [ ] Tests: weekly plan with multiple `times_of_day`
- [ ] Tests: DST spring-forward day
- [ ] Tests: DST fall-back day
- [ ] Tests: plan starting mid-week
- [ ] Tests: `end_date` respected
- [ ] Tests: 48h overdue boundary exactly
- [ ] Tests: snooze pushing a task past midnight

**Verify**
- [ ] `npm test` green with no DB or network in these tests (jest-expo not wired yet)

## Phase 4 — API routes: pets & tasks 🟢

- [x] `src/server/http.ts` — shared auth (`withAuth` wrapper) + JSON error envelope (`jsonResponse` /
      `errorResponse`) + Zod validation (`validateBody`), with structured logging on unhandled errors
- [x] `src/server/caps.ts` — 3 pets cap with structured `cap_reached` response. Still missing:
      20 AI messages/day cap (needs `usage_daily` table).
- [x] `src/server/idempotency.ts` — honour `Idempotency-Key` on mutations, store and replay
      the response (used in POST /api/pets)
- [x] `api/pets+api.ts` — GET list · POST create (with idempotency + cap check). Emits
      `pet.created` event → routes to AI routine generation or manual suggestions based on source.
- [x] `api/pets/[id]+api.ts` — PUT (update) · DELETE (soft-delete via `archivedAt`).
- [x] `api/pets/[id]/image+api.ts` — image upload / replace / delete
- [x] `api/imagekit/auth+api.ts` — ImageKit upload signature (private key server-side only)
- [x] `api/pets/ai-parse+api.ts` — POST submit AI pet description job
- [x] `api/pets/ai-parse/[jobId]+api.ts` — GET poll AI parse job status
- [x] `api/care/plans+api.ts` — GET list · POST create (emits care-plan events)
- [x] `api/care/plans/[id]+api.ts` — PATCH update · DELETE
- [x] `api/care/occurrences+api.ts` — GET today / upcoming for the active pet
- [x] `api/care/occurrences/action+api.ts` — complete | snooze | reschedule (writes override + log)
- [x] `api/care/logs+api.ts` — GET history, grouped by day
- [x] `api/care/suggestions+api.ts` — GET pending AI/manual suggestions, POST accept into plans

**Verify**
- [x] curl pet routes with a real Clerk token
- [x] Creating a 4th pet returns `cap_reached`
- [x] Create a care plan → occurrences compute correctly for today / upcoming
- [x] Complete an occurrence → appears in `/api/care/logs`
- [ ] Replay an identical completion twice with the same idempotency key → one state change,
      identical responses (not yet covered on care action endpoint)

## Phase 5 — Inngest jobs (against the Dev Server) 🟢

- [x] `src/app/api/inngest+api.ts` — serve handler
- [x] `src/server/inngest/client.ts` — Inngest client instance
- [x] `syncUser` — on `clerk/user.created`, upserts user row
- [x] `updateUser` — on `clerk/user.updated`, upserts user row
- [x] `deleteUser` — on `clerk/user.deleted`, cascade-deletes user
- [x] `parsePetDescriptionJob` — on `pet/description.submitted`, runs AI pet parsing
- [x] `onPetCreated` / `onPetUpdated` / `onPetDeleted` / `onPetsBulkDeleted` — pet lifecycle events
- [x] `processImageUpload` / `processImageDelete` — ImageKit image lifecycle
- [x] `generateRoutineUnified` — on `pet.created`, generates AI care plan (from description source)
      **or** deterministic manual suggestions (from form source), stored as `care_suggestions`
- [x] `onCarePlanCreated` / `onCarePlanUpdated` / `onCarePlanDeleted` — care-plan lifecycle
- [x] `onOccurrenceAction` — handles complete/snooze/reschedule side effects
- [x] `planCareReminders` — on care-plan/occurrence events, `care/reminders.sync` and a 30-min
      cron: computes from Neon every reminder going out in the next 2 h (in the plan's time
      zone) and emits one `care/reminder.scheduled` event each
- [x] `deliverCareReminder` — sleeps until the reminder time, re-checks the occurrence in Neon,
      sends via Expo Push, records the delivery and push receipts (Phase 7)
- [x] Removed `scheduleOccurrenceTimers` / `onOccurrenceDue` / `careOverdueCron` (Phase 7): they
      used the server's clock and zone, could fire the same occurrence twice, and the
      every-minute cron alone would have exceeded the Inngest free tier
- [x] Dev loop documented: `npx inngest-cli@latest dev -u http://localhost:8081/api/inngest`
      (in `docs/push-notifications.md`)

**Verify**
- [x] Trigger `pet.created` → suggestions appear (AI path for description, rules path for form)
- [x] Edit a care plan → future occurrences recompute correctly, past logs untouched
      (compute-from-plan model means no regeneration step needed)
- [ ] Backdate an occurrence 50h → marked missed (no sweeper exists; `careOverdueCron` only
      emitted due events and was removed in Phase 7)
- [ ] A reminder is sent at most once per occurrence (unique `reminder_key` + function
      idempotency) — needs a device test

## Phase 6 — Client data layer & Home 🟡

- [ ] TanStack Query provider + AsyncStorage persister (`persistQueryClient`) for offline reads
      (currently using plain React hooks + fetch; no cache persistence yet)
- [ ] Persisted mutations for the offline completion queue, each with a device-generated
      idempotency key
- [x] Active-pet state via `src/hooks/use-active-pet.tsx` context (not yet persisted to disk;
      no Zustand store — context + in-memory selection with deletion fallback)
- [x] `src/hooks/use-pets.ts` — fetches pet list, handles provisioning error
- [x] `src/hooks/use-api.ts` — authenticated fetch wrapper using Clerk session tokens
- [x] `src/hooks/use-care.ts` — occurrences, logs, plans, suggestions (fetch + mutate +
      complete/snooze/reschedule actions)
- [x] Home: pet switcher header — shows pet avatar + name, opens BottomSheet for multi-pet
      accounts, taps through to pet profile for single-pet accounts
- [x] Home: Overdue / Today / Upcoming grouping with checkbox rows — **wired to real care
      occurrences** via `useCare`, with `CareActivitySkeleton` loading state
- [x] Snooze + reschedule actions wired via `/api/care/occurrences/action` (DatePickerSheet for
      reschedule); fixed-offset snooze still TBD
- [x] Home empty state — redirects to `/pet/new` when no pets exist
- [x] Home skeleton loading (`CareActivitySkeleton`)
- [x] `pet/new.tsx` — plain-language field **or** form toggle (TabSwitcher between "Describe"
      and "Form" tabs, species/sex/activity chip selectors, birthdate bottom sheet picker)
- [x] `pet/review.tsx` — AI loading screen with animation, review fields with tap-to-edit,
      confirm & create flow with idempotency, cap-reached handling
- [x] `pet/[id].tsx` — pet profile view with all fields, AI summary display, delete pet
- [x] `pet/routine-setup.tsx` — review AI/manual care suggestions, accept into live plans
- [x] `care/add.tsx` — add care activity (one-off or recurring); appointments with a location
      still owed as a distinct type

**Verify**
- [x] On a dev build: add a pet via form or AI description → pet appears on Home
- [x] On a dev build: accept suggested care plans → occurrences materialize on Home
- [x] Complete / snooze / reschedule an occurrence from Home → reflected immediately
- [ ] Airplane mode → complete a task → back online → syncs **exactly once** (needs offline queue)
- [x] Single-pet account never shows the switcher (shows edit icon instead of chevron-down)

## Phase 7 — Push notifications 🟡

Code and config are complete for **Android and iOS**. **Android was verified on 2026-10-04** on
the Pixel 7 emulator (API 37, Google Play image): the device registered, a reminder arrived on
time through FCM (receipt `ok`), and tapping it from the background opened that activity.
**iOS has not been tested at all.** It needs a paid Apple Developer account for the APNs key.
Setup and test guide: `docs/push-notifications.md`.

- [x] `expo-notifications` config plugin (icon derived from the PETTO logo, brand color, default
      channel) + `android.googleServicesFile` (the file itself comes from the Firebase setup)
- [x] `getExpoPushTokenAsync({ projectId })` + `POST /api/push-tokens` (upsert by token), refreshed
      daily; `DELETE` on sign-out and when notification permission is revoked
- [x] Permission request copy and timing: a soft prompt on the "You're all set" screen right after
      a pet is created, then the OS prompt; "Not now" holds for a week
- [x] Expo Push API send in `deliverCareReminder` (batched), driven by `planCareReminders` (Phase 5)
- [x] `DeviceNotRegistered` in a ticket or receipt → token deleted; receipts checked at 1 and 15 min
- [x] Tap → Home switches to the reminder's pet and day and opens that activity's sheet (no
      `task/[id]` screen exists; activity actions live on Home)
- [x] Android notification channel `care-reminders`, created on every launch
- [x] Per-type display: an emoji per activity type leads the title (both platforms); on iOS each
      pet's reminders stack together (`threadId`) and medication ranks highest in the summary
- [x] "Remind me before": an optional heads-up ahead of each activity
      (`care_plans.remind_before_minutes`, migration 0007). The choices, suggested lead and
      default depend on the type. The push leads with 🔔, and the history shows a bell. The
      reminder at the activity's time replaces the heads-up on the device.
- [x] App icon is the PETTO logo (iOS icon, Android adaptive + themed monochrome), so the logo
      shows on notifications too; the splash screen is PETTO-branded as well (needs a rebuild)
- [x] One-time setup: EAS project `@houcine-expo/petto`, app ID `com.houcinebousfiha.petto`,
      Firebase project `petto-38110` + `google-services.json`, FCM V1 key in EAS credentials,
      migrations 0004 `push_tokens` and 0005 `care_reminder_deliveries` applied

**Verify**
- [x] Android dev build on an emulator with Google Play: activity ~3 min out → notification arrives
      on time (FCM receipt `ok`)
- [x] Tapping the notification from the background opens that activity on Home
- [ ] Tapping the notification from a killed app opens that activity
- [x] On a fresh install, the "Get reminders for …?" prompt leads to the Android dialog, and
      Allow registers the device (verified 2026-10-04, when the prompt was still on Home)
- [ ] The prompt appears on the "You're all set" screen after creating a pet (its new placement)
- [ ] Completing or editing an activity before it fires drops or moves its reminder
- [ ] A 15-min heads-up arrives 15 minutes early with 🔔, then the reminder at the activity's time
      replaces it
- [ ] Revoking notification permission degrades gracefully (device unregistered, no errors)
- [ ] On a physical iOS device: same checks — **blocked on the Apple Developer account**

## Phase 8 — AI 🟡

All AI calls use **`claude-haiku-4-5`**. No `output_config.effort` (it errors on this model);
thinking, if used at all, is `{type: "enabled", budget_tokens: N}` with `budget_tokens < max_tokens`.

- [x] `src/server/ai/client.ts` (Anthropic SDK) — **model ID and thinking config live here only**,
      so the Sonnet 5 upgrade path stays a one-file change. Model: `claude-haiku-4-5-20251001`.
- [x] `src/server/ai/parse-pet.ts` — AI pet description parsing with Zod-validated output schema.
      Free-text → structured `{name, species, breed, birthdate, sex, weightKg, …, summary}`.
      Invalid output throws (caught by the Inngest job, which marks the job failed).
- [x] `src/server/ai/generate-routine.ts` — AI-generated starter care plans for a new pet, with
      Zod-validated output; falls back to deterministic `suggestion-rules.ts` for form-source pets
- [x] Suggestions-accept path: `/api/care/suggestions` (POST accept) is the only path turning a
      proposal into live care plan rows
- [ ] `src/server/ai/prompts.ts` — assistant system prompt with the vet guardrail
- [ ] `src/server/ai/context.ts` — pet profile + active plans + today + last 7 days, kept well
      inside the 200K window
- [ ] `src/server/ai/tools.ts` — `propose_care_plan`, `propose_one_off_task`, Zod-validated
- [ ] `api/assistant+api.ts` — streamed, with a non-streaming fallback behind `AI_STREAMING`
      (Risk 2 is open until Phase 11)
- [ ] Assistant screen: chat list, streaming text, proposal confirmation cards
      (currently a placeholder with empty state UI only)
- [ ] Cap-reached state in the chat UI
- [ ] Tests: guardrail refuses diagnosis/dosage requests — **a real set of adversarial prompts,
      not one happy-path case**, since this is the model's weakest point
- [ ] Tests: tool-call output schema validation
- [ ] Record measured cost per assistant conversation and per pet onboarding, to sanity-check the
      20-messages/day cap against the $1/$5 per-MTok rate

**Verify**
- [ ] "What does Max need today?" names the real tasks
- [ ] A diagnosis request is declined with a vet referral
- [ ] "Remind me to give his pill at 9pm" → proposal card, **nothing written until tapped**
- [ ] 21st message in a day hits the cap calmly

## Phase 9 — Photos (ImageKit) 🟢

- [x] `api/imagekit/auth+api.ts` — signature endpoint, private key server-side only
- [x] `expo-image-picker` via `use-image-picker` → upload to ImageKit via `/api/pets/[id]/image`
      → store `photo_file_id` / `photo_url` on the pet row
- [x] `UploadProgressOverlay` + `ImageWithSkeleton` + `ImageSourceSheet` components for the UX
- [x] `processImageUpload` / `processImageDelete` Inngest jobs for async image lifecycle
- [ ] Transform URLs for avatar and header sizes (currently serves the original URL)
- [ ] Oversized-image client-side guard

**Verify**
- [x] Upload from iOS and Android dev builds; image renders on the pet profile
- [ ] Confirm no ImageKit private key appears in `npx expo export` client output

## Phase 10 — History tab, polish, accessibility ⬜

- [ ] History tab: reverse-chronological done/missed occurrences for the selected pet, grouped by
      day, paginated
- [ ] Every empty state, error state and offline banner
- [ ] Dark mode across all screens
- [ ] Dynamic type + a11y labels + ≥44pt targets
- [ ] Decide and apply the `@expo/ui` / `expo-glass-effect` Android parity approach (Risk 10)
- [ ] Profile tab: pet list, delete pet, delete account

**Verify**
- [ ] `npx expo lint`, `npx tsc --noEmit`, `npm test` all green
- [ ] Every screen walked with a screen reader at the largest text size, both platforms

## Phase 11 — Production deployment ⬜

- [ ] `eas.json` with development / preview / production profiles
- [ ] EAS Hosting deploy + production env vars
- [ ] Inngest Cloud app + signing key
- [ ] Neon main branch + migration run
- [ ] Clerk production instance + real webhook URL
- [ ] Sentry source maps via EAS
- [ ] APNs key (paid Apple Developer account) + Android FCM via EAS
- [ ] **Resolve Risk 2:** confirm whether streaming survives EAS Hosting; set `AI_STREAMING`
- [ ] Measure cold-start latency on first Home load (Risk 11)

**Verify**
- [ ] A preview build against deployed infrastructure passes the full acceptance pass below
- [ ] A reminder fires end-to-end from Inngest Cloud to a physical device

---

## v1 acceptance pass

```bash
npx expo lint && npx tsc --noEmit && npm test
npx expo export --platform web        # server bundle must build (Risk 1)
npx expo-doctor                       # dependency sanity
```

Then on **both** an iOS and an Android development build:

- [ ] 1. Sign in with Apple, then Google → one `users` row each, created by the webhook. A
      brand-new account shows "Setting up your account" briefly (or not at all), never an error.
- [ ] 2. Add a pet in plain language → summary appears, suggested plans appear, accept some →
      occurrences materialize on Home
- [ ] 3. Add a vet appointment → appears under Upcoming with a 24h lead
- [ ] 4. Complete, snooze and reschedule a task → each reflected immediately and in History
- [ ] 5. Airplane mode → complete a task → back online → syncs exactly once (verify in the DB)
- [ ] 6. Schedule a task minutes out → lock-screen notification arrives → tap opens that task
- [ ] 7. Ask the assistant what the pet needs today → it cites real tasks. Ask for a diagnosis →
      declines, refers to a vet. Ask it to add a reminder → nothing written until tapped.
- [ ] 8. Hit the 20-message cap → calm cap state, not an error
- [ ] 9. Add a second pet → switcher appears → Home, History and Assistant all follow the switch
- [ ] 10. Backdate a task 50h → sweeper marks it missed → leaves Home, appears in History
- [ ] 11. Delete a pet, then delete the account → no orphaned rows, no orphaned Clerk user

---

## Assumptions

Decisions made without a firm answer. Revisit if any turns out wrong.

1. **Timezone** stored on the user (IANA), captured from the device at signup. Travel does **not**
   retro-shift already-generated occurrences.
2. **Selected pet** persisted on-device; falls back to the most-recently-created pet if the
   selected one is deleted; single-pet users never see the switcher.
3. Generation horizon **30 days**; reminder dispatcher every **5 minutes**.
4. Caps: **3 pets, 20 assistant messages/day**.
5. Snooze offsets fixed at 15m / 1h / 3h / tomorrow.
6. **Notification permission** requested on the "You're all set" screen right after a pet is
   created, not at launch. A user who taps "Not now" can turn reminders on in system Settings.
7. English only; no i18n scaffolding.
8. iOS + Android only; no web UI target.
9. "See a vet" is advisory text — no vet directory or booking.
10. npm as package manager (`package-lock.json`, no `bun.lock`).
11. **Clerk webhook is the user-sync mechanism**, with a `cloudflared` tunnel in local dev so dev
    and production exercise the same code path. The signup race is handled by a bounded
    server-side wait, never by a second write path.

## Open risks

1. **Single-file server bundling** may conflict with the Inngest, Clerk backend or Anthropic SDKs.
   Local Metro dev does **not** prove this — gated by the Phase 0 `expo export`.
2. **Streaming from API routes on EAS Hosting is unverified.** Built with a non-streaming fallback
   behind a flag; resolved in Phase 11.
3. ~~**Exact SDK 57 `apiRoutes` config key**~~ **Resolved:** `web.output: "server"` works on
   SDK 57 without the `{ apiRoutes: true }` plugin option.
4. **Timezone/DST with materialized rows** — likeliest source of "reminder fired an hour late"
   bugs. Heaviest test coverage goes here.
5. **Push credentials** need a paid Apple Developer account (APNs key) and Android FCM via EAS.
6. **AI abuse with no billing** — caps are the only defense; a valid session can still burn 20
   conversations/day. Haiku 4.5's low rate ($1/$5 per MTok) makes the worst case affordable, but
   it doesn't make it bounded.
7. **Guardrail reliability on Haiku 4.5** — a smaller model holds the never-diagnose instruction
   less reliably than a larger one. This is a pet-health app, so this is a product-safety risk,
   not just a quality one. Mitigated by adversarial guardrail tests in Phase 8; if it fails
   there, escalate the chat path to `claude-sonnet-5` rather than shipping a weak guardrail.
8. **Assistant answer quality on Haiku 4.5** — if "what does Max need today" reads as generic
   despite good context assembly, the fix is the documented Sonnet 5 upgrade path, not more
   prompt engineering.
9. **React Compiler is enabled** (`experiments.reactCompiler`) alongside Reanimated 4 — watch for
   interaction bugs.
10. **`@expo/ui` and `expo-glass-effect` are iOS-leaning** — Android visual parity needs a call.
11. **Cold starts** on EAS Hosting could make the first Home load feel slow.

## Future-proofing

Likely in v2. Don't build them, but don't paint into a corner:

- **Household sharing** — the jump from `pets.user_id` to a `pet_members` join table is the single
  biggest v2 migration. Keep ownership checks in one server-side helper so there's one place to
  change.
- **Paid tier** — `usage_daily` is already shaped to become the entitlements table; keep cap checks
  in `src/server/caps.ts` only.
- **Multi-device sync** — server is already the source of truth; nothing to undo.
- **More AI tools** — the propose-then-confirm pattern extends without rework.
