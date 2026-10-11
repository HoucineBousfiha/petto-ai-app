# PETTO Terms of Service: evidence, gaps and draft

> **Status: FINAL. Published on the website (`public/`) as the final version, with no "Draft" notice. These notes are working material and are never deployed.**
>
> **Update 2026-10-11: PETTO Plus.** Section 6 is now "Plans, PETTO Plus and limits": both plans' limits (`src/server/plan/limits.ts`), price and payment through the App Store or Google Play, automatic renewal and the 24-hour rule, the 7-day trial once per person, cancelling in the store, refunds from Apple or Google, what happens when Plus ends, price changes and restoring purchases; Section 13 adds that deleting the account doesn't cancel a subscription, and that PETTO Plus stops renewing if the Service ends. For the reviewer: the auto-renewal and consumer-law wording for each market (EU withdrawal right for digital content, US state auto-renewal laws), and Apple's and Google's required disclosures.
>
> **Update 2026-10-10:** the live pages now also cover snooze buttons on reminders (Sections 2 and 9).
> Prepared 2026-10-06 from the code at commit `d57df09`. Part C is the Terms text itself; Parts A, B and D are working notes for the owner and the reviewing attorney and are not to be published.

> **Published as a draft** at `public/terms/` (and `fr/`, `ar/`), with the site's URLs filled in. Change the text here and on all three pages together.

> **Update 2026-10-09: health records, vet documents, automatic health reminders and the health record PDF.** The live pages (`public/terms/`, `fr/`, `ar/`) now cover these features: Section 2 (what PETTO does), Section 3 (the health record and its PDF aren't a veterinary certificate or official proof of vaccination), Section 6 (document limits: 5 per pet, 10 MB, 20 pages, 20 reads a day, from `src/utils/document-limits.ts`), Section 7 (documents are Your Content; upload only your own pets' documents; keep the record accurate), Section 8 (document reading, reviewed before saving; the AI can misread a date) and Section 9 (reminders made from health record dates are only as accurate as those dates). Part C below hasn't been brought up to date; **the live HTML is the current text**. For the reviewer: confirm the "not an official record" wording for markets where pet health records have legal standing (travel, boarding, rabies certificates).

**Contents**

- [Part A: What the code shows](#part-a-what-the-code-shows)
- [Part B: Gaps and assumptions](#part-b-gaps-and-assumptions)
- [Part C: Draft Terms of Service](#part-c-draft-terms-of-service)
- [Part D: Reviewer notes](#part-d-reviewer-notes)

---

## Part A: What the code shows

Every finding below is backed by the cited file and lines. Where the build plan (`PLAN.md`) and the code disagree, the code wins and the disagreement is noted.

### A1. What the service is

| Finding | Evidence |
|---|---|
| A mobile app for iOS and Android named PETTO; bundle ID / package `com.houcinebousfiha.petto`. | `app.json` (`expo.name`, `ios.bundleIdentifier`, `android.package`) |
| Purpose: track a pet's everyday care (feeding, medication, exercise, grooming, appointments, custom) with reminders and history. | `src/server/ai/generate-routine.ts:7` (care types); `PLAN.md` "Context" |
| Pet profiles hold name, species, breed, birthdate, sex, weight, activity level, diet, allergies, notes, an AI summary and a photo. | `src/server/db/schema.ts:28-53` |
| Care activities are one-time or repeating (daily, weekdays, every N days), with up to 5 times a day, an optional end date and an optional early "heads-up" reminder; reminders can be turned off per activity. | `schema.ts:68-109`; `src/app/api/care/plans+api.ts:18-31` |
| Each occurrence can be completed, skipped, snoozed, rescheduled or edited; completed/skipped/missed care goes into a history log. | `src/app/api/care/occurrences/action+api.ts:21-32`; `schema.ts:151-177` |
| An in-app notification history is kept; clearing a notification deletes it. | `schema.ts:274-298` |
| The app is offered in English, French and Arabic; the server words reminders and AI output in the user's language. | `app.json` (`locales`, `expo-localization.supportedLocales`); `schema.ts:21-23` |
| Pet types come from a fixed list in the app (dogs, cats, birds, rabbits, etc.) plus free text. | `src/utils/pet-details.ts:47` |
| **Not live (UI only):** the AI assistant chat is a static sample conversation. | `src/app/(tabs)/assistant.tsx:60-61` ("A static preview… until the assistant is wired up"); `PLAN.md` Phase 8: assistant prompt, context, tools and `api/assistant` all unchecked |
| **Not live:** "Continue with Email" sign-in has no handler. | `src/app/index.tsx:114-125` (no `onPress`) |
| **Not live:** voice input on the Add a pet screen. | `src/app/pet/new.tsx:377` ("Voice input isn't wired up yet: the button is only shown") |
| **Not live:** Health Records ("coming soon"); Help Center, Privacy Center and Rate menu items have no action. | `src/components/MenuSheet.tsx:122, 154-168` |

### A2. Accounts and authentication

| Finding | Evidence |
|---|---|
| Sign-in only via Apple or Google, through Clerk SSO. | `src/app/index.tsx:18, 29-50, 129-163` |
| Every API request requires a Clerk session token verified server-side; the user record must exist in the database. | `src/server/auth.ts:28-46, 50-77` |
| User records are created and updated from Clerk webhooks (signature-verified). The app stores email, first and last name and a profile picture copied to ImageKit `/users`. | `src/app/api/webhooks/clerk+api.ts:23-50`; `src/server/inngest/functions.ts:37-88` |
| The user's time zone and app language are recorded (for scheduling and reminder wording). | `schema.ts:20-23`; `src/app/api/pets+api.ts:125-132`; `src/app/api/push-tokens+api.ts:20-24` |
| No age gate, age question or parental-consent flow anywhere. | Repo-wide search; sign-in screen `src/app/index.tsx` |
| The sign-in screen says "By continuing, you agree to our Terms of Service and Privacy Policy", **but both links do nothing**. The About screen's Terms and Privacy rows are placeholders too. | `src/app/index.tsx:171-187` (`onPress={() => {}}` at 174 and 182); `src/i18n/messages/en.ts:147-151`; `src/app/about.tsx:55-57, 72` |

### A3. Price, billing and limits

| Finding | Evidence |
|---|---|
| No payment, subscription or in-app-purchase code or dependency. Payments are out of scope for v1. | `package.json` (no billing SDK); `PLAN.md:64` |
| The Account screen shows "Free plan", "Subscription: Free", "Billing history: No payments yet" as **static text**. | `src/app/profile.tsx:25, 181-204`; `en.ts:304-310` |
| **Enforced limit:** at most 3 active (non-deleted) pets per account; the API refuses the 4th ("limit of 3 pets on the free plan"). | `src/server/caps.ts:5-21`; `src/app/api/pets+api.ts:84-91` |
| **Enforced field limits:** pet name ≤100, notes ≤2000, diet/allergies ≤500, AI description 5–500 characters, activity title ≤100, ≤5 times a day. | `src/app/api/pets+api.ts:29-58`; `src/app/api/pets/ai-parse+api.ts:13-18`; `src/app/api/care/plans+api.ts:18-31` |
| **Shown but not enforced:** "Assistant messages 0 / 25 per day" (static constants). PLAN.md says 20/day. | `src/app/profile.tsx:25-27, 189-190, 267-311`; `PLAN.md:251, 664` |
| No rate limit on the AI description endpoint (only the 500-character cap). | `src/app/api/pets/ai-parse+api.ts:20-52` |

### A4. User content

| Finding | Evidence |
|---|---|
| Users add pet details, free-text descriptions, notes, photos, care activities and their history. | `schema.ts:28-177` |
| Photos are uploaded straight from the device to ImageKit with a short-lived server-signed token (10 min) and stored with unique file names. | `src/app/api/imagekit/auth+api.ts:4-7`; `src/server/imagekit.ts:9-18`; `src/utils/imagekit.ts:19-66` |
| Photos are shown through ImageKit CDN URLs (no signed or expiring URL), so anyone who has a photo's URL can open it. | `src/utils/imagekit.ts:68-123`; `schema.ts:46-47` (`photo_url` stored) |
| AI descriptions are kept in `pet_ai_jobs` with the AI result until the account is deleted. | `schema.ts:55-66`; `src/app/api/pets/ai-parse+api.ts:24-31` |
| Issue reports ("Report App Issue") send the message, optional screenshot, app version, device and recent steps to Sentry, linked to a session replay if one exists. | `src/components/ReportIssueSheet.tsx:62, 114-129`; `en.ts:391-417` |

### A5. AI features

| Finding | Evidence |
|---|---|
| Model: Anthropic Claude Sonnet 5.5 (`claude-sonnet-5-5`), called server-side only. | `src/server/ai/client.ts:3-13` |
| **Description → profile:** the owner's description is sent to Anthropic to extract fields and write a 1–2 sentence summary; the prompt forbids inventing details. | `src/server/ai/parse-pet.ts:25-52, 64-78` |
| **Starting routine:** when a pet is created, its details plus the description or routine answers go to Anthropic to propose up to 10 care plans; the prompt forbids inventing medical details or doses. | `src/server/inngest/functions.ts:159-172`; `src/server/ai/generate-routine.ts:19-51, 130-140` |
| **AI plans go live automatically** when the pet was described or the routine questions were answered: they're inserted as active plans and reminders are synced. There's no per-item confirmation (the done screen says "Based on what you told us · Edit anytime"). This contradicts PLAN.md ("never live rows"). | `src/server/inngest/care-functions.ts:39, 98-137, 183-188`; `en.ts:619-625` |
| If AI fails, deterministic rule-based defaults are used instead. | `care-functions.ts:87-96, 140-181`; `src/server/care/suggestion-rules.ts` |
| Server logs print the start of each description and the full AI result. | `src/server/inngest/functions.ts:305-311` |
| The app's own disclaimer: "PETTO isn't a veterinarian." | `en.ts:267`; `assistant.tsx` |

### A6. Reminders

| Finding | Evidence |
|---|---|
| Reminders are planned every 30 minutes and delivered at their time by background jobs (Inngest), then sent through the Expo Push API to Google FCM / Apple APNs. Retries exist; delivery isn't guaranteed. | `src/server/inngest/reminder-functions.ts:123-132, 470-491`; `src/server/notifications/expo-push.ts:1-10` |
| Devices that are no longer registered are removed automatically. | `reminder-functions.ts:398, 446` |
| Activities keep the time zone they were created in. | `schema.ts:82` (`care_plans.timezone`); `PLAN.md` Assumption 1 |
| Signing out removes the device's push token (best effort, with timeout). | `src/app/profile.tsx:55`; `src/hooks/use-push-notifications.ts:215-227`; `src/app/api/push-tokens+api.ts:77-85` |

### A7. Third-party services

| Service | Role | Evidence |
|---|---|---|
| Apple / Google | Sign-in (SSO); app distribution; push delivery (APNs/FCM) | `src/app/index.tsx:18`; `expo-push.ts:1-3`; `eas.json` |
| Clerk | Authentication, user accounts | `src/server/auth.ts`; `app.json` plugins |
| Neon (Postgres) | Database | `src/server/db/index.ts` |
| Inngest | Background jobs (user sync, AI, reminders) | `src/server/inngest/*` |
| Anthropic | AI processing | `src/server/ai/client.ts` |
| ImageKit | Photo storage and delivery | `src/server/imagekit.ts`; `src/utils/imagekit.ts` |
| Expo | Push notification relay; builds and updates | `expo-push.ts`; `eas.json` |
| Sentry | Errors, performance, session replay (10% of sessions; masked), issue reports; sends user ID, email and name | `src/app/_layout.tsx:38-55, 81-89` |
| Cloudflare | Hosts the website / legal pages | `legal/wrangler.jsonc` |

Apple's and Google's terms apply to users directly (their accounts, the stores). Anthropic's usage policies govern how the AI may be used through the app. The others process data on PETTO's behalf; their terms bind the operator, not users.

### A8. Deletion, suspension and termination

| Finding | Evidence |
|---|---|
| Users can delete their account in-app (two confirmations). This deletes the Clerk user; the webhook then deletes the user row and the database cascades to pets, plans, overrides, logs, suggestions, AI jobs, push tokens, reminder records and notifications. | `src/app/profile.tsx:60-101`; `src/server/inngest/functions.ts:121-133`; `schema.ts` (all `onDelete: "cascade"`) |
| Deleting a pet archives it at once, then a job hard-deletes it (cascading to its data). | `src/app/api/pets/[id]+api.ts:84-113`; `functions.ts:196-212` |
| **Gap:** photos and the copied profile picture are **not** deleted from ImageKit when a pet or the account is deleted. Files are only deleted when a photo is replaced or removed. Yet the app tells users deletion removes "all associated data". | `functions.ts:231-289` (only calls to `deleteFromImageKit`, at 253 and 282); `functions.ts:37-57`; `en.ts:320-322` |
| Copies outside the database persist under each provider's retention: Sentry events and replays, Inngest event payloads (which include descriptions), server logs. | `_layout.tsx:38-55`; `src/app/api/pets/ai-parse+api.ts:35-43`; `functions.ts:305-311` |
| No in-code suspension, ban or inactivity mechanism. The operator can still ban or delete users from the Clerk dashboard (deletion triggers the same cascade). | Repo-wide search; `src/app/api/webhooks/clerk+api.ts:47-48` |
| No data-export feature. | Repo-wide search |

### A9. Intellectual property

| Finding | Evidence |
|---|---|
| The repo's `LICENSE` is Expo's MIT starter licence ("Copyright (c) 2015-present 650 Industries, Inc."), not PETTO's own. | `LICENSE` |
| App artwork (logo, illustrations, care illustrations, pet avatars) is served from the operator's ImageKit account. | `src/utils/app-images.json`; AGENTS.md "App Images" |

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

The code can't settle these. Each one is a placeholder in Part C; the assumption in force is labelled so you can correct it.

| # | Gap | Placeholder | Assumption used in the draft |
|---|---|---|---|
| B1 | Who operates PETTO: company or individual; legal name; address | `[OPERATOR LEGAL NAME]`, `[ENTITY DESCRIPTION]`, `[ADDRESS]` | Draft works for either; pick one. |
| B2 | Contact email for legal and support | `[CONTACT EMAIL]` | None exists in the code. In-app "Report App Issue" is mentioned as a second route. |
| B3 | Governing law and courts | `[GOVERNING LAW]`, `[COURTS]` | Courts, not arbitration; no class-action waiver; mandatory consumer protections preserved. |
| B4 | Minimum age | `[MINIMUM AGE]` | No age gate exists; the draft states an age without claiming the app verifies it. |
| B5 | Countries where offered | `[COUNTRIES]` (optional) | Clause bracketed. |
| B6 | Pricing and refunds | none | Free; no paid features at launch, so no paid-terms or refund section. Add one before any paid feature. |
| B7 | Liability cap amount | `[AMOUNT]` | Greater of fees paid in 12 months (currently zero) or a fixed amount. |
| B8 | Indemnity | bracketed section | Included, limited "to the extent permitted by law"; may need removal for consumer markets (see D11). |
| B9 | Notice period for changes; notice channel | `[30]` days | In-app notice; email bracketed (the app sends no email today). |
| B10 | Which language version prevails | `[English]` | English prevails except where local law requires otherwise. |
| B11 | Assistant at launch | n/a | The assistant is **not** live, so the Terms don't describe it. An insert-ready clause is in D3. |
| B12 | Personal vs. commercial use (e.g. pet sitters) | `[personal, non-commercial]` | Personal use only. |
| B13 | Website and privacy policy URLs | `[PRIVACY POLICY URL]` | The site's `/privacy/` page, once on its final domain. |
| B14 | Effective date | `[EFFECTIVE DATE]` | Set it when you publish. |

---

## Part C: Draft Terms of Service

*Everything below this line is the proposed public text. Square brackets mark choices still to make.*

---

# PETTO Terms of Service

**Effective date:** [EFFECTIVE DATE]
**Last updated:** [DATE]

## 1. About these Terms

These Terms of Service ("Terms") are an agreement between you and [OPERATOR LEGAL NAME] ([ENTITY DESCRIPTION, e.g. "a company registered in [COUNTRY] under number [NUMBER]" or "an individual developer based in [COUNTRY]"], "we", "us"). They govern your use of the PETTO mobile app for iPhone and Android and the services we provide through it (together, the "Service").

By creating an account or using the Service, you agree to these Terms. If you don't agree, please don't use the Service.

Our [Privacy Policy]([PRIVACY POLICY URL]) explains how we collect and use personal information. Please read it alongside these Terms.

## 2. What PETTO does

PETTO helps you organize the everyday care of your pets. With the Service you can:

- create a profile for each pet, by filling in a form or by describing your pet in your own words for PETTO's AI features to turn into a profile (see Section 8);
- plan care activities, such as feeding, medication, exercise, grooming and appointments, as one-time or repeating activities;
- receive reminders for those activities on your device, including optional early reminders before an activity;
- mark activities as done or skipped, snooze or reschedule them, and look back at your pets' care history; and
- add photos of your pets.

The Service is available in English, French and Arabic.

Features shown in the app as previews, samples or "coming soon" are not part of the Service until we make them available. These Terms do not promise that we will.

## 3. PETTO is not a veterinarian

PETTO does not provide veterinary, medical or other professional advice, diagnosis or treatment. Nothing in the Service replaces the advice of a qualified veterinarian. That includes pet profiles and summaries, suggested routines, care activities and reminders.

- Always follow your veterinarian's instructions about your pet's diet, medication, doses and treatment.
- If your pet may be unwell, injured or in danger, contact a veterinarian or an emergency animal service straight away. Don't wait for, or rely on, the Service.
- You remain responsible for the care and wellbeing of your pets.

## 4. Who can use PETTO

You must be at least [MINIMUM AGE] years old, and able to form a binding contract where you live, to use the Service. [If you are under the age of majority where you live, you may use the Service only with the permission of a parent or legal guardian who agrees to these Terms on your behalf.]

[The Service is intended for use in [COUNTRIES].] You may not use the Service if the law prohibits you from doing so, or if we have previously ended your account for breaking these Terms.

## 5. Your account

- **Signing in.** You can create a PETTO account with your email address, a username and a password, or sign in with your Apple account or your Google account. We use an authentication provider to manage sign-in. If you use email, we send one-time codes to your email address to confirm it and to protect your account, for example when you reset your password. If you use Apple or Google, we never receive your Apple or Google password, and we receive basic details from that account, such as your name, email address and profile picture, as described in our Privacy Policy.
- **One person, one account.** Your account is for you. Don't share it with anyone or let them use it, and don't transfer it.
- **Security.** You are responsible for what happens under your account, and for keeping your device, your password and your email account secure (or your Apple or Google account, if you sign in with one). Choose a strong password you don't use anywhere else, and don't share it. Tell us at [CONTACT EMAIL] as soon as you can if you think someone has used your account without your permission.
- **Apple and Google accounts.** Your Apple or Google account is governed by Apple's or Google's own terms, not ours.

## 6. Price and limits

- **The Service is currently free.** We don't currently offer paid plans or in-app purchases, and we will never charge you without your express agreement. If we introduce paid features, we will show you the price and any additional terms before you buy, and the choice to buy will be yours.
- **Limits.** To keep the Service reliable, we set limits on how it can be used. Currently you can keep up to three pet profiles at a time, and descriptions, notes and other fields have the maximum lengths shown in the app. We may change these limits over time. [If we lower a limit in a way that affects information you have already added, we will tell you before the change takes effect.]

## 7. Your content

"Your Content" is the information you add to the Service. That includes your pets' profiles and details, the descriptions and notes you write, your photos, your care activities and their history, and anything you send us in an issue report, including screenshots.

- **You own Your Content.** These Terms don't transfer ownership of it to us.
- **Permission you give us.** You give us a worldwide, non-exclusive, royalty-free licence to host, store, copy, process, transmit, adapt (for example, resize a photo) and display Your Content. This licence covers only what's needed to provide the Service to you, help you when you ask, keep the Service secure and comply with the law. It includes sharing Your Content with the service providers who run parts of the Service for us (Section 10). The licence ends when Your Content is deleted from the Service, except for copies we may keep as described in Section 13 and in our Privacy Policy.
- **Your responsibility.** You must have the right to share everything you add, including photos. Your Content must not be unlawful or infringe anyone else's rights. PETTO is about your pets, so please don't put sensitive information about yourself or other people in descriptions or notes.
- **Feedback.** If you send us ideas, suggestions or reports (for example, through "Report App Issue" in the app), we may use them to improve PETTO without any obligation to you.

## 8. AI features

- **What they do.** When you describe your pet in your own words, PETTO sends your description to our AI provider. The AI pulls out profile details, such as species, breed, age and diet, and writes a short summary. When you add a pet, PETTO also sends your pet's details, plus your description or your answers about its routine if you gave them, to the AI provider to suggest a starting care routine.
- **Suggested routines can start right away.** If you add a pet by describing it, or answer the routine questions while adding it, the suggested activities are added to your pet's care plan straight away, with reminders on. Please review them, and change or delete anything that isn't right for your pet. You can edit any activity at any time.
- **AI can be wrong.** AI output is generated automatically. It can be inaccurate or incomplete, or not right for your pet. For example, it can misread a detail, pick times you didn't intend, or suggest an activity your pet doesn't need. We instruct our AI provider's model not to invent medical details, but we can't guarantee the result. AI output is not veterinary advice (Section 3). Never rely on it for medication, doses or treatment timing: use your veterinarian's instructions.
- **Fair use of AI features.** Use the AI features only to describe and care for your pets. Don't try to make them produce content that is harmful, unlawful or unrelated to your pet's care. When you use them, you also agree to follow our AI provider's usage policies [link: AI PROVIDER USAGE POLICY URL].
- **AI output is yours to use.** Profile details, summaries and activities the AI adds to your pet's profile are treated as Your Content.

## 9. Reminders

- **How they work.** Our servers send reminders through a push notification service, which passes them to Apple's or Google's notification systems for delivery to your device.
- **They can fail.** Reminders depend on things outside our control: your notification permissions and device settings (including Focus, Do Not Disturb and battery-saving modes), your internet connection, your device, and Apple's, Google's and other providers' services. A reminder can be late or may not arrive at all.
- **Don't rely on them alone.** Reminders are a convenience, not a guarantee. For time-sensitive care, especially medication and appointments, don't rely on PETTO as your only way of remembering.
- **Time zones.** Activities are scheduled in the time zone recorded when you set them up and don't adjust automatically when you travel. Check your pet's schedule if you change time zone.
- **Your control.** You can turn reminders off for any activity in the app, or for PETTO entirely in your device settings. Signing out of PETTO on a device normally stops reminders to that device.

## 10. Other companies' services

The Service relies on other companies:

- **Apple and Google** provide sign-in, distribute the app through the App Store and Google Play, and deliver notifications. Your use of your Apple or Google account, and of their app stores, is governed by their terms.
- **Service providers** run parts of the Service on our behalf: account sign-in, data storage, background processing, photo storage and delivery, notification delivery, AI processing, and error reporting and diagnostics. Our Privacy Policy lists them and explains what information they receive.

We are not responsible for services we don't control. Their availability can affect the Service.

## 11. Rules for using PETTO

When using the Service, you agree not to:

- use it for anything unlawful, or for anything other than the [personal, non-commercial] care of your pets;
- add content you don't have the right to share, or content that is unlawful or infringes anyone's rights;
- access the Service other than through the PETTO app, or use bots, scripts or other automated means to access our servers or AI features;
- try to get around limits we set, or to access information or accounts that aren't yours;
- interfere with or disrupt the Service, test or probe its security without our written permission, or introduce viruses or other harmful code;
- copy, modify, reverse engineer or decompile the app, except where the law or an open-source licence that applies to part of the app allows it;
- misuse the AI features (Section 8) or send spam or abusive reports through "Report App Issue"; or
- give false information about yourself or pretend to be someone else.

## 12. Our intellectual property

- The Service belongs to us or our licensors and is protected by intellectual-property laws. That includes the app, its design, the PETTO name and logo, its illustrations and pet avatars, and its text. Apart from Your Content, these Terms don't give you any rights in the Service other than the licence below.
- We give you a personal, limited, non-exclusive, non-transferable and revocable licence to download and use the PETTO app on devices you own or control, for your [personal, non-commercial] use, in line with these Terms and the rules of the app store you got it from.
- The app includes open-source software components, each licensed under its own terms. Nothing in these Terms limits your rights under those licences.
- Please don't use the PETTO name or logo without our permission.

## 13. Deleting your account, and ending the Service

- **You can leave at any time.** You can stop using the Service whenever you like. To delete your account, go to Account → Delete account in the app.
- **What deletion removes.** Deleting your account deletes your sign-in account and, with it, your account record and your pets' data in our database: profiles, care plans, care history, suggestions, notifications and device registrations. [Your pets' photos and your profile picture are also deleted from our photo-storage provider.] Deletion is permanent and can't be undone. Some information may remain for a limited time in backups, logs and our service providers' systems, as described in our Privacy Policy.
- **Deleting a pet** removes its profile, care plans and care history [and its photo].
- **When we may suspend or end your access.** We may suspend or end your access to the Service, or delete your account, if:
  - you seriously or repeatedly break these Terms;
  - we must do so to comply with the law; or
  - your use creates a risk of harm to others, to the Service or to us.

  Where appropriate and allowed by law, we will tell you why [and give you a chance to fix the problem first].
- **If we stop offering PETTO.** We may stop offering the Service. If we do, we will give you at least [30] days' notice in the app where reasonably possible.
- **What continues after the end.** Sections 3, 7 (Feedback), 8 (AI can be wrong), 9 (They can fail), 12, 15, 16, [17,] 18 and 21 continue to apply after your account ends.

## 14. Changes to PETTO and to these Terms

- **The Service.** We are actively developing PETTO, and we may add, change or remove features and limits.
- **These Terms.** We may update these Terms from time to time. If a change materially affects you, we will tell you in the app [or by email to the address on your account] at least [30] days before it takes effect. Changes needed for legal reasons, or that only concern new features, may take effect sooner. The "Last updated" date shows the current version. If you don't agree with a change, stop using the Service and delete your account before it takes effect. If you keep using the Service after a change takes effect, you accept the updated Terms.

## 15. No warranties

To the fullest extent permitted by law, the Service is provided "as is" and "as available", without warranties of any kind, express or implied. That includes warranties of merchantability, fitness for a particular purpose and non-infringement. In particular, we do not promise that:

- reminders will be delivered on time, or at all;
- AI output will be accurate, complete or right for your pet; or
- the Service will be uninterrupted, error-free or secure, or that your information will never be lost.

Some places don't allow these exclusions. Nothing in these Terms limits rights you have as a consumer that the law doesn't allow to be waived.

## 16. Limits on our liability

To the fullest extent permitted by law:

- we are not liable for any indirect, incidental, special, consequential or punitive damages, or for loss of data, profits, revenue or goodwill;
- [we are not liable for losses arising from a late or missed reminder, from AI output, or from your reliance on the Service instead of the advice of a veterinarian;] and
- our total liability for all claims relating to the Service is limited to the greater of (a) the amount you paid us for the Service in the 12 months before the claim and (b) [AMOUNT].

Nothing in these Terms excludes or limits liability that cannot be excluded or limited by law, such as liability for fraud, or for death or personal injury caused by negligence.

## [17. Indemnity]

[To the extent permitted by law, you agree to indemnify us against claims, losses and reasonable costs (including legal fees) brought by third parties. This applies where they arise from Your Content, your breach of these Terms or your violation of the law or of someone else's rights.]

## 18. Governing law and disputes

- **Talk to us first.** If you have a problem with the Service, please contact us at [CONTACT EMAIL]. Most issues can be resolved quickly. We will both try in good faith to resolve a dispute informally for [30] days before going to court.
- **Governing law.** These Terms are governed by the laws of [GOVERNING LAW], without regard to its conflict-of-law rules.
- **Courts.** The courts of [COURTS] have [exclusive / non-exclusive] jurisdiction over disputes about these Terms or the Service.
- **Your rights as a consumer.** If you use the Service as a consumer, you keep any protection the mandatory laws of your country of residence give you. Where those laws allow, you may also bring a claim in the courts where you live.

## 19. App store terms

**Apple.** If you downloaded PETTO from Apple's App Store:

- these Terms are between you and us, not Apple, and we, not Apple, are responsible for the app and its content;
- Apple has no obligation to provide maintenance or support for the app;
- if the app fails to meet any applicable warranty, you may notify Apple, and Apple may refund the price you paid for it (if any). To the extent permitted by law, Apple has no other warranty obligation for the app;
- we, not Apple, are responsible for any claims relating to the app or your use of it, including product-liability claims, claims that the app fails to meet legal or regulatory requirements, and consumer-protection claims;
- if anyone claims that the app or your use of it infringes their intellectual property, we, not Apple, are responsible for dealing with that claim;
- you confirm that you are not located in a country subject to a U.S. government embargo or designated as "terrorist supporting", and that you are not on any U.S. government list of prohibited or restricted parties;
- you must also comply with any third-party terms that apply when you use the app (for example, your mobile carrier's); and
- Apple and its subsidiaries are third-party beneficiaries of these Terms and may enforce them against you.

**Google.** If you downloaded PETTO from Google Play, your use is also subject to Google Play's terms.

## 20. Languages

These Terms are available in English, French and Arabic. If the versions differ, the [English] version applies, except where the law of your country requires otherwise.

## 21. General

- **Entire agreement.** These Terms and our Privacy Policy are the whole agreement between you and us about the Service.
- **Severability.** If any part of these Terms is found unenforceable, the rest stays in effect.
- **No waiver.** If we don't enforce a right, that doesn't mean we've given it up.
- **Transfer.** You may not transfer your rights under these Terms. We may transfer ours in connection with a merger, acquisition or sale of the Service, as long as your rights under these Terms are not reduced; we will tell you if this happens.
- **Events beyond our control.** We are not responsible for delays or failures caused by events beyond our reasonable control, including failures of internet, notification or cloud services.
- **Third-party beneficiaries.** Apart from Apple (Section 19), no one else has rights under these Terms.

## 22. Contact us

[OPERATOR LEGAL NAME]
[ADDRESS]
Email: [CONTACT EMAIL]

To report a problem with the app, you can also use **Menu → Report App Issue** in PETTO.

---

*End of draft Terms.*

---

## Part D: Reviewer notes

> **Have a qualified attorney review this draft before you publish it,** in each jurisdiction where PETTO is offered. Have the French and Arabic translations reviewed too. This draft was prepared from the code and is not legal advice.

### Fix in the product before publishing (the Terms depend on these)

- **D1. Make agreement to the Terms work.** The sign-in screen says "By continuing, you agree to our Terms of Service and Privacy Policy", but both links do nothing (`src/app/index.tsx:174, 182`), and the About screen's rows are placeholders (`src/app/about.tsx:55-57, 72`). Link both to the published pages before launch. Ask counsel whether the "by continuing" notice is enough, or whether an explicit checkbox or "Agree" step is needed in your target markets.
- **D2. Photo deletion.** Deleting a pet or an account doesn't delete files on ImageKit: pet photos in `/pets` and the copied profile picture in `/users` (`functions.ts:37-57, 121-133, 196-212`; deletion only at `:253, :282`). The app already tells users deletion removes "all associated data" (`en.ts:320-322`). Either delete the files in the `delete-clerk-user` and `pet-deleted` jobs and keep the bracketed text in Section 13, or remove that text and correct the in-app message. Fixing the code is recommended.
- **D3. The assistant isn't live, but the app shows it as if it were.** The Assistant tab shows a sample conversation with no "preview" label (`assistant.tsx:60-61`), and the Account screen shows "0 / 25 assistant messages" (`profile.tsx:25-27`). The Terms describe only features that work. Before launch, label or hide the tab and the usage card. When the assistant ships, add this to Section 8 (and reconcile 25 vs. 20 messages, `PLAN.md:251`):

  > **PETTO Assistant.** The assistant answers questions about your pet using your pet's profile, care plans and recent care history, which we send to our AI provider with your message. It can suggest care activities, but it adds nothing to your pet's care until you confirm. It can make mistakes and is not a veterinarian. You can send up to [N] messages a day; the count resets daily.

- **D4. AI plans go live without confirmation.** This contradicts PLAN.md's design (`care-functions.ts:98-137`). Section 8 discloses it accurately. If you'd rather require confirmation (the safer design for medication), change the code and simplify Section 8.

### Check the wording

- **D5. Minimum age (Section 4).** There's no age gate. Pick the age with counsel, considering children's-privacy law and the age of digital consent in your markets, plus the App Store and Play age ratings. If the app may reach young children, children's-privacy obligations apply that this draft doesn't cover.
- **D6. Suspension (Section 13).** Nothing in the code suspends users; you'd use Clerk's dashboard (ban or delete, which triggers the same deletion cascade). That's enough to support the clause; just know it's a manual process.
- **D7. Licence file.** The repo's `LICENSE` is Expo's MIT starter licence under 650 Industries' copyright. Replace it with your own licence or proprietary notice so it doesn't undercut Section 12. If the GitHub repo is public, the source is visible regardless.
- **D8. AI provider policy.** Confirm the current link and flow-down requirements of Anthropic's usage policy under your API agreement for Section 8.
- **D9. Apple terms (Section 19).** These are the points Apple requires in a custom licence agreement. If you use Apple's standard licence agreement instead, counsel may shorten this section.
- **D10. Personal vs. commercial use.** Sections 11 and 12 assume personal use. If you want pet sitters, shelters or businesses to use PETTO, change both sections.
- **D11. Consumer-law limits.** The indemnity (Section 17), the bracketed exclusion in Section 16 for missed reminders and AI output, and the liability cap may be unenforceable or restricted for consumers in some jurisdictions (e.g. EU/UK unfair-terms rules). Keep, narrow or remove them on counsel's advice.

### For the Privacy Policy (not the Terms), but found during this audit

- **D12. Data and providers to disclose:**
  - Sentry receives user ID, email and name, records 10% of sessions as masked replays, plus every session with an error (`_layout.tsx:38-55, 89`). Check consent requirements for this in your markets.
  - Pet descriptions are stored in `pet_ai_jobs` and printed to server logs, along with AI results (`functions.ts:305-311`).
  - Inngest event payloads carry descriptions.
  - Pet photo URLs are public CDN links.
  - Timezone, app language, device name and platform are stored for reminders (`push-tokens+api.ts:20-24`).
  - Provider list: Clerk, Neon, Inngest, Anthropic, ImageKit, Expo, Sentry, Apple/Google, Cloudflare (website), plus the production API host once chosen (`PLAN.md` Phase 11).
- **D13. Data access and export.** There's no export feature, so the Terms promise none. Access and portability requests (where the law grants them) would be handled on request; say so in the Privacy Policy.

### Keep in sync

- **D14. Landing page.** The website in `legal/public` currently presents the AI assistant, voice input and pet photos in reminder notifications as working features. None of the three is live in the code. Align the site with this audit before publishing either one.
- **D15. Translations.** The app and site use English, French and Arabic. Translate the final Terms into French and Arabic (Modern Standard Arabic) with legal review, and keep Section 20's prevailing-language rule consistent across all three.
