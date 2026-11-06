# Publishing PETTO on the App Store

A first release, step by step, in order: each step needs the ones before it. Tick the boxes
as you go.

## The two env files

| File | For | Change it? |
|---|---|---|
| `.env` | Development (`npx expo start`, test database, Clerk test keys, Inngest Dev Server) | **No**, leave it as it is |
| `.env.production.local` | Production (the App Store app and the server on EAS Hosting) | **Yes**: replace every `<...>` |

`.env.production.local` is gitignored. The server doesn't read it directly. Upload it to EAS
with `node scripts/push-production-env.mjs`, which you can run again after every change.

## Accounts

The production services are opened with the **PETTO email** (petto.ai.contact@gmail.com), so
everything about the live app is in one place:

| Service | Account | Used for |
|---|---|---|
| Neon | PETTO email | The production database ✅ |
| Inngest | PETTO email | Background jobs and reminders ✅ |
| Clerk | PETTO email | Sign-in (a new application, see step 4) |
| Apple Developer / App Store Connect | Your Apple ID (team `PTSLRDC539`) | The app, its subscriptions, TestFlight |
| Expo / EAS (`houcine-expo`) | Existing | Builds, hosting the server |
| Sentry | Dev account (`imhcndev`, project `petto-ai-app`) | Errors and crashes; 4 production alerts ✅ (moved 2026-10-15) |
| RevenueCat, ImageKit, Resend, Anthropic | Existing | Same as in development; they can stay where they are |

## How the pieces fit

```
iPhone (store build) ──HTTPS──▶ EAS Hosting  https://pettoai.expo.app/api/...
                                   ├──▶ Neon (production)
                                   ├──▶ Clerk (production instance)
                                   ├──▶ Claude, ImageKit, Resend, RevenueCat, Sentry
                                   └──◀▶ Inngest Cloud (calls /api/inngest for each job)
```

---

## Step 1 — Neon database ✅

- [x] `DATABASE_URL` in `.env.production.local` (pooled, `sslmode=require`).
- [x] **Create the tables** (done 2026-10-15: 28 migrations, 20 tables): run the migrations against the production URL:
  ```bash
  DATABASE_URL="$(grep '^DATABASE_URL=' .env.production.local | cut -d= -f2-)" npm run db:migrate
  ```
  Check: Neon console (PETTO email) → the project → **Tables**: `users`, `pets`, `care_plans`…

## Step 2 — Inngest ✅ (keys in place)

- [x] `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` from the **Production** environment.
- Connecting Inngest to the server comes in step 8.

## Step 3 — Apple: start now, it's slow

1. [x] Apple Developer Program active ($99 a year): https://developer.apple.com/account →
       Membership shows it active. Updated developer agreement accepted (Free Apps: Active).
2. [ ] https://appstoreconnect.apple.com → **Business** (Agreements, Tax, and Banking): accept
       **Paid Apps**, add a bank account, fill in the tax forms. Subscriptions can't be sold or
       reviewed until Apple shows them **Active**, which takes 1–3 days.
       - [x] Paid Apps agreement accepted (2026-10-15; "Pending User Info" until bank and tax pass)
       - [x] Bank account: CIH Bank, Morocco, currency MAD (2026-10-15; processing, 24 h lock)
       - [ ] Legal entity address: fix it to match the ID card (Lot Essediq N 347, Mohammedia,
             Casablanca-Settat 28830; pick **Entered Address**). The first edit didn't stick
       - [ ] W-8BEN, **after** the address fix (line 3 comes from the legal entity and the form
             can't be changed after Submit): treaty Morocco, Article 12, 10%, "Income from the
             sale of applications"
       - [ ] EU trader status (Digital Services Act): trader, PETTO email; shown publicly in the EU
       - [ ] App Store Small Business Program (15% instead of 30%), once Paid Apps is accepted

## Step 4 — A domain

- [x] **`pettoai.app`**, bought 2026-10-15 at Cloudflare Registrar (DNS on Cloudflare). Clerk
      needs it for production (`clerk.pettoai.app`), and Resend for emails. Keep auto-renew on:
      if it expires, sign-in stops working.
- [x] **The website on the domain:** `legal/wrangler.jsonc` lists `pettoai.app` and
      `www.pettoai.app` as custom domains; the app's link and the privacy pages already use
      `https://pettoai.app`. The Worker moves to the **PETTO email's** Cloudflare account (the one
      that owns the domain): `npx wrangler logout`, `npx wrangler login` with the PETTO email,
      `cd legal && npx wrangler deploy`, check https://pettoai.app/privacy/, then delete the old
      Worker `www` (www.petto.workers.dev) in the personal account. Deployed 2026-10-15.
      Use the `pettoai.app` addresses everywhere from now on (Google, App Store Connect).

## Step 5 — Clerk (PETTO email account)

The Clerk account is new, so you start with a new application; your old development one stays
for `.env`.

1. [x] https://dashboard.clerk.com (signed in with the PETTO email) → **Create application** →
       name **PETTO** → turn on **Email**, **Username**, **Google** and **Apple** → Create.
       Then **Configure → User & authentication**, matching the app's sign-up screen (email,
       username, password, then a code by email):
       - **Email:** on, required, **Verify at sign-up** with **Email verification code**, usable
         to sign in.
       - **Username:** on, required, usable to sign in.
       - **Password:** on.
       - Phone: off.
2. [x] The button at the top says **Development**. Click it → **Create production instance** →
       use the **development settings** → domain **`pettoai.app`**.
3. [x] **Configure → Domains**: Clerk lists some **CNAME records**. Add each at your domain's DNS
       page (on Cloudflare: **DNS only**, grey cloud). Wait until all show **Verified**.
4. [x] **Configure → Native applications** → **Add** iOS: Team ID `PTSLRDC539`, Bundle ID
       `com.houcinebousfiha.petto`. In **Allowlist for mobile SSO redirect**, add
       `petto://sso-callback`.
5. [x] **Apple sign-in:** Configure → **SSO connections** → Apple. Clerk asks for four values, all
       from https://developer.apple.com/account/resources:
       - **Apple Team ID**: `PTSLRDC539`.
       - **Apple Services ID**: Identifiers → **+** → Services IDs → e.g.
         `com.houcinebousfiha.petto.signin` → enable **Sign in with Apple** → Configure: primary
         App ID = PETTO, domain and **Return URL** = the values Clerk shows on its Apple page.
       - **Apple Key ID** and **Private Key**: Keys → **+** → name "PETTO Sign in with Apple" →
         tick **Sign in with Apple** → Configure → PETTO → Register → **Download** the `.p8` (only
         once) and note its Key ID. Paste the `.p8` file's contents into Clerk.
       Done 2026-10-15: Services ID `com.houcinebousfiha.petto.signin`, Key ID `VWRWDX8S67` (the
       `.p8` is kept outside the project). Also register Clerk's **Email Source for Apple Private
       Email Relay** (`bounces+…@clkmail.pettoai.app`, on Clerk's Apple page) in Apple's
       **Services → Sign in with Apple for Email Communication**, so emails reach people who
       hid their address.
6. [x] **Google sign-in:** Configure → SSO connections → Google → **Use custom credentials**. In
       https://console.cloud.google.com (PETTO email), create a project "PETTO", then:
       - **APIs & Services → OAuth consent screen**: app name PETTO, support email, your privacy
         policy URL → then **Publish app** (otherwise only test users can sign in).
       - **Credentials → Create credentials → OAuth client ID → Web application** →
         **Authorized redirect URIs** = the URI Clerk shows on its Google page → Create.
       - Paste the **Client ID** and **Client secret** into Clerk.
       Done 2026-10-15: Google Cloud project "PETTO" (PETTO email), web client "PETTO Clerk".
       **Audience → Publish app** (no verification needed: only name, email and photo are
       asked). Later, optional: Branding with a logo and the website links shows "PETTO" on
       Google's screen, but a logo needs Google's brand verification (a few days).
7. [x] **The keys:** with the top button on **Production**, **Configure → Developers → API keys**:
       - **Publishable key** `pk_live_…` → `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=`
       - **Secret key** `sk_live_…` → `CLERK_SECRET_KEY=`
       (If they start with `pk_test_`, you're still on Development.)
8. `CLERK_WEBHOOK_SIGNING_SECRET` comes in step 8, once the server has an address.

## Step 6 — App Store Connect: the app and its subscriptions

1. [x] https://appstoreconnect.apple.com → **Apps → + → New App**: iOS, name **PETTO: AI Pet
       Care** (the name under the icon stays PETTO, set in `app.json`), language English (U.S.),
       Bundle ID `com.houcinebousfiha.petto`, SKU `petto`, Full Access.
2. [x] The app → **Monetization → Subscriptions** → create a group **PETTO Plus**, then two
       subscriptions with **exactly** these Product IDs:
       - `petto_plus_monthly`: 1 month, $3.99
       - `petto_plus_annual`: 1 year, $29.99 → **Subscription Prices → Introductory Offers** →
         Free, 1 week
       For each one: display name and description (English, French, Arabic) and a review
       screenshot (one of the Plus page is fine).
       Done 2026-10-15: both created, all 175 countries, EN/FR/AR names, App Store only,
       multiseat not allowed, Annual free 1 week with no end date. **Still owed:** the review
       screenshot of the Plus screen (after the first TestFlight build). Don't click "Add for
       Review" on them: the first subscriptions go to Apple with app version 1.0 (step 10).

## Step 7 — RevenueCat (existing account)

1. [x] **Apple key for RevenueCat:** App Store Connect → **Users and Access → Integrations →
       In-App Purchase** → **+** → name "RevenueCat" → download the `.p8`, and note the **Key
       ID** and the **Issuer ID** shown on that page.
2. [x] https://app.revenuecat.com → project PETTO → **Apps and providers → + New → App Store**:
       bundle ID `com.houcinebousfiha.petto`, upload that `.p8` with its Key ID and Issuer ID →
       Save.
3. [x] **Product catalog → Products → + New** (App Store app): `petto_plus_monthly` and
       `petto_plus_annual` (or **Import** them). Attach both to the **`plus`** entitlement, and
       in the **`default`** offering add them to the **Monthly** and **Annual** packages.
4. [x] The iOS SDK key: **Apps and providers** → your App Store app → **Public API Key**
       `appl_…` → `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY=`
   Done 2026-10-15: app "PETTO ios" with the In-App Purchase key (`UDKF7MZMT4`) and the App Store
   Connect API key (`2K479CBYVS`, App Manager), both "Valid credentials". **App Store Server
   Notifications** (App Information, Production and Sandbox, Version 2) point to RevenueCat's URL.
5. [x] A new webhook secret: run `openssl rand -hex 24` in the terminal → paste the result in
       `REVENUECAT_WEBHOOK_AUTH=`.
6. Leave `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY` as `<...>` until Google Play.

## Step 8 — Deploy the server and connect everything to it

1. [x] Upload the variables: `node scripts/push-production-env.mjs`
       (check at https://expo.dev → PETTO → **Environment variables** → production).
       Done 2026-10-15: 21 variables.
2. [x] Deploy: `npm run deploy:server`. The first time it asks for a name: `petto` was taken, so
       it's **`pettoai`** → `https://pettoai.expo.app`. The script deploys with
       `--no-source-maps`: with them the upload is over EAS Hosting's 15 MB limit (22 MB).
3. [x] Put that address in `app.json`, in the `expo-router` plugin:
       `["expo-router", { "origin": "https://pettoai.expo.app" }]`.
4. [x] Check it runs: `https://pettoai.expo.app/api/health` answers 200 (`/api/inngest` answers 401 to an
       unsigned request, which is right). Done 2026-10-15; the server is one bundle (`src/server/router.ts`).
5. [x] **Inngest** (PETTO email) → top-left environment **Production** → **Apps → Sync new app**
       → `https://pettoai.expo.app/api/inngest` → about 37 functions appear.
6. [x] **Clerk webhook:** Clerk (Production) → **Configure → Developers → Webhooks → Add
       Endpoint**: URL `https://pettoai.expo.app/api/webhooks/clerk`, events `user.created`,
       `user.updated`, `user.deleted` → Create → on the endpoint's page, **Signing Secret**
       `whsec_…` → `CLERK_WEBHOOK_SIGNING_SECRET=`
7. [x] **RevenueCat webhook:** **Integrations → Webhooks → + Add new configuration**: name
       `PETTO production`, URL `https://pettoai.expo.app/api/webhooks/revenuecat`, **Authorization
       header value** = your `REVENUECAT_WEBHOOK_AUTH`, environment **Both production and
       sandbox**, all events → Save.
8. [x] Upload and redeploy (each deployment keeps the values it was made with):
       `node scripts/push-production-env.mjs && npm run deploy:server`
9. [x] Tests: RevenueCat webhook → **Send test event** → 200 (2026-10-15). Skip Clerk's
       **Testing** → `user.created`: it would create its made-up user in the production
       database. A real sign-up on TestFlight (step 9) tests the Clerk webhook instead.

Later, after any server code change: `npm run deploy:server`. No new build or review needed.

## Step 9 — Build, TestFlight, and test on your iPhone

0. [x] `npx tsc --noEmit` and `npm test` (486) pass, and every change for the build is committed
       (2026-10-15; the 20 duplicate `cropped_circle_image` avatars were deleted from ImageKit).
       `npx expo lint` still reports 6 older errors (React Compiler rules) in
       `DatePickerSheet.tsx`, `TabTransitionView.tsx`, `use-api.ts` and `use-care.ts`; they
       don't stop the build, but fix them before a later release.
1. [x] `npx eas-cli@latest build --platform ios --profile production`. Log in with your Apple ID
       when asked, and answer **yes** to creating the certificate, the profiles (app, widget and
       notification service: three bundle IDs; app and widget share the App Group) and the **push
       notifications key**. It takes 20–40 minutes.
       Done 2026-10-15 (build 3; the first failed in `npm ci` until `eas.json` pinned Node 24.21.0).
       Build 4 (2026-10-15) adds native Sign in with Apple and EAS Update; all sign-ins work.
       EAS Updates on build 4 (channel `production`, runtime 1.0.0), JavaScript only, no new build:
       - 2026-10-15: faster pet setup (polling); illustration while documents are read;
         assistant reminder cards rise in.
       - 2026-10-17: tapping the current tab scrolls back to the top.
       Before submitting, these are already in what reviewers get (the app loads the latest
       update on its second launch).
2. [x] `npx eas-cli@latest submit --platform ios --latest` → choose the PETTO app from step 6.
       After 10–30 minutes it appears in App Store Connect → **TestFlight**.
3. [x] TestFlight → **Internal Testing** → add yourself → install it with the TestFlight app.
4. [ ] Walk through it:
       - [x] Sign up with email, Apple and Google: each reaches onboarding (stuck on "Setting up
             your account" = the Clerk webhook or Inngest isn't connected).
       - [x] Add a pet by description and by photo; the AI answers.
       - [ ] An activity a few minutes ahead, phone locked: the reminder arrives.
       - [x] Plus purchase works (2026-10-17, TestFlight, Annual trial → "Welcome to Plus"; the
             "free trial started" email arrived from PETTO to an Apple Hide-My-Email address).
             It only worked once Pricing and Availability were set (Free, 175 countries).
             Still to check: Plus unlocks a 2nd pet, and Restore after reinstalling.
         Plus shows App Store prices. Buy with a **sandbox tester** (App Store Connect →
             Users and Access → **Sandbox** → +; on the iPhone: Settings → App Store → Sandbox
             Account) → Plus activates. Restore works.
             Before this, Apple must be able to load the products: the **Paid Apps** agreement
             **Active**, and both subscriptions out of "Missing Metadata" (add the review
             screenshot of the Plus screen to each one). Otherwise Plus shows no prices.
       - [ ] Dark mode and Arabic on a few screens.

## Step 10 — The App Store page

App Store Connect → PETTO → **1.0 Prepare for Submission**:

- [x] **Screenshots:** iPhone **6.9"** (1320 × 2868) and, since PETTO runs on iPad, **iPad 13"**
      (2064 × 2752).
      Done 2026-10-15: iPhone "Dynamic Island" large 1290 × 2796 and medium 1206 × 2622 (1284 × 2778 is refused there), iPad 13" 2064 × 2752, 5 each (`screenshots/`).
- [x] **Text:** subtitle (30 characters), description, keywords (100 characters). At the end of
      the description: links to your Terms and Privacy pages (required for subscriptions).
      - Name **PETTO: AI Pet Care** (store only; under the icon it stays PETTO, since the home
        screen cuts names after about 12 characters).
      - Subtitle **Feeding, Vet & Meds Reminders**: new words, not repeating the name, because
        Apple searches the name and subtitle together.
      - Keywords: words that aren't in the name or subtitle, e.g. dog, cat, bird, tracker,
        health, vaccine, diary, walk, grooming, medication.
      - French and Arabic versions of the name and subtitle (App Store Connect → the
        localization menu at the top right of the version page).
- [x] **Support URL** `https://pettoai.app/help/`, **Privacy Policy URL** `https://pettoai.app/privacy/`,
      **Marketing URL** (optional) `https://pettoai.app/`.
- [x] **App Privacy:** contact info (email, name), user content (photos, pet details,
      documents, chat), user ID, purchases, crash and diagnostics data (Sentry). Linked to
      the user, not used for tracking.
- [x] **Pricing and Availability** (2026-10-17): Free in 175 countries, "Available on App
      Release"; Apple Silicon Mac and Vision Pro availability turned off (never tested there).
- [x] **Age rating** **13+** (the Terms set 13 as the minimum age; Apple wants them to match), **category** Lifestyle / Productivity, **price** Free.
- [x] **In-App Purchases and Subscriptions:** done through the **Draft Submission** (2026-10-16):
      both subscriptions and the PETTO Plus group (its Display Name in EN/FR/AR, "Use App Name")
      are in it. The version joins the same draft at submission (Add for Review).
- [x] **App Review Information:** a demo account (email and password, made in the TestFlight
      app, with a pet added) and the note: "Plus can be bought with a sandbox account. Account
      deletion: the menu → Privacy Center → Delete account (also on the Account screen)."
      **Clerk Device Trust is on** (Configure → User & authentication → Password): a password
      sign-in from a new device asks for a code sent to the account's email, which the reviewer
      can't read. Before submitting, turn it off in the **Production** instance, or check that
      the demo account signs in on a fresh device without a code.
- [x] **Build:** 1.0.0 (4) attached (with EAS Updates published on 2026-10-15).

## Step 11 — Submit

- [x] **Add for Review → Submit.** Submitted 2026-10-17 (version 1.0, build 4, both subscriptions and the group); status "Waiting for Review".
      Rejected 2026-10-29 (Guideline 2.3.2: the same promotional image on both subscriptions; the app itself passed). Images deleted, resubmitted the same day (submission 44d64638…), build 4 unchanged.
      **Approved and live 2026-11-06** ("Ready for Distribution"): https://apps.apple.com/app/id6822980735 Review takes 1–3 days. A rejection says exactly why in App
      Review; fix it, build and submit again if the app changed, and reply.
- [ ] Keep `REVENUECAT_ALLOW_SANDBOX=true`: reviewers buy in the sandbox.
- [ ] Approved → **Release this version**.

## After launch: shipping changes

| What changed | How it reaches people | Apple review |
|---|---|---|
| Server code (`src/server/`) | `npm run deploy:server` | No |
| App JavaScript only (screens, text, translations, logic) | `npx eas-cli@latest update --channel production --environment production --message "…"`: phones download it the next time PETTO opens and use it from the launch after | No |
| Anything native (a new library with native code, `app.json` plugins or permissions, the widgets, the Expo SDK) | Raise `version` in `app.json` (e.g. `1.0.1`), then build, submit, add the build to a new version in App Store Connect, and submit it | Yes |

`runtimeVersion` follows the app's `version`, so an update only reaches builds with the same
version. That's why a native change always needs a new `version`: an update made for 1.0.1
can never reach a 1.0.0 build that lacks its native code. Test an update on the `preview`
channel first when you can. Apple allows updates that fix and improve, not ones that change
what the app is.

## Optional: emails from your domain (Resend)

Done 2026-10-15: Resend account on the PETTO email, `pettoai.app` verified (DKIM, `send`/`rsend`, one merged SPF on the root: `v=spf1 include:_spf.mx.cloudflare.net include:send.pettoai.app ~all`, DMARC `p=none`), `EMAIL_FROM=PETTO <hello@pettoai.app>`, `send.pettoai.app` and `hello@pettoai.app` registered with Apple. Cloudflare Email Routing forwards `hello@pettoai.app` to the PETTO Gmail. Keep a single `v=spf1` record on the root.

Until this is done, Plus welcome and receipt emails aren't sent; nothing else depends on it.
https://resend.com → **Domains → Add Domain** → add the DNS records it shows → once **Verified**,
set `EMAIL_FROM=PETTO <hello@pettoai.app>` in `.env.production.local`, upload, and deploy.
Then add that address in Apple's **Services → Sign in with Apple for Email Communication → Email
Sources**, next to Clerk's, or people who signed in with Apple's "Hide My Email" won't get it.

## Things to know

- **Free plan:** EAS Hosting allows 100,000 requests a month (each Inngest step and each AI poll
  counts) and EAS Build 15 iOS builds a month. Watch expo.dev → Usage.
- **The server address is inside the build.** Keep `pettoai.expo.app` running for as long as the app
  is out there.
- **Never in production:** `INNGEST_DEV`, `ENABLE_MOCK_PURCHASES`, `EMAIL_TEST_RECIPIENT`, the
  Test Store key. The upload script refuses them.
