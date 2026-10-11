# PETTO Privacy Policy: evidence, gaps and draft

> **Status: FINAL. Published on the website (`public/`) as the final version, with no "Draft" notice. These notes are working material and are never deployed.**
>
> **Update 2026-10-11: PETTO Plus.** The live pages now cover the free plan and the PETTO Plus subscription: what the store and RevenueCat report and what PETTO keeps (plan, status, dates, trial used, each billing event with the store's id and the price paid; `owner_entitlements`, `billing_events`), that card details never reach PETTO, the subscription emails sent through Resend (`src/server/email/`), RevenueCat and Resend as providers, the plan and today's usage in the assistant's context, the per-plan limits (3 or 5 documents per pet, 5 or 20 reads a day; the PDF is Plus), retention, and that deleting the account doesn't cancel a store subscription (Sections 2, 3, 4, 5, 6, 9, 11, 12). For the reviewer: whether purchase records need a longer retention for tax, and RevenueCat's and Resend's data-processing terms and locations.
>
> **Update 2026-10-10:** the live pages now also cover snooze buttons on reminders (Sections 3 and 7) and the server-side Sentry reports: failed jobs and API errors with the owner's id, timing samples of API requests, and assistant replies traced with ids, model, tokens and timings but never text (`src/server/report-error.ts`, `tracing.ts`, `agent-tracing.ts`; `docs/observability.md`) (Sections 3 and 9).
> Prepared 2026-10-06 from the code at commit `d57df09`, alongside [terms-of-service.md](terms-of-service.md). Part C is the policy text itself; Parts A, B and D are working notes for the owner and the reviewing attorney and are not to be published.

> **Published as a draft** at `public/privacy/` (and `fr/`, `ar/`), with the site's URLs filled in and the legal-bases section numbered 5 (so later sections are one higher than in Part C). Change the text here and on all three pages together.

> **Update 2026-10-09: health records, vet documents, automatic health reminders and the health record PDF.** The live pages (`public/privacy/`, `fr/`, `ar/`) now describe these features; Part C below has not been brought up to date and predates the assistant too, so **the live HTML is the current text**. Evidence and points for the reviewer:
>
> - **Health records** (`pet_health_entries`, `src/server/db/schema.ts`; `src/server/health/records.ts`): vaccinations, vet visits, medicines, allergies, conditions, vet contact, microchip, spay/neuter, each marked as added by the owner or read from a document.
> - **Vet documents** (`pet_documents`; `src/server/health/documents.ts`; limits in `src/utils/document-limits.ts`): up to 5 per pet, 10 MB, PDFs up to 20 pages, photos shrunk on the device, 20 reads a day per owner (`document_reading_usage`). Stored as **ImageKit private files**, opened through signed links that expire (`signedFileUrl`, `src/server/imagekit.ts`). Files are deleted with the document, the pet (`pet-deleted`, `pets-bulk-deleted`) and the account (`delete-clerk-user`), all via `cleanup-pet-documents`; uploads never attached to a pet go after a day, abandoned intakes after 7 days (`cleanup-orphan-documents`, `src/server/inngest/health-functions.ts`). This answers D1/D2 for documents, though not yet for pet photos.
> - **Reading documents** (`src/server/ai/read-document.ts`): each document goes to Anthropic; nothing is saved until the owner confirms the review screen (`applyIntake`, `src/server/health/intake.ts`). Inngest step outputs carry ids and statuses only, not what documents say.
> - **Automatic reminders** (`src/server/health/entry-reminders.ts`, job `remind-health-entry`): dated entries get care plans (`care_plans.health_entry_id`), moved or removed when the date changes.
> - **Assistant** (`src/server/assistant/context.ts`): reads the health record; offers entries (`assistant_messages.health_entries`) and the PDF (`health_report`), added only on the owner's tap.
> - **PDF export** (`health_reports`; job `build-health-report`; `src/server/health/report.ts`): the document (profile, record, document names, owner's first and last name) is built on the server, deleted after a day by the hourly `purge-health-reports` job (and on the owner's next export), printed to PDF on the device and shared by the owner.
> - **For the reviewer:** (1) vet documents often show the owner's name, address and phone, and the vet's details: third-party data the AI provider receives; the policy discloses this and keeps only pet information in the record, but counsel should confirm. (2) Pet health data isn't special-category data about people, but treat it carefully in store disclosures: add "Other user content" for documents in Apple's label and Google's Data safety form, and re-check "Files and docs". (3) The PDF says it isn't a veterinary certificate (Terms, Section 3); keep that wording.

**Contents**

- [Part A: What the code shows](#part-a-what-the-code-shows)
- [Part B: Gaps and assumptions](#part-b-gaps-and-assumptions)
- [Part C: Draft Privacy Policy](#part-c-draft-privacy-policy)
- [Part D: Reviewer notes](#part-d-reviewer-notes)

---

## Part A: What the code shows

Every finding below is backed by the cited file and lines. "Not found" means a repo-wide search turned up nothing.

### A1. Personal data collected

| Data | When / source | Purpose in code | Stored in | Evidence |
|---|---|---|---|---|
| Clerk user ID, email address, first and last name | Sign-in with Apple or Google, through Clerk | Account; shown in Account screen | Clerk; Neon `users` | `src/app/index.tsx:18, 29-50`; `src/server/inngest/functions.ts:27-35, 59-88`; `src/server/db/schema.ts:14-26` |
| Email address, username, password (email sign-up) | Email sign-up and sign-in screens, straight to Clerk; Clerk emails one-time codes (confirm email, new device, password reset and change) | Account; username shown on the Account screen and usable to sign in | Clerk (password hashed, never on our servers); username not in Neon | `src/app/auth/sign-up.tsx`, `sign-in.tsx`, `verify.tsx`, `forgot-password.tsx`; `src/components/auth/ChangePasswordSheet.tsx` |
| Profile picture | The Apple/Google picture Clerk provides; the server copies it to ImageKit `/users` | Shown in app | ImageKit; URL in Neon `users.image_url` | `functions.ts:37-57, 64`; `schema.ts:19` |
| Name edits | Account → Name | Updates the Clerk user (synced back to Neon) | Clerk; Neon | `src/components/EditNameSheet.tsx:47` |
| Full Clerk user record (all emails, names, picture, provider details) | Clerk webhook → forwarded as an Inngest event | User sync | Inngest event history; Neon (subset) | `src/app/api/webhooks/clerk+api.ts:40-49` |
| Time zone | Device, sent when adding a pet and registering for reminders | Schedule activities at local time | Neon `users.timezone`, `care_plans.timezone`, `push_tokens.timezone` | `src/app/api/pets+api.ts:125-132`; `src/hooks/use-push-notifications.ts:55`; `schema.ts:20, 82, 220` |
| App language (en/fr/ar) | Settings, sent with requests (`X-Petto-Language`) and at reminder registration | Word reminders and AI output | Neon `users.language`; device | `schema.ts:21-23`; `src/server/http.ts` (`requestLanguage`); `src/i18n/index.ts:109-149` |
| Pet profile: name, species, breed, birthdate, sex, weight, activity level, diet, allergies, notes, AI summary | Add/Edit a pet | Core feature; AI routine | Neon `pets` | `schema.ts:28-53`; `src/app/api/pets+api.ts:29-58` |
| Pet description (free text, 5–500 chars) | Add a pet → Describe | Sent to AI to fill the profile and propose a routine | Neon `pet_ai_jobs` (with AI result); Inngest event payload; server logs | `src/app/api/pets/ai-parse+api.ts:13-43`; `schema.ts:55-66`; `functions.ts:305-311` |
| Routine answers (meals, exercise, medication name/time, grooming, next vet visit) | Add a pet → Form | AI/rules routine | Inngest event payload | `src/app/api/pets+api.ts:47-58, 177-194` |
| Pet photos | Camera or photo library (square crop, quality 0.8) | Shown on profile | ImageKit (public CDN URL); file ID and URL in Neon `pets` | `src/hooks/use-image-picker.ts:61-70`; `src/utils/imagekit.ts:19-66`; `schema.ts:46-47` |
| Care plans, occurrence changes, care history (titles, times, repeat rules, done/skipped/missed, notes) | Using the app; AI routine | Core feature | Neon `care_plans`, `care_occurrence_overrides`, `care_logs`, `care_suggestions` | `schema.ts:68-208` |
| Push token, platform, device model (e.g. "iPhone 15 Pro"), time zone, language, last seen | When reminders are enabled | Deliver reminders | Neon `push_tokens`; device | `src/app/api/push-tokens+api.ts:20-24`; `src/utils/push-notifications.ts:95-97`; `schema.ts:210-228` |
| Reminder delivery records (title, body, timing, delivery status) | Each reminder | At-most-once delivery, troubleshooting | Neon `care_reminder_deliveries` | `schema.ts:230-272` |
| In-app notification history (title, body, read state) | Each reminder | Notifications screen | Neon `notifications` | `schema.ts:274-298` |
| Issue reports: message, category, name, email, app language, optional screenshot, linked replay and last error | Menu → Report App Issue | Support / bug fixing | Sentry | `src/components/ReportIssueSheet.tsx:114-139` |
| Diagnostics: errors, performance traces (all sessions), device and OS info, IP address, breadcrumbs, user ID/email/name | Automatically, via the Sentry SDK | Find and fix problems | Sentry (US region) | `src/app/_layout.tsx:38-55, 81-89` |
| Session replays (masked) | 10% of production sessions; every session with an error (its last minute) | Debugging | Sentry | `_layout.tsx:42-54` |

**Not collected (searched, not found):** precise or approximate location (no location module or permission; only the time-zone name), contacts, microphone/audio (voice input is not wired: `src/app/pet/new.tsx:377`), payment data (no billing code), advertising identifiers (no ad or tracking-transparency SDK), product analytics (no analytics SDK).

### A2. Who receives it

| Recipient | What they get | Location (known from code) | Evidence |
|---|---|---|---|
| Clerk | Account and sign-in data, session tokens | not determinable | `src/server/auth.ts:40-42`; `app.json` plugins |
| Apple / Google | Sign-in (they authenticate you); push delivery (notification title/body, token) | n/a | `src/app/index.tsx:18`; `src/server/notifications/expo-push.ts:1-3` |
| Neon (Postgres) | All app data in A1 marked "Neon" | AWS `us-east-2` (current `DATABASE_URL` host) | `src/server/db/index.ts`; `.env` host |
| Inngest | Event payloads: Clerk user records, pet descriptions, routine answers, IDs | not determinable | `clerk+api.ts:40-49`; `ai-parse+api.ts:35-43`; `pets+api.ts:177-194` |
| Anthropic (Claude Sonnet 5.5) | Pet description, pet details, routine answers, app language | not determinable | `src/server/ai/client.ts:3`; `parse-pet.ts:64-78`; `generate-routine.ts:62-78, 130-140` |
| ImageKit | Pet photos, copied profile pictures | not determinable | `src/server/imagekit.ts`; `src/utils/imagekit.ts` |
| Expo (push service) | Push tokens; notification title (pet name + activity), body, IDs | not determinable | `expo-push.ts:5-6`; `reminder-functions.ts:335-347`; `reminder-copy.ts:55-70` |
| Sentry | Diagnostics, replays, issue reports, user ID/email/name, IP | US (`ingest.us.sentry.io` in DSN) | `_layout.tsx:38-55, 89` |
| Cloudflare | Website requests | n/a | `legal/wrangler.jsonc` |
| Production API host | All API traffic and server logs | **not yet chosen** (PLAN: EAS Hosting) | `PLAN.md` Phase 11; no API base URL configured (`src/hooks/use-api.ts:27` uses relative paths) |

No ad networks, data brokers or analytics SDKs (`package.json`).

### A3. On the device

| Item | Storage | Evidence |
|---|---|---|
| Clerk session token | Secure storage (Keychain/Keystore) via Clerk's `tokenCache` | `src/app/_layout.tsx:4, 160` |
| Onboarding completed flag (per user) | Secure storage | `src/hooks/use-onboarding.ts:14-24` |
| Push registration (user ID, token, time zone, language) and last prompt time | AsyncStorage | `src/utils/push-notifications.ts:100-133` |
| Language, appearance, pets view mode | AsyncStorage | `src/i18n/index.ts:109-149`; `src/theme/appearance.ts:40-55`; `src/hooks/use-pets-view-mode.ts:34-44` |

Permissions requested: camera and photo library (when adding a photo), notifications (for reminders). `app.json` (`expo-image-picker` strings, `expo-notifications`).

### A4. Security measures in code

| Measure | Evidence |
|---|---|
| Every user-data API route requires a valid Clerk session token, verified server-side | `src/server/auth.ts:28-46`; every `src/app/api/**` route except `health`, `inngest` and `webhooks` uses `withAuth` |
| Queries are scoped to the signed-in user (`user_id = current user`) | e.g. `src/app/api/care/logs+api.ts:36-39`; `pets/[id]+api.ts:56-61`; `pets/ai-parse/[jobId]+api.ts:21` |
| Secrets stay on the server; the app only gets the Clerk publishable key and the ImageKit URL endpoint (`EXPO_PUBLIC_*`) | `.env` key names; `PLAN.md` "Non-negotiable" |
| Clerk webhooks are signature-verified (Svix) | `clerk+api.ts:23-33` |
| Photo uploads use short-lived signed tokens (10 minutes) | `src/server/imagekit.ts:9-18` |
| Session replays mask all text, images and drawings | `_layout.tsx:46-54` |
| Website sends security headers | `legal/public/_headers` |
| Third-party endpoints in code are HTTPS (ImageKit, Expo, Sentry, Anthropic SDK) | `src/server/imagekit.ts:7, 51`; `expo-push.ts:5-6`; `_layout.tsx:39` |

**Not determinable from code:** encryption at rest (provider-level), HTTPS for the app↔API connection (no production host yet), backups, access controls on provider dashboards.

**Weak points:**
- Pet photos are served from public, unsigned CDN URLs (`src/utils/imagekit.ts:68-123`).
- Server logs contain description excerpts and full AI results (`functions.ts:305-311`).

### A5. User controls

| Control | Implemented? | Evidence |
|---|---|---|
| Edit pet details; edit name | Yes | `src/app/api/pets/[id]+api.ts:30-82`; `EditNameSheet.tsx:47` |
| Remove or replace a pet photo | Yes; the old file is deleted from ImageKit | `src/app/api/pets/[id]/image+api.ts`; `functions.ts:231-289` |
| Delete a pet | Yes (archived, then hard-deleted with its data) | `pets/[id]+api.ts:84-113`; `functions.ts:196-212` |
| Delete account | Yes, in-app; database cascade via Clerk webhook | `src/app/profile.tsx:60-101`; `functions.ts:121-133` |
| ...but photos and profile picture deleted from ImageKit on pet/account deletion | **No** | only `deleteFromImageKit` calls: `functions.ts:253, 282` |
| Clear notifications | Yes (row deleted) | `schema.ts:274-276`; `src/app/api/notifications/[id]+api.ts` |
| Turn reminders off per activity; OS notification permission | Yes | `schema.ts:96-98`; OS |
| Sign out (stops reminders to that device) | Yes (best effort) | `profile.tsx:55`; `use-push-notifications.ts:215-227` |
| Data export / download | **Not found** | — |
| Opt out of diagnostics, replays or issue-report data | **Not found** | `_layout.tsx:38-55` (always on) |
| Consent prompt for diagnostics | **Not found** | — |
| Age gate | **Not found** | — |
| In-app links to the Privacy Policy | Present but **do nothing** | `src/app/index.tsx:182`; `src/app/about.tsx:57, 72` |

### A6. Retention behaviour

| Data | What the code does | Evidence |
|---|---|---|
| Account and pet data | Kept until the user deletes the pet or account; no time-based purge | no purge job (`src/server/inngest/*`) |
| Push tokens | Deleted when Expo reports the device is no longer registered, or on sign-out | `reminder-functions.ts:259, 398, 446`; `push-tokens+api.ts:77-85` |
| Notifications | Kept until the user clears them or deletes the account | `schema.ts:274-298` |
| `pet_ai_jobs`, `care_reminder_deliveries`, `idempotency_keys` | Never purged (`idempotency_keys` has no user foreign key, so it survives account deletion; it stores API responses that may include pet data) | `schema.ts:55-66, 232-272, 300-307` |
| Photos on ImageKit | Survive pet/account deletion | A5 |
| Sentry, Inngest, server logs, Clerk | Each provider's retention | not in code |

---

## Part B: Gaps and assumptions

### Owner's answers and decisions (2026-10-06), now on the website

The owner answered the gaps below and asked Claude to decide the rest; the website text (`public/terms/`, `public/privacy/`, and `fr/`, `ar/`) carries these. **Have counsel confirm every item marked (decided).**

- **Operator:** Houcine Bousfiha, an individual developer based in Morocco. Address shown: Casablanca 20000, Morocco (owner gave the postal code 20000; the city is inferred from it).
- **Contact and privacy email:** petto.ai.contact@gmail.com (PETTO's own address).
- **Effective / last updated:** 6 October 2026. **Minimum age:** 13. **Countries:** everywhere (the "intended for use in" sentence was removed).
- **(decided) Governing law:** Morocco; **courts:** the competent courts of Morocco, with the consumer-protection carve-out kept. **Liability cap:** USD 100. **Notice periods:** 30 days throughout. **Prevailing language:** English.
- **(decided) Indemnity section removed** (often unenforceable against consumers); later Terms sections renumbered 17–21.
- **(decided) Kept:** parental-permission sentence, limit-change notice, personal/non-commercial use, chance to cure before suspension, the reminder/AI liability exclusion, "or by email", "data controller", the GDPR legal-bases section, portability/complaint rights, HTTPS, "and the authorities".
- **AI provider:** named as Anthropic (Claude). Usage-policy link: https://www.anthropic.com/legal/aup. Data terms: "may not train its models on the information we send it", quoted from https://www.anthropic.com/legal/commercial-terms ("Anthropic may not train models on Customer Content from Services").
- **(decided) Server host:** Expo EAS Hosting (the plan in PLAN.md Phase 11; not configured in the code yet). Update the Expo line and the HTTPS sentence if this changes.
- **(decided) Other regions:** "the United States and other countries where they or their subcontractors operate". **Transfer safeguard:** standard contractual clauses in the providers' data-processing terms. Make sure each provider's DPA is actually accepted.
- **(decided) Retention upper bounds:** backups, server logs and Inngest records up to 30 days; Sentry up to 90 days. Check them against the plans you're on (Neon restore window, Sentry plan, Inngest plan, host logs).
- **Data copies:** by email, in a common format such as PDF or JSON.
- **Photo deletion (D1/D2):** not fixed in code, so the pages now say photo files aren't yet deleted automatically and people can email to have them removed. Once the app deletes them, restore the stronger wording.

| # | Gap | Placeholder | Assumption in the draft |
|---|---|---|---|
| B1 | Who is the data controller: legal name, entity type, address | `[OPERATOR LEGAL NAME]`, `[ADDRESS]` | Same as the Terms draft. |
| B2 | Privacy contact email (and a DPO or EU/UK representative, if required) | `[PRIVACY EMAIL]` | One contact email; no DPO named. |
| B3 | Governing jurisdiction(s) and target markets | `[COUNTRIES]` | Unknown, so jurisdiction-specific sections (EU/UK legal bases, California) are **bracketed and optional**. |
| B4 | Target audience and minimum age | `[MINIMUM AGE]` | Adults and older teens; not directed at children. |
| B5 | Retention periods for each provider and for backups | `[SENTRY RETENTION]`, `[BACKUP PERIOD]`, `[LOG RETENTION]`, `[INNGEST RETENTION]` | App data kept until deleted (true in code); provider periods left open. |
| B6 | Where Clerk, Inngest, ImageKit, Expo and Anthropic process data; transfer safeguards | `[REGION]`, `[TRANSFER MECHANISM]` | US assumed for most; confirm each. |
| B7 | Anthropic's handling of API inputs (training, retention) | `[CONFIRM]` | The draft only says what *we* do (we train no models) and points to the provider's terms. |
| B8 | Production API host and whether all app↔API traffic uses HTTPS | `[API HOST]` | Bracketed until deployment. |
| B9 | Whether access/copy requests are honoured manually (no export feature) | n/a | Yes, by email, within `[30]` days. |
| B10 | Whether photo deletion gets fixed before launch | bracketed sentences | Draft shows both versions; see D1. |
| B11 | Marketing email | n/a | None (no email-sending code); stated as current practice. |
| B12 | Effective date | `[EFFECTIVE DATE]` | Set at publication. |

---

## Part C: Draft Privacy Policy

*Everything below this line is the proposed public text. Square brackets mark choices still to make.*

---

# PETTO Privacy Policy

**Effective date:** [EFFECTIVE DATE]
**Last updated:** [DATE]

## 1. About this policy

This policy explains how [OPERATOR LEGAL NAME] ("PETTO", "we", "us") collects, uses and shares personal information when you use:

- the PETTO app for iPhone and Android; and
- our website at [WEBSITE URL].

We are responsible for this information as its [data controller]. You can reach us at [PRIVACY EMAIL] or [ADDRESS].

Please read this policy together with our [Terms of Service]([TERMS URL]).

## 2. The short version

- We collect what you give us: your account details (the email and username you sign up with, or your details from Apple or Google), your pets' profiles, photos and care routines. We also collect some device and diagnostic information.
- We use it to run PETTO: to schedule your pets' care, send reminders, power the AI features and fix problems.
- Some of it is handled by service providers who run parts of PETTO for us, including an AI provider. Most of them are based in the United States.
- We don't sell your information and don't use it for advertising.
- You can edit or delete your pets' information, and delete your account, in the app.

## 3. Information we collect

### Your account

You can create a PETTO account with your **email address**, or sign in with your **Apple** or **Google** account.

- **With email:** you give us your **email address**, a **username** and a **password**. We email you a one-time code to confirm the address is yours, and again when you reset or change your password, or when you sign in on a new device. Your username is shown on your profile, and you can sign in with it instead of your email.
- **With Apple or Google:** we receive your **name, email address and profile picture** from that account. If you used Apple's "Hide My Email", we receive the relay address instead of your real one. We never receive your Apple or Google password.

Passwords are handled by our sign-in provider, Clerk, which stores them only in a securely hashed form and turns down passwords known to have appeared in data breaches. PETTO's own servers never receive or store your password. We also keep an account identifier and the dates your account was created and updated. If you change your name in the app, we store the new one.

### Your pets

- **Profiles:** whatever you add about each pet. That can include its name, species, breed, birth date, sex, weight, activity level, diet, allergies and notes, plus a short summary that PETTO writes for you.
- **Descriptions:** if you add a pet by describing it, the text you write (up to 500 characters). If you use the form, your answers to the routine questions, such as meal times or a medication name.
- **Photos:** pet photos you take or choose from your library.

### Your pets' care

The care activities you or PETTO set up (titles, times, how often they repeat, reminder settings), and what happens to them: done, skipped, snoozed, rescheduled or missed, with any notes.

### Your device and settings

- **For reminders:** a notification token for your device, your device type and model (for example "iPhone 15 Pro"), your time zone and the app's language. We also record when the device was last used with PETTO.
- **Reminder records:** a record of each reminder we send (its text, timing and whether it was delivered), and the notifications shown in the app's notification list.

### Issue reports

When you use **Report App Issue**, we receive:

- your message and the type of issue you picked;
- your name, email address and the app's language;
- the screenshot, if you attach one; and
- a link to the most recent error and session recording (see below), if there is one.

### Diagnostics

To find and fix problems, the app automatically sends technical information to our error-monitoring provider:

- error and crash reports, and performance measurements;
- your device and operating system details, the app version and your IP address;
- a record of your recent steps in the app; and
- your account identifier, name and email address, so we can tell which account a problem affected.

The app also records a **session replay** for about 1 in 10 sessions, and for the last minute before any error. A replay is a video-like reconstruction of the screens you used. All text, images and drawings in it are hidden, so your name, your pets' details and your photos are not visible in it.

### What we don't collect

PETTO doesn't access:

- your location (we only use the name of your time zone, such as "Europe/Paris");
- your contacts or microphone;
- advertising identifiers; or
- any payment information.

## 4. How we use your information

We use your information to:

- **Provide PETTO:**
  - run your account;
  - store and show your pets' profiles, photos, routines and history;
  - schedule activities in your time zone; and
  - word reminders and AI results in your language.
- **Send reminders** for your pets' activities, including early reminders you've set.
- **Power the AI features** described in Section 5.
- **Support you and fix problems**, using issue reports and diagnostics.
- **Keep PETTO secure:** check that each request comes from a signed-in user and only reaches that user's data, and prevent misuse.
- **Meet legal obligations**, and enforce our Terms where needed.

We **don't sell** your personal information, and we **don't use it for advertising** or share it with advertisers. We don't currently send marketing emails.

## [5a. Our legal bases (EEA, UK and similar laws)]

[If data-protection laws such as the GDPR apply to you, we rely on:

- **performance of our contract with you**, to provide PETTO (account, pets, care, reminders, AI features);
- **our legitimate interests** in keeping PETTO working and secure, through diagnostics, session replays and issue reports. You can object to this (Section 11); and
- **legal obligation**, where the law requires us to process or keep information.]

## 5. PETTO AI and your data

PETTO uses an AI service provider, **[Anthropic]**, for two features.

- **Turning a description into a profile.** When you describe your pet, we send your description and the app's language to the AI provider. It returns profile details and a short summary.
- **Suggesting a starting routine.** When you add a pet, we send your pet's profile details, plus your description or your routine answers if you gave them, to suggest care activities. If you described your pet or answered the routine questions, the suggested activities are added to your pet's care plan straight away. You can edit or delete them at any time.

We keep your description and the AI's result with your account, along with any profile details and activities you keep. We don't use your information to train AI models. The AI provider processes it to deliver these features under its agreement with us. [CONFIRM: describe the provider's retention and training terms for API data.]

Please don't include sensitive information about yourself or other people in descriptions. PETTO only needs to know about your pet.

## 6. Reminders and notifications

- To send reminders, we send the notification text and your device's notification token to **Expo's push notification service**. Expo passes them to **Apple's** or **Google's** notification service for delivery.
- A reminder's text includes your **pet's name, the activity and its time** (for example "Time to feed Luna" / "Breakfast · 8:00 AM"). It may appear on your lock screen, depending on your device settings.
- We keep the notifications we've sent you in the app's notification list until you clear them.
- You can turn reminders off for any activity in the app, or for PETTO in your device settings. Signing out of PETTO on a device removes that device from reminders.

## 7. Photos

Pet photos are stored with our image-hosting provider, **ImageKit**, and shown in the app through a web address. These addresses are long and hard to guess, but they are not secret: **anyone who has a photo's address can open it.** Your profile picture from Apple or Google is copied to the same provider.

When you replace or remove a pet's photo, the old file is deleted. [When you delete a pet or your account, its photos are deleted too.] Screenshots you attach to issue reports go to our error-monitoring provider (Section 3).

## 8. Who we share information with

We share personal information only with service providers who help us run PETTO. They process it on our behalf and only for that purpose.

| Provider | What it does for PETTO | Information it receives |
|---|---|---|
| **Clerk** | Sign-in and accounts | Account details, usernames, passwords (stored hashed), sign-in sessions, one-time codes it emails |
| **Neon** | Database | Account, pet, care, device and notification data |
| **Inngest** | Background processing (account sync, AI tasks, reminders) | Account details, pet descriptions, routine answers |
| **[Anthropic]** | AI features | Pet descriptions, details and routine answers |
| **ImageKit** | Photo storage and delivery | Pet photos, profile pictures |
| **Expo** | Push notification relay | Notification tokens and reminder text |
| **Apple, Google** | Sign-in; notification delivery | As described in Sections 3 and 6 |
| **Sentry** | Error monitoring and diagnostics | Diagnostics, session replays, issue reports, account identifier, name, email, IP address |
| **[API HOST]** | Hosting our app's servers | All information the app sends to our servers |
| **Cloudflare** | Hosting our website | Website requests (Section 13) |

We may also disclose information:

- if the law requires it, or to protect the rights, safety or property of our users, the public or us; or
- to a successor if PETTO is sold or merged, in which case this policy continues to apply to your information.

## 9. Where your information is stored

Our providers store and process information in the **United States**, including our database (AWS, US East) and our error-monitoring provider. [Our other providers may process it in [REGIONS].] If you live elsewhere, your information is transferred to these countries, which may not have the same data-protection laws as yours. [Where the law requires it, we protect these transfers with [TRANSFER MECHANISM, e.g. the European Commission's Standard Contractual Clauses].]

## 10. How long we keep information

- **Account, pets, photos, care routines, history, descriptions and AI results:** for as long as you have an account, unless you delete them sooner.
- **Notifications:** until you clear them or delete your account.
- **Device notification tokens:** until you sign out on that device, it stops accepting notifications, or you delete your account.
- **When you delete your account:** your account, and the pet, care, device and notification data in our database, are deleted automatically. [Photos stored with our image-hosting provider are deleted too.] Copies may stay in backups for up to [BACKUP PERIOD], in server logs for up to [LOG RETENTION], and in our background-processing provider's records for up to [INNGEST RETENTION].
- **Diagnostics, session replays and issue reports:** kept by our error-monitoring provider for up to [SENTRY RETENTION].

## 11. Your choices and rights

**In the app, you can:**

- edit your pets' details and your name;
- replace or remove a pet's photo;
- delete a pet and its information;
- **delete your account** (Account → Delete account), which deletes your information as described in Section 10;
- clear notifications, and turn reminders off for any activity;
- change notification, camera and photo permissions in your device settings; and
- sign out.

**By contacting us** at [PRIVACY EMAIL], you can ask us to:

- give you a copy of your information;
- correct it or delete it; or
- object to or restrict how we use it.

We'll reply within [30] days, and may need to confirm that the request comes from you. PETTO doesn't have an in-app download feature, so we'll send copies by [FORMAT/CHANNEL].

[Depending on where you live, you may also have the right to data portability, and to complain to your local data-protection authority.]

## 12. Children

PETTO is not directed at children under [MINIMUM AGE], and we don't knowingly collect their personal information. The app doesn't ask for your age. If you believe a child under [MINIMUM AGE] has given us personal information, contact us and we will delete the account and its information.

## 13. Our website

Our website ([WEBSITE URL]) shows information about PETTO and our legal pages. It:

- uses **no cookies, analytics or advertising**;
- is hosted by **Cloudflare**, which processes the standard technical information any website receives (such as your IP address and browser type) in order to deliver pages and protect against attacks;
- loads images from **ImageKit**, which receives the same kind of technical information; and
- remembers your light or dark display choice **in your own browser** (local storage) if you use the theme button. This choice is never sent to us.

## 14. How we protect your information

- Every request from the app to our servers must carry a valid sign-in session.
- Each request can only reach the signed-in user's own information.
- Our secret keys stay on our servers and are never included in the app.
- Your sign-in session is kept in your device's secure storage.
- Photo uploads use short-lived, single-purpose permissions.
- [Information between the app and our servers is encrypted in transit (HTTPS).]
- Session replays hide all text and images.

No system is completely secure. If we learn of a security incident affecting your information, we will notify you [and the authorities] as the law requires.

## 15. Changes to this policy

We'll update this policy when our practices change. If a change materially affects how we use your information, we'll tell you in the app [or by email] before it takes effect. The "Last updated" date shows the current version.

## 16. Contact us

[OPERATOR LEGAL NAME]
[ADDRESS]
Email: [PRIVACY EMAIL]

You can also reach us in the app: **Menu → Report App Issue**.

---

*End of draft policy.*

---

## Part D: Reviewer notes

> **Have a qualified attorney review this draft before you publish it,** for every market where PETTO is offered. Have the French and Arabic translations reviewed too. This draft was prepared from the code and is not legal advice.

### Fix in the product, or the policy can't say what users would expect

- **D1. Photos survive deletion.** Pet photos and the copied profile picture stay on ImageKit after a pet or the account is deleted (`functions.ts:37-57, 121-133, 196-212`), although the app says deletion removes "all associated data" (`en.ts:320-322`). The bracketed sentences in Sections 7 and 10 are only true once `delete-clerk-user` and `pet-deleted` delete the files. Otherwise, remove them and disclose that the files remain.
- **D2. Public photo URLs.** Section 7 discloses this honestly. Consider ImageKit private files with signed, expiring URLs, then soften Section 7.
- **D3. `idempotency_keys` outlives the account.** It has no user foreign key (`schema.ts:300-307`), so stored API responses, which can include pet data, survive account deletion. Add a cascade or a purge job, or Section 10's "deleted automatically" isn't fully true.
- **D4. Diagnostics carry more personal data than they need.**
  - `sendDefaultPii: true` (IP address), the user's email and name on every event (`_layout.tsx:40, 89`), traces for 100% of sessions, and 10% replays, with no opt-out. Under EU/UK rules, counsel may require consent or at least an opt-out. Consider dropping email and name from `Sentry.setUser` (the ID is enough to look a user up) and adding a Settings toggle.
  - The in-app note on Report App Issue (`en.ts:410-411`) mentions version, device and recent steps, but not that name and email are sent. Update it in all three languages.
- **D5. Logs and job payloads.**
  - Server logs print description excerpts and full AI results (`functions.ts:305-311`).
  - The full Clerk user record is forwarded to Inngest (`clerk+api.ts:40-49`). Forward only the ID and the fields the sync uses.
  - Both reduce what Section 10's log and processing-records retention has to cover.
- **D6. Privacy links do nothing.** The sign-in screen and About screen links are no-ops (`src/app/index.tsx:182`; `about.tsx:57, 72`). Wire them to the published page.

### Confirm before publishing

- **D7. Provider details.** For each provider: data-processing agreement, processing region, retention, and transfer mechanism (Sections 8–10). Known from code: the database is in AWS `us-east-2` and Sentry ingests in the US. Re-check both against the production configuration, not the development `.env`.
- **D8. AI provider terms (Section 5).** Confirm the provider's retention and training terms for API inputs before describing them. Keep "we don't train models" only while true.
- **D9. Production API host (Sections 8 and 14).** None is configured yet (`PLAN.md` Phase 11). Fill in the host, confirm HTTPS, and confirm its log retention.
- **D10. Jurisdiction sections.** Section 5a (EU/UK legal bases) and the bracketed rights in Section 11 depend on your markets. If you target the EU/UK you may also need an EU/UK representative. Some countries require notifying or registering with the national data-protection authority before processing. California-style disclosures only apply above legal thresholds; counsel to confirm.
- **D11. Age (Section 12).** There is no age gate. Choose the age with counsel, and match the App Store age rating and Google Play's target audience.
- **D12. Access requests.** There's no export feature, so Section 11 commits to handling requests by email within `[30]` days. Make sure you can actually produce a copy: Neon query plus ImageKit files plus Clerk record.

### Keep consistent

- **D13. Store disclosures.** Apple's privacy "nutrition label" and Google Play's Data safety form must match this policy. From this audit, the data types are:
  - Contact info (name, email)
  - User content (photos, other user content such as pet details and notes, customer-support messages and screenshots)
  - Identifiers (user ID; device push token)
  - Diagnostics (crash data, performance data, other diagnostic data such as replays)

  None of these is used for tracking or advertising.
- **D14. Website and translations.**
  - The privacy page in `legal/public/privacy/` (and `fr/`, `ar/`) has placeholder sections whose headings are close to, but not the same as, this structure. Rebuild its table of contents from the final text in all three languages.
  - The landing page's claims about the assistant, voice input and photos in notifications are inaccurate (see the Terms draft, D14). None of those features exists, so this policy doesn't describe them; add them here only when they ship.
- **D15. Terms of Service.** Keep Sections 5 (AI), 6 (reminders) and 10 (deletion) consistent with the Terms draft's Sections 8, 9 and 13.
