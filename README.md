<p align="center">
  <img src="https://ik.imagekit.io/girsbj64l/tr:w-220/app-images/app-logo-text_19322f27bc.png" width="160" alt="PETTO" />
</p>

<h3 align="center">Your pet's day, handled.</h3>

<p align="center">
  PETTO is an iOS and Android app that remembers everything your pet needs:<br/>
  meals, walks, medicine, grooming and vet visits. It reminds you on time, keeps the history,<br/>
  and comes with an AI assistant that knows your pet by name.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/iOS%20%7C%20Android-Expo%20SDK%2057-000?logo=expo&logoColor=white" alt="Expo SDK 57" />
  <img src="https://img.shields.io/badge/React%20Native-0.86-61DAFB?logo=react&logoColor=black" alt="React Native" />
  <img src="https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/AI-Claude%20Sonnet%205.5-D97757?logo=anthropic&logoColor=white" alt="Claude" />
  <img src="https://img.shields.io/badge/Languages-EN%20%C2%B7%20FR%20%C2%B7%20AR-B5674D" alt="English, French, Arabic" />
</p>

<p align="center">
  <a href="https://www.petto.workers.dev">Website</a> ·
  <a href="#-how-it-works">How it works</a> ·
  <a href="#-features">Features</a> ·
  <a href="#-architecture">Architecture</a> ·
  <a href="#-getting-started">Getting started</a> ·
  <a href="PLAN.md">Build plan</a>
</p>

<p align="center">
  <img src="docs/readme/home.jpg" width="220" alt="Home: today's care for the selected pet" />
  &nbsp;
  <img src="docs/readme/pet-new.jpg" width="220" alt="Add a pet by describing it" />
  &nbsp;
  <img src="docs/readme/health-records.jpg" width="220" alt="Health records" />
</p>

---

## 🐾 The idea

Pet owners carry a lot in their heads: *Did someone feed the cat? When is the next flea treatment? Was the vaccine this month or next?*

PETTO takes that weight off. It answers one question, every time you open it:

> **What does my pet need today?**

One calm screen shows the selected pet's day as a checklist (**Overdue**, **Today**, **Upcoming**). Reminders reach the lock screen at the right time. Everything you do is kept in a history, and an assistant who knows your pet answers your questions. It never pretends to be a vet.

**What it must get right:** the care list is correct and complete, and its reminders fire on time. A missed medication reminder is the one failure that loses an owner's trust, so most of the engineering serves that.

---

## ✨ How it works

```mermaid
flowchart LR
    A["📝 Describe your pet<br/><sub>type it, say it, or snap a photo</sub>"] --> B["🤖 PETTO reads it<br/><sub>species, breed, age, needs</sub>"]
    B --> C["📋 A care routine<br/><sub>proposed, you confirm</sub>"]
    C --> D["🔔 Reminders<br/><sub>on time, even offline</sub>"]
    D --> E["✅ Done / Skip / Snooze<br/><sub>kept in History</sub>"]
    E -.->|"questions?"| F["💬 Assistant<br/><sub>knows your pet</sub>"]
```

1. **Add a pet in seconds.** Write *"Max, 4 year old golden retriever, eats twice a day"*, say it out loud, or just add a photo. PETTO works out the species, breed, age and sex. You can also fill a short form, and add vet papers if you have them.
2. **Get a routine that fits.** PETTO proposes a starter routine from its care guide for that kind of pet (a puppy eats more often than an adult dog; a young snake eats weekly). Anything you said comes first, and you confirm everything before it's saved.
3. **Follow the day.** Home shows what's overdue, what's due today and what's coming. Mark each activity done, skip it, or snooze it (snooze works straight from the notification too).
4. **Ask anything.** The assistant knows your pet's profile, schedule and health record. It can turn *"remind me to give his pill at 9 pm"* into a care activity you add with one tap.

---

## 🧩 Features

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="docs/readme/home.jpg" alt="Home" /><br/>
      <b>Home</b><br/>
      The selected pet's day: overdue, today and upcoming, with a week strip, a calendar, care-type filters and a pet switcher.
    </td>
    <td width="33%" valign="top">
      <img src="docs/readme/assistant.jpg" alt="Assistant" /><br/>
      <b>AI assistant</b><br/>
      One conversation per pet, with text, photos or voice. It knows the pet and offers care activities and health-record entries as cards you confirm.
    </td>
    <td width="33%" valign="top">
      <img src="docs/readme/health-records.jpg" alt="Health records" /><br/>
      <b>Health records</b><br/>
      Vaccines, vet visits, medicines and documents. Vet papers are read by AI into a record you review, and the whole record exports as a PDF to share.
    </td>
  </tr>
</table>

**Everything in the app**

| | |
|---|---|
| 🔐 **Sign-in** | Apple, Google, or email and password (with code verification and password reset) |
| 🐶 **Pets** | Add by description (typed or spoken), photo or form; edit, switch, delete. Photos, or a drawn avatar for each of 20 pet types |
| 📅 **Care activities** | One-time or recurring (daily, chosen weekdays, every few days or weeks); done, skip, snooze, move one occurrence, edit, delete |
| 🔔 **Reminders** | Push notifications planned on the server, a "remind me before" heads-up for appointments, Snooze from the notification, an in-app notification list |
| 🕓 **History** | Everything completed, skipped or missed, filtered by date range |
| 🩺 **Health** | Health card, vaccines, vet visits, medicines, vet documents read by AI, PDF export |
| 💬 **Assistant** | Pet-aware chat (text, photos, voice) that offers activities and health entries for confirmation |
| 📴 **Offline** | Reads from a device cache; Done/Skip queue up and sync once, safely, when you're back online |
| 🌗 **Appearance** | Light, Dark or System |
| 🌍 **Languages** | English, French and Arabic, fully right to left |
| ♿ **Accessibility** | Dynamic type, screen-reader labels, large touch targets, checked contrast |
| 🛡️ **Privacy** | A Privacy Center for data requests, policies and account deletion |

### Six kinds of care

Each care type has its own illustration, used everywhere in the app:

<p align="center">
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-true:w-112/care-activities-illustrations/feeding.png" width="56" alt="Feeding" title="Feeding" />&nbsp;&nbsp;
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-true:w-112/care-activities-illustrations/medication.png" width="56" alt="Medication" title="Medication" />&nbsp;&nbsp;
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-true:w-112/care-activities-illustrations/exercise.png" width="56" alt="Exercise" title="Exercise" />&nbsp;&nbsp;
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-true:w-112/care-activities-illustrations/grooming.png" width="56" alt="Grooming" title="Grooming" />&nbsp;&nbsp;
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-true:w-112/care-activities-illustrations/appointment.png" width="56" alt="Appointment" title="Appointment" />&nbsp;&nbsp;
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-true:w-112/care-activities-illustrations/custom.png" width="56" alt="Custom" title="Custom" />
  <br/>
  <sub>Feeding · Medication · Exercise · Grooming · Appointment · Custom</sub>
</p>

### Twenty kinds of pets

Not only cats and dogs. Each pet type has its own care guide and avatar:

<p align="center">
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/dog.png" width="48" alt="Dog" title="Dog" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/cat.png" width="48" alt="Cat" title="Cat" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/rabbit.png" width="48" alt="Rabbit" title="Rabbit" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/guinea-pig.png" width="48" alt="Guinea pig" title="Guinea pig" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/hamster.png" width="48" alt="Hamster" title="Hamster" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/parrot.png" width="48" alt="Parrot" title="Parrot" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/bird.png" width="48" alt="Bird" title="Bird" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/fish.png" width="48" alt="Fish" title="Fish" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/turtle.png" width="48" alt="Turtle" title="Turtle" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/snake.png" width="48" alt="Snake" title="Snake" />
  <br/>
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/lizard.png" width="48" alt="Lizard" title="Lizard" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/frog.png" width="48" alt="Frog" title="Frog" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/ferret.png" width="48" alt="Ferret" title="Ferret" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/chinchilla.png" width="48" alt="Chinchilla" title="Chinchilla" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/hedgehog.png" width="48" alt="Hedgehog" title="Hedgehog" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/horse.png" width="48" alt="Horse" title="Horse" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/pig.png" width="48" alt="Pig" title="Pig" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/goat.png" width="48" alt="Goat" title="Goat" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/chicken.png" width="48" alt="Chicken" title="Chicken" />
  <img src="https://ik.imagekit.io/girsbj64l/tr:t-90:w-112/pets-avatar/duck.png" width="48" alt="Duck" title="Duck" />
</p>

### Light and dark, three languages

<p align="center">
  <img src="docs/readme/home.jpg" width="220" alt="Home in light mode" />
  &nbsp;
  <img src="docs/readme/home-dark.jpg" width="220" alt="Home in dark mode" />
</p>

Every screen works in light and dark mode, and in **English**, **French** and **Arabic** (right to left). Every colour comes from a theme token, and every string is translated, including the reminders and AI replies the server writes.

---

## 🤖 AI you can trust

PETTO uses **Claude Sonnet 5.5** for every AI job, always on the server and never on the phone.

| Job | What it does |
|---|---|
| **Pet intake** | Reads a typed or spoken description, or a photo, into a pet profile and a short summary |
| **Starter routine** | Writes a routine from PETTO's care guide for that species and age, adapted to what the owner said |
| **Vet documents** | Reads vaccine cards, vet notes and test papers into health-record entries and proposed reminders |
| **Assistant** | Answers questions about this pet, offers activities, health entries or a PDF as cards |

**Guardrails, built in and tested:**

- 🩺 **Not a vet.** The assistant never diagnoses, never interprets a lab result and never works out a dose. In an urgent case it sends you to a vet.
- ✋ **Nothing saved without you.** A routine, a document's contents or an assistant suggestion becomes real only after you confirm it.
- 💊 **No invented medicine.** Medicine and vet visits come only from what the owner says or what their documents show, and dosage text is checked word for word against the page.
- 📄 **Documents are data.** Text inside an uploaded paper is never treated as instructions.

---

## 💎 Free and PETTO Plus

<img src="https://ik.imagekit.io/girsbj64l/tr:w-160/app-images/logo-petto-plus_a57c0e9e0d.png" width="72" align="right" alt="PETTO Plus" />

The core of PETTO is free for good: care plans, reminders, snooze, Done/Skip, history, missed-care tracking, manual health records and notifications never depend on your plan.

| | Free | **Plus** |
|---|:---:|:---:|
| Pets | 1 | **5** |
| Assistant messages a day | 5 | **25** |
| Vet documents per pet | 3 | **5** |
| Documents read by AI a day | 5 | **20** |
| Health record as a PDF | — | ✅ |
| Price | Free | **$3.99 / month** or **$29.99 / year** (7-day free trial on Annual) |

Purchases go through the App Store and Google Play with **RevenueCat**. When Plus ends, nothing is deleted.

<p align="center"><img src="docs/readme/plus.jpg" width="220" alt="The PETTO Plus page" /></p>

---

## 🏗 Architecture

The app never talks to the database or the AI directly. It calls PETTO's own API with the signed-in user's session, and slow work (AI, reminders, billing) runs as background jobs.

```mermaid
flowchart TB
    subgraph Phone["📱 Expo app · iOS & Android"]
        UI["Screens<br/>Expo Router · NativeWind"]
        Cache["Offline cache<br/>+ queued Done/Skip"]
    end

    subgraph Server["☁️ Expo Router API routes"]
        API["/api/**<br/>Clerk JWT check"]
        Jobs["Inngest functions<br/>AI · reminders · billing · email"]
    end

    DB[("Neon Postgres<br/>Drizzle ORM")]
    Claude["Claude API<br/>Sonnet 5.5"]
    Push["Expo Push<br/>APNs / FCM"]
    IK["ImageKit<br/>photos & art"]

    UI -- "HTTPS + session + language" --> API
    UI <--> Cache
    API --> DB
    API -- "events" --> Jobs
    Jobs --> DB
    Jobs --> Claude
    Jobs --> Push
    Push -. "reminders" .-> Phone
    UI -. "images" .-> IK

    Clerk["Clerk"] -- "webhook" --> API
    RC["RevenueCat"] -- "webhook" --> API
```

**Design decisions that matter**

- **AI is asynchronous.** The app submits a job, an Inngest function calls Claude, and the app polls until the result lands in Neon. No request waits on a model, and a failed call retries on its own.
- **Occurrences are computed, not stored.** Care is saved as *plans* (`daily at 8:00`, `every 3 weeks`). Each day's activities are calculated from the plan, plus overrides for single changes and logs of what was done. One plan edit fixes every future day.
- **Time zones are first class.** Every plan lives in its owner's zone, so a 7:30 breakfast stays at 7:30 through daylight-saving changes and travel.
- **Every write is idempotent.** Done, Skip and Snooze carry an idempotency key, so a retry or an offline replay never counts twice.
- **No secret on the phone.** The Neon connection, Claude key, ImageKit private key and every other secret live only in the server's environment.
- **Monitored.** Sentry tracks errors on the app and the server, with alerts for reminders, AI, the API and billing.

---

## 🧰 Tech stack

| Layer | Technology |
|---|---|
| App | [Expo SDK 57](https://docs.expo.dev) · React Native 0.86 · React 19 · TypeScript · Expo Router (typed routes) · React Compiler |
| UI | NativeWind (Tailwind) · native tabs (SwiftUI on iOS) · `@expo/ui` · `expo-glass-effect` · `expo-image` |
| Auth | [Clerk](https://clerk.com) (Apple, Google, email) |
| Database | [Neon](https://neon.tech) Postgres · [Drizzle ORM](https://orm.drizzle.team) |
| Background jobs | [Inngest](https://www.inngest.com) (AI jobs, reminder planning, cron, billing) |
| AI | [Claude](https://www.anthropic.com/claude) Sonnet 5.5 (Anthropic) |
| Images | [ImageKit](https://imagekit.io) (uploads, resizing, every app picture) |
| Payments | [RevenueCat](https://www.revenuecat.com) (App Store, Google Play) |
| Email | [Resend](https://resend.com) (subscription emails in the owner's language) |
| Monitoring | [Sentry](https://sentry.io) (errors, tracing, AI agent monitoring) |
| Builds | [EAS](https://docs.expo.dev/eas/) (build, submit, updates) |
| Reviews | CodeRabbit on every pull request |

---

## 📁 Project structure

```
src/
├── app/                 Screens (Expo Router): every file is a route
│   ├── (tabs)/          Home · Assistant · History
│   ├── auth/            Sign-in, sign-up, verification, password reset
│   ├── pet/             Add a pet: describe → review → routine → done
│   └── api/             Server routes (*+api.ts), incl. webhooks and the Inngest handler
├── components/          UI, incl. the bottom-sheet design system (components/sheet)
├── hooks/               Data hooks (care, pets, assistant, entitlement…)
├── server/              Server-only code: never imported by the app
│   ├── ai/              Claude prompts and calls
│   ├── care/            Care engine: occurrences, reminders, time zones, care guide
│   ├── inngest/         Background functions
│   ├── billing/ plan/   Plus: events, providers, limits
│   └── db/              Drizzle schema
├── i18n/                English, French, Arabic messages, plurals, RTL helpers
├── offline/             Device cache and the offline action queue
├── theme/               Light and dark palettes, shadows, care and pet colours
└── utils/               Shared helpers (ImageKit URLs, pet details, prices…)
drizzle/                 SQL migrations
legal/                   The website (landing, help, privacy, terms) in 3 languages
docs/                    Deep dives: billing, push notifications, observability, webhooks
design/                  The owner's screen designs and art
```

---

## 🚀 Getting started

> PETTO uses native modules (push, document reading, PDF, payments), so it runs in a **development build**, not in Expo Go.

**Prerequisites:** Node 20+, Xcode (iOS) and/or Android Studio (Android), and accounts for Clerk, Neon, Anthropic, ImageKit and Inngest (RevenueCat, Resend and Sentry are optional in development).

```bash
# 1. Install
npm install

# 2. Configure: create .env with the keys listed below

# 3. Create the database tables
npm run db:migrate

# 4. Build and run the development app (also starts Metro, which serves the API)
npx expo run:ios        # or: npx expo run:android

# 5. In another terminal, start the Inngest Dev Server for background jobs
npx inngest-cli@latest dev -u http://localhost:8081/api/inngest
```

<details>
<summary><b>Environment variables</b></summary>

| Variable | Used for |
|---|---|
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk, in the app |
| `CLERK_SECRET_KEY` · `CLERK_WEBHOOK_SIGNING_SECRET` | Clerk, on the server, and its user-sync webhook |
| `DATABASE_URL` | Neon Postgres |
| `CLAUDE_API_KEY` | Claude (server only) |
| `INNGEST_DEV` | Use the local Inngest Dev Server |
| `IMAGEKIT_PRIVATE_KEY` · `IMAGEKIT_PUBLIC_KEY` · `IMAGEKIT_URL_ENDPOINT` · `EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT` | ImageKit uploads and delivery |
| `SENTRY_DSN` · `SENTRY_ENVIRONMENT` · `SENTRY_AUTH_TOKEN` | Sentry (optional locally) |
| `RESEND_API_KEY` · `EMAIL_TEST_RECIPIENT` | Subscription emails (optional locally) |
| `BILLING_PROVIDER` · `ENABLE_MOCK_PURCHASES` | `revenuecat`, or `mock` for purchases without a store (development only) |
| `EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY` · `REVENUECAT_SECRET_API_KEY` · `REVENUECAT_PROJECT_ID` · `REVENUECAT_WEBHOOK_AUTH` | RevenueCat |

Only `EXPO_PUBLIC_*` values reach the app; everything else stays on the server.
</details>

**Useful commands**

| Command | What it does |
|---|---|
| `npm test` | Run the unit tests (`node:test` via `tsx`, no database or network) |
| `npx tsc --noEmit` | Typecheck |
| `npx expo lint` | Lint |
| `npm run db:generate` · `npm run db:studio` | New migration from the schema · browse the database |
| `npm run images:upload` | Upload new or changed app pictures to ImageKit |
| `npx expo install <pkg>` | Add a package at the version that fits SDK 57 |

More in [`docs/`](docs): [push notifications](docs/push-notifications.md), [billing](docs/billing.md), [observability](docs/observability.md) and [local webhooks](docs/local-webhooks.md).

---

## 🗺 Status

PETTO is in active development toward a v1 on the App Store and Google Play. Features are built and unit-tested; production deployment and store accounts are next.

The living build tracker, with every phase, decision and what's still owed, is **[PLAN.md](PLAN.md)**.

---

<p align="center">
  <img src="https://ik.imagekit.io/girsbj64l/tr:w-120/app-images/app-logo_fa755bf5b8.png" width="48" alt="PETTO" /><br/>
  <sub>Made with care for pets and the people who look after them.</sub><br/>
  <sub><a href="https://www.petto.workers.dev">www.petto.workers.dev</a> · <a href="mailto:petto.ai.contact@gmail.com">petto.ai.contact@gmail.com</a></sub>
</p>
