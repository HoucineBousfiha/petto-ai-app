# Billing: Free and Plus

PETTO has two plans, Free and Plus. **RevenueCat** sells Plus through the App Store and
Google Play (and through RevenueCat's **Test Store** in development, before any store account
exists). Every purchase, trial, renewal, cancellation, refund and expiry reaches the server
from RevenueCat's webhook and goes through one pipeline. A **mock** provider stays for
development: it takes no money but uses the same pipeline. Setting it all up, step by step:
[RevenueCat](#revenuecat).

## The plans

One table, `PLAN_LIMITS` in `src/server/plan/limits.ts`. The server enforces it and the app
shows it.

| Limit | Free | Plus |
|---|---|---|
| Pets | 1 | 5 |
| Assistant messages per local day | 5 | 25 |
| Vet documents per pet | 3 | 5 |
| Vet documents read per day | 5 | 20 |
| Health record PDF export | No | Yes |

Prices: Monthly $3.99, Annual $29.99 (about $2.50 a month, 37% off). Annual starts with a
7-day free trial, once per owner. The stores charge them, so the app shows the **store's own
localized prices** from RevenueCat's offerings; `src/utils/plus-prices.ts` holds the list
prices in dollars, shown when the offerings can't load and quoted by the assistant.

**Always free.** These never read the plan: care plans, reminders (server and on the
phone), snooze, Done/Skip, the offline queue, History, missed tracking, manual health
records and notifications. `src/server/billing/reminder-path.test.ts` walks every import of
the reminder path and fails if any of it reaches the plan or billing code.

**When Plus ends,** the owner keeps every pet, plan and reminder. Only adding a pet past the
free count is refused, and the assistant, documents and PDF drop to the free limits.
Deleting is always allowed. Pets are never archived or locked.

## Every paywall case, in plain words

What the owner sees and what happens, from opening the paywall to the end of a subscription.
The rest of this file explains how it's built.

### How the paywall opens

| Trigger | What the owner sees first |
|---|---|
| Adding a **2nd pet** on Free | "The free plan holds 1 pet. With Plus, add up to 5." |
| The **6th assistant message** of the day | "That's today's 5 free messages. Plus gives you 25 a day." |
| A **4th vet document** for a pet | "The free plan keeps 3 documents per pet…" |
| The **6th document read** today | "The free plan reads 5 documents a day…" |
| **Export the health record as PDF** | "Sharing the health record as a PDF is part of Plus." |
| Menu → **PETTO Plus**, Account → "See what Plus adds", the assistant's Plus card | No reason line, straight to the comparison |

The **server** decides the limits (`plan_limit`, see Refusals the app understands); the app
only opens the paywall when the server says a limit was reached.

### The two screens

**Screen 1, "Free vs Plus":** the comparison table and "Care plans and reminders stay free,
always" → **Continue** (or ✕).

**Screen 2, "Choose your plan":**
- **Yearly**: $29.99, "Best value", "Save 37%", "Just $2.50 a month", **7 days free** if the
  owner never had a trial.
- **Monthly**: $3.99.
- A timeline (today / when the trial ends / anytime).
- **Start free trial** (yearly with a trial) or **Subscribe**.
- Under the button: the price sentence, **Terms**, **Privacy**, **Restore**.

Prices come from the **store**, in the owner's currency. If they can't load, the dollar list
prices show and the button answers "Something got in the way".

### After tapping the button

| Case | The owner sees |
|---|---|
| Closes the store sheet | Back on screen 2, nothing changed |
| Pays or starts the trial | "Activating Plus…" → **"Welcome to Plus"** (trial end or renewal date) → Continue |
| Server slower than 30 s | "Taking longer than usual" + **Check again** (Sentry: "Plus purchase not confirmed by the server") |
| Payment waiting (Ask to Buy, bank) | "Taking longer than usual" |
| No internet | "Plus isn't active yet. Check your connection. Nothing was charged." |
| Store error | "Plus isn't active yet. Something got in the way. Nothing was charged." |
| Server never applied it | "We couldn't activate Plus this time. Nothing was charged." (Sentry) |

### During the subscription

| Case | Result | Email |
|---|---|---|
| **Trial started** | Plus for 7 days, nothing paid | "Your free trial has started" |
| **Trial ends** (not cancelled) | Store charges $29.99, Plus continues | Renewal receipt |
| **Monthly / yearly renewal** | Charged, Plus continues | Renewal receipt |
| **Cancel** (Account → Manage subscription → store) | **Keeps Plus until the end date**, no refund | "Cancelled: Plus until…" |
| **Cancel during the trial** | Plus until the trial's end, **never charged** | "Cancelled" |
| **Re-subscribe before the end** | Same subscription continues, **no extra charge** | none |
| **Period ends after cancelling** | **Free again, nothing deleted**; only adding past the free limits is refused | "Plus has ended" |
| **Subscribe again after it ended** | Charged at once, **no second free trial** | "Welcome back" |
| **Switch monthly ↔ yearly** (in the store) | An upgrade applies now; a downgrade at the next renewal | none |
| **Card problem** | Plus continues during the store's grace period; ends if never fixed | none |
| **Store refund** | Free immediately | "Plus has ended" |

### Restore and accounts

| Case | Result |
|---|---|
| **Restore** (new phone, reinstall) | Asks the store what this Apple ID / Google account paid for → "Your Plus is active until…" |
| **Restore, nothing bought** | "There's no Plus subscription on this account. If you bought one with another account, sign in with it." |
| **Restore on another PETTO account** | Plus **moves** to the new account; the old one becomes Free (one subscription, one account) |
| **Sign out, switch account** | Each account sees only **its own** plan |
| **Delete account** | Data deleted; the **store subscription must be cancelled in the store** (an app can't) |

### The account screen ("Your plan")

- **Free:** "1 pet and 5 assistant messages a day", **See what Plus adds**, **Restore purchases**.
- **Plus:** "Plus, yearly / monthly", "Free trial until…" / "Renews on…" / "Plus until…
  (cancelled)", **Manage subscription** (the store's page), **Restore purchases**.

**Always, whatever the plan:** care plans, reminders, snooze, Done/Skip, History and health
records are free, and nothing is deleted when Plus ends.

## How a plan changes

```
App: Subscribe / Restore → RevenueCat SDK (the store sheet)
  │                         then POST /api/billing/sync ──▶ sync-billing-customer (Inngest)
  │                                                          reads RevenueCat's REST API
  ▼                                                          → one `synced` event
RevenueCat ──POST──▶ /api/webhooks/revenuecat  (Authorization checked)
                       revenuecat-provider.ts → normalized BillingEvents
  (mock, development: POST /api/billing/mock/* builds the event itself)
  │  emitBillingEvent(): billing_events row (unapplied) + Inngest "billing/event.received"
  ▼
apply-billing-event (Inngest, one owner at a time)
  │  one transaction: lock owner_entitlements → reduceEntitlement() → claim the event id
  │  in billing_events (applied once) → save the row
  │  then sends "billing/entitlement.changed"
  ▼
GET /api/billing/entitlement → { plan, status, dates, limits, usage, pending }
  ▲
App polls it ("Activating Plus…") until pending is false
```

- **Routes never write the entitlement.** They emit an event and return. Only
  `apply-billing-event` writes `owner_entitlements`. Reading is a plain route read.
- **The server is the source of truth.** The app's copy (`use-entitlement`, kept in the
  per-owner query cache) is for display only. Every limit is checked on the server.
- **Unknown means Free.** No row, a failed read, or an ended trial or period all count as Free
  (`effectivePlan`). Gated features are refused; reminders and care never ask.
- **`pending`** is true while the owner has an event that was received but not yet applied (in
  the last 2 minutes). The app polls until it clears, gives up after 30 s with "Taking longer
  than usual" and a Check again button, and never shows a raw error.

### The event model

`src/server/billing/events.ts`. Every provider's notifications are translated into these, and
only these change a plan:

| Event | Effect |
|---|---|
| `subscription.started` | Plus, `active`, for the period (`periodEnd`) |
| `trial.started` | Plus, `trialing` until `trialEnd`; the trial is used up. Ignored if the owner already had one |
| `renewed` | Plus, `active`, period moved to the new `periodEnd` (a trial converting, a renewal) |
| `canceled` | `canceled`: Plus stays until the period (or trial) ends |
| `uncanceled` | Renewal turned back on before the end: `active` again (`trialing` if it was the trial) |
| `extended` | The period's end moves later with nothing paid (a store's billing grace period, an extension). No email |
| `synced` | The state RevenueCat reports (`status`, period, end), read from its API after a purchase or restore. No email |
| `expired` | Free. Ignored if the period was renewed after the end it refers to, unless `authoritative` (the provider says Plus ended: its expiry, a refund, a move to another account) |
| `reset` | Free and the trial history cleared. Development only |

**Trials.** A second `trial.started` for one owner is ignored when it comes from the mock
(PETTO decides its trial). From a store it applies: the store decides who gets a trial, and an
owner in a store trial must have Plus.

`reduceEntitlement(current, event)` is a pure function holding all of these rules, tested in
`events.test.ts` and `apply.test.ts`:

- **Idempotent.** Each event id is applied once (unique row in `billing_events`, claimed in
  the same transaction). The reducer also gives the same row if the same event is applied twice.
- **Stale events are ignored.** An event older than the owner's `last_event_at` changes
  nothing; it's recorded as `ignored:stale`.
- **The audit trail is `billing_events`.** Every event is kept with its payload and outcome
  (`applied` or `ignored:<reason>`). It is deleted with the account.

### Expiry

`expire-entitlements` runs every 30 minutes. For each trial or period that has ended, it emits
an `expired` event through the same path. With RevenueCat it's a safety net (RevenueCat sends
its own EXPIRATION), and it waits an hour past a store period's end, so a renewal that lands
a little late doesn't send the owner to Free in between. The event id is fixed by the owner and the end
(`expire_<user>_<end>`), so a rerun sends nothing new. `effectivePlan` already treats an ended
period as Free before the cron runs; the cron brings the stored row in line.

The mock never renews. A monthly mock subscription becomes Free after a month, and a trial
becomes Free after 7 days unless the owner subscribes again.

### Failures

Both jobs are in the `billing` alert group (`src/server/alert-group.ts`). A job that fails for
good reaches Sentry through `report-failed-jobs`, tagged `alert: billing`. The Sentry alert
rule for it is listed in `docs/observability.md` and hasn't been created yet.

## The mock

**Enable it:** set `ENABLE_MOCK_PURCHASES=true` in the server's `.env` (and leave
`BILLING_PROVIDER` unset, or `mock`). Without it, the three mock routes answer 404, as if they
didn't exist, and the app never shows test-purchase controls. **It can't run in production**:
`src/server/billing/config.ts` refuses it when `APP_ENV` or `NODE_ENV` is `production`, whatever
the other variables say (`config.test.ts`).

| Route | Does |
|---|---|
| `POST /api/billing/mock/subscribe` `{ period }` | Annual: `trial.started` (7 days) if the trial is unused, else `subscription.started` for a year. Monthly: `subscription.started` for a month. 409 `already_plus` if Plus is active and not canceled |
| `POST /api/billing/mock/cancel` | `canceled`. 409 `not_subscribed` if there's nothing to cancel |
| `POST /api/billing/mock/reset` | `reset`: back to Free, trial history cleared. Pets, plans and reminders untouched |

Each route requires an `Idempotency-Key` header (`runIdempotent`): replaying a key returns the
first answer and emits nothing. Each answers `202 { eventId, type, mock: true }`. Every file
involved says MOCK at the top (`mock-provider.ts`, `mock-route.ts`, the three routes).

In a development build (`__DEV__`), the Plus page (`src/app/plus.tsx`) shows a "Test purchase" note and Account shows
"Reset to Free (development)". Both appear only when the server reports `mock: true`.

## Emails (Resend)

Every applied plan change emails the owner, in their app language (`users.language`: English,
French or Arabic, right to left), with a receipt for purchases:

| Event | Email | Receipt |
|---|---|---|
| `subscription.started`, first time | Welcome to PETTO Plus | Yes |
| `subscription.started`, after an earlier Plus | Welcome back to PETTO Plus | Yes |
| `trial.started` | Your free trial has started (ends on…, then the price) | Yes, $0.00 today |
| `renewed` | Renewal receipt | Yes |
| `canceled` | Cancelled: Plus until…, everything stays | No |
| `expired` | Plus has ended: on Free, everything kept | No |
| `reset` (development) | None | |

- **Flow:** `apply-billing-event` sends `billing/entitlement.changed`; the `send-billing-email`
  job (`src/server/inngest/billing-functions.ts`) reads the owner and the event, renders the
  email (`src/server/email/billing-email.ts`, pure, `billing-email.test.ts`) and sends it with
  Resend's API (`src/server/email/resend.ts`, plain HTTPS, no SDK). Resend's idempotency key is
  `billing-email/<event id>`, so a retried job never sends twice. A bad address or key isn't
  retried; rate limits and Resend errors are. Failures are in the `billing` alert group.
- **Receipts** show a receipt number (from the event id), the date and billing period in the
  owner's time zone, the plan, the amount, and how it was paid. The amount is what the store
  charged, in its currency, when RevenueCat's event says (`price_in_purchased_currency`);
  otherwise the dollar list price. A mock purchase says "Test purchase: no payment was taken";
  a real one says "Charged through your App Store or Google Play account".
- **Env:** `RESEND_API_KEY` (a send-only key is enough; `RESEND-KEY` is read too),
  `EMAIL_FROM` (default `PETTO <onboarding@resend.dev>`), `EMAIL_REPLY_TO` (default
  `petto.ai.contact@gmail.com`). Without a key the job skips sending.
  `EMAIL_TEST_RECIPIENT` (development only, **never in production**) sends every email to that
  one address instead of the owner's, to try the flow before a domain is verified.
- **Test mode:** with no verified domain, Resend refuses any recipient but its account's own
  address (403 "only send testing emails"). The job logs a warning and skips; it isn't reported
  to Sentry as a failure.
- **Sender:** Resend only sends from a domain verified in its dashboard, and a gmail.com address
  can't be verified. Until PETTO has its own domain, mail goes from `onboarding@resend.dev`
  (Resend's test sender, which only delivers to the Resend account's own email), with replies
  going to `petto.ai.contact@gmail.com`. For real users: verify a domain (e.g.
  `mail.petto.app`), then set `EMAIL_FROM="PETTO <hello@mail.petto.app>"`.

## In the assistant

The assistant knows Plus. Its system prompt states the plans, prices, trial and what stays
free (`PLUS_PROMPT` in `src/server/assistant/plus-facts.ts`, built from `PLAN_LIMITS` and
`plus-prices.ts`, so it can't drift). Its context also gives the owner's own plan and today's use.
Asked about Plus, prices, the trial, cancelling or a limit they reached, it lists what Plus adds
and sets `plusOffer`. The chat then shows `PlusOfferCard`: "See plans and prices" opens the Plus
page, or Manage subscription for a Plus owner. It never brings Plus up on its own or in an urgent
reply, and nothing is bought in the chat. Real-model check: `scripts/eval-assistant-plus.mts`.

## Refusals the app understands

At a plan limit, a **Free** owner gets `403` with code `plan_limit`, plus `limit` (which one,
e.g. `"pets"`) and `plan`. The app opens the paywall on it (`handlePlanLimit` in
`src/utils/paywall.ts`). A **Plus** owner at Plus's limit gets the calm refusal the route had
before (`cap_reached`, `daily_limit`, `too_many`, `daily_document_limit`), since there's
nothing to upgrade to.

Where each limit is checked on the server:

- **Pets:** at the start of Add a pet (`POST /api/pets/intake`, and the photo, voice and typed
  description jobs), before any AI job, and again at `POST /api/pets`.
- **Assistant:** the atomic take-one in `takeAssistantMessage`, before the model is called.
- **Documents:** per pet when an intake is submitted (`requireDocumentRoom`), and the daily
  reads in `takeDocumentReads`, before anything is read.
- **PDF:** `POST /api/pets/:id/health-reports` refuses Free.


## RevenueCat

RevenueCat sells Plus. PETTO keeps its own Plus page, prices and flow; RevenueCat's prebuilt
paywall isn't used. Nothing in the limits, the reducer or `apply-billing-event` knows about
RevenueCat: it's one more source of normalized events.

### The pieces

| Where | What |
|---|---|
| `src/server/billing/config.ts` | `BILLING_PROVIDER` (`revenuecat`, the default, or `mock`), production detection, sandbox setting. Reported to the app as `provider` in the entitlement |
| `src/server/billing/ids.ts` | The entitlement, offering and product ids, for the app and the server (one place) |
| `src/server/billing/revenuecat-provider.ts` | Webhook body → normalized events (pure, `revenuecat-provider.test.ts`) |
| `src/server/routes/api/webhooks/revenuecat+api.ts` | Checks `Authorization`, translates, `emitBillingEvent` each, answers 200 |
| `src/server/billing/revenuecat-sync.ts` | REST API v2 read of the owner's subscriptions → one `synced` event (`revenuecat-sync.test.ts`) |
| `POST /api/billing/sync` → `sync-billing-customer` | After a purchase or restore: records a pending request (so "Activating Plus…" shows at once) and has Inngest read RevenueCat |
| `src/billing/purchases.ts` (app) | The SDK: configure, `logIn`/`logOut`, offerings, purchase, restore, `managementURL` |
| `src/hooks/use-plus-offer.ts` (app) | The store's prices and trial for the Plus page and the chat card, falling back to the list prices |

**Who the owner is.** The SDK is configured once with the owner's **Clerk id** as RevenueCat's
app user id (it's `owner_entitlements.user_id`), so the webhook names the owner directly.
Switching account calls `logIn`, signing out `logOut`, alongside the per-owner clearing in
`UserDataProvider`. Purchases are never made anonymously.

**Purchase.** Subscribe opens the store sheet (`purchasePackage`). Closed, the page is back as
it was. A store error shows the calm "Plus isn't active yet" state; Ask to Buy or a pending
payment shows "Taking longer than usual". Paid, the app calls `POST /api/billing/sync` and polls
the entitlement until Plus shows (it keeps polling while the webhook is on its way). The webhook
and the sync can both arrive: each event applies once, and whichever is older is ignored.

**Restore.** The SDK's `restorePurchases`, then the same sync, then the usual "Restore
purchases" result. If the purchases belonged to another PETTO account, RevenueCat sends a
TRANSFER: Plus ends on the old account and the new one is read again.

**Manage / cancel.** Stores don't let an app cancel. Manage subscription opens RevenueCat's
`managementURL` (the store's own page), or the App Store / Google Play subscriptions page if it
has none. Cancelling there sends a CANCELLATION webhook. A mock subscription keeps its Cancel
button.

**Prices.** The Plus page, the chat card and the timeline show the store's price strings from
the offering (`priceString`), the per-month figure (the store's `pricePerMonthString`, or the
annual price ÷ 12 in its currency), the saving from the same two prices, and the trial's length
from the store's introductory offer. The trial is offered when the store has one and the
server says the owner hasn't had one. If the offerings can't load, the dollar list prices show
and Subscribe answers "Something got in the way" until they do.

### Webhook mapping

Every event keeps RevenueCat's `id` (as `rc_<id>`: redeliveries apply once) and its
`event_timestamp_ms` as `occurredAt` (late ones are ignored as stale).

| RevenueCat | PETTO |
|---|---|
| `INITIAL_PURCHASE`, `period_type` `TRIAL` | `trial.started` until `expiration_at_ms` |
| `INITIAL_PURCHASE`, otherwise | `subscription.started` until `expiration_at_ms`, with the price charged |
| `RENEWAL` (a renewal, a trial converting, a resubscribe) | `renewed` to the new end |
| `CANCELLATION` | `canceled` (Plus until the end) |
| `CANCELLATION` with `cancel_reason` `CUSTOMER_SUPPORT` (a refund), or whose period already ended | `expired`, authoritative: Free now |
| `UNCANCELLATION` | `uncanceled` |
| `EXPIRATION` | `expired`, authoritative |
| `BILLING_ISSUE` with a grace period | `extended` to `grace_period_expiration_at_ms`: Plus through the grace period |
| `BILLING_ISSUE` without one | nothing: Plus ends with the period (EXPIRATION, or the expiry job) |
| `SUBSCRIPTION_EXTENDED` | `extended` to `expiration_at_ms` |
| `PRODUCT_CHANGE` (monthly ↔ annual), `REFUND_REVERSED` | a sync: the subscription is read again, and its current product decides the period. (An upgrade applies at once; Apple's downgrades at the renewal, whose `RENEWAL` carries the new product) |
| `TRANSFER` | `expired` (authoritative) on each old owner, a sync for each new one |
| `TEST`, and anything else | nothing (answered 200) |

Also ignored: anonymous RevenueCat users (no Clerk id among the aliases), events about another
entitlement or product, owners without an account, and **sandbox events on a production server**
unless `REVENUECAT_ALLOW_SANDBOX=true` (see Going live: App Review buys in the sandbox). The
period comes from the product id (`ids.ts`; Google Play's `id:base-plan` is understood), else from
the period's length.

The route answers 401 to a wrong `Authorization`, 400 to a body that isn't a RevenueCat event,
500 when the events couldn't be queued (RevenueCat retries 5 times over about 2.5 hours, and
the Retry button on the webhook page resends one). Failures go to Sentry in the `billing` alert
group, with `sync-billing-customer` and the `/api/billing/*` routes.

### Configuration

Every id and key comes from the environment. The defaults match the names below, so in
development only the keys need setting.

**App (public, in the bundle; `.env` and EAS):**

| Variable | What |
|---|---|
| `EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY` | The Test Store's SDK key. Used only in development builds (`__DEV__`); a release build never reads it (RevenueCat crashes release builds that use it, on purpose) |
| `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` | The App Store app's public SDK key (`appl_…`) |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY` | The Play Store app's public SDK key (`goog_…`) |
| `EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID` | Optional, default `plus` |
| `EXPO_PUBLIC_REVENUECAT_OFFERING_ID` | Optional, default `default` (the current offering if it's missing) |
| `EXPO_PUBLIC_REVENUECAT_PRODUCT_MONTHLY` / `_ANNUAL` | Optional, default `petto_plus_monthly` / `petto_plus_annual` |

The id variables are read by the server too (same names), so they're set once.

**Server (secret, never `EXPO_PUBLIC_`):**

| Variable | What |
|---|---|
| `BILLING_PROVIDER` | `revenuecat` (default). `mock` only with `ENABLE_MOCK_PURCHASES=true`, never in production |
| `REVENUECAT_WEBHOOK_AUTH` | The webhook's Authorization value, at least 16 characters, the same in RevenueCat's webhook settings |
| `REVENUECAT_SECRET_API_KEY` | A v2 secret key (`sk_…`) that can read customer information. Without it (or the project id) there's no sync: the webhook alone brings changes |
| `REVENUECAT_PROJECT_ID` | The project's id (`proj…`), from the dashboard's address bar after `/projects/` |
| `REVENUECAT_ALLOW_SANDBOX` | `true` to let sandbox purchases change plans on a production server (App Review). Development always takes them |
| `APP_ENV` | `production` on the production server. `NODE_ENV=production` counts too |

A client export holds none of the server variables (checked with an Android export: no secret,
no billing server code).

### Setting it up now (no store accounts needed)

1. **Project.** Sign up at https://app.revenuecat.com, then **Create new project**, named
   `PETTO`.
2. **Test Store.** In the sidebar, **Apps and providers**. Under **Test configuration**, create
   the Test Store if there isn't one, and copy its **API key**.
3. **Products.** Sidebar → **Product catalog** → **Products** → **+ New**, in the Test Store:
   - `petto_plus_monthly`, duration 1 month, price $3.99.
   - `petto_plus_annual`, duration 1 year, price $29.99, **Free trial** ticked, 1 week.

   A product can't be edited once saved, so check the ids before saving.
4. **Entitlement.** **Product catalog** → **Entitlements** → **+ New**: identifier `plus`,
   description "PETTO Plus". Open it, **Attach**, and attach both products.
5. **Offering.** **Product catalog** → **Offerings** → **+ New**: identifier `default`,
   description "PETTO Plus". Add two packages: **Monthly** (`$rc_monthly`) with
   `petto_plus_monthly`, and **Annual** (`$rc_annual`) with `petto_plus_annual`. Make it the
   current (default) offering.
6. **Secret key** (for the sync). **Project settings** → **API keys** → **+ New secret API key**,
   named `petto-server`, API version **v2**, with read access to **customer information**
   (`customer_information:subscriptions:read`). Copy it now; it's shown once. Note the project
   id from the address bar (`app.revenuecat.com/projects/<this part>/…`).
7. **`.env`**, then restart Metro:
   ```
   BILLING_PROVIDER=revenuecat
   ENABLE_MOCK_PURCHASES=
   EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY=<the Test Store key>
   REVENUECAT_SECRET_API_KEY=sk_...
   REVENUECAT_PROJECT_ID=proj...
   REVENUECAT_WEBHOOK_AUTH=<a long random string: openssl rand -hex 24>
   ```
8. **Webhook.** Start the tunnel (`docs/local-webhooks.md`). Then **Integrations** →
   **Webhooks** → **+ Add new configuration**: name `PETTO dev`, URL
   `https://<tunnel>/api/webhooks/revenuecat`, **Authorization header value** the same string as
   `REVENUECAT_WEBHOOK_AUTH`, environment **Sandbox** (or both), all apps, all events. Save, then
   **Send test event**: the endpoint answers `200 {"received":true,…,"ignored":"test"}`.
9. **New development build.** The SDK is native code, so Expo Go and the current dev build can't
   buy: `npx expo run:ios` / `npx expo run:android`, or `eas build --profile development`.

### Testing with the Test Store

With Metro, the Inngest Dev Server and the tunnel running, and the new development build:

1. A Free owner opens Plus: the prices are the Test Store's. Tap **Subscribe**: RevenueCat's
   test sheet opens. **Cancel** there returns to the Plus page as it was; **failed purchase**
   shows "Plus isn't active yet"; **successful purchase** shows "Activating Plus…" then the
   welcome. The Inngest Dev Server shows `sync-billing-customer` and `apply-billing-event`; the
   webhook brings `rc_<id>` (applied, or ignored as stale if the sync came first and was newer).
   A welcome email follows when Resend is set up.
2. **Renewals:** Test Store subscriptions renew on their own, a monthly one every 5 minutes and
   an annual one every hour, up to 5 times, then expire. Each RENEWAL arrives as `renewed`, and
   the final EXPIRATION sends the owner to Free.
3. **Restore:** sign out, sign in as the same owner, Account → Restore purchases. Sign in as
   another owner and restore: RevenueCat transfers the purchase (TRANSFER), the first owner goes
   to Free, the second gets Plus. (Whether it transfers depends on the project's restore
   behaviour setting.)
4. **Cancel, renewal back on, refund, grace period, product change:** the Test Store has no
   store page for these, so send RevenueCat-shaped events to the local webhook:
   ```bash
   node --env-file=.env scripts/send-revenuecat-event.mjs CANCELLATION user_xxx
   node --env-file=.env scripts/send-revenuecat-event.mjs UNCANCELLATION user_xxx
   node --env-file=.env scripts/send-revenuecat-event.mjs REFUND user_xxx
   node --env-file=.env scripts/send-revenuecat-event.mjs INITIAL_PURCHASE user_xxx --trial
   node --env-file=.env scripts/send-revenuecat-event.mjs BILLING_ISSUE user_xxx
   ```
   They're processed exactly like RevenueCat's (marked SANDBOX).
5. **Manage subscription** on a Test Store purchase opens the store's subscriptions page (it
   won't list a Test Store purchase; that's expected).

### Going live (when the store accounts exist)

No code changes. Each step is in `PLAN.md`, Phase 11 and Phase 13:

1. Create the products in App Store Connect and Play Console with the **same ids**
   (`petto_plus_monthly`, `petto_plus_annual`), the 7-day free trial on Annual.
2. In RevenueCat, add the App Store and Play Store apps, connect their credentials, and attach
   their products to the `plus` entitlement and the `default` offering.
3. Set the production env: the iOS and Android SDK keys (`EXPO_PUBLIC_…` on EAS), and on the
   server `BILLING_PROVIDER=revenuecat`, `APP_ENV=production`, `REVENUECAT_SECRET_API_KEY`,
   `REVENUECAT_PROJECT_ID`, `REVENUECAT_WEBHOOK_AUTH`; `ENABLE_MOCK_PURCHASES` unset; no Test
   Store key in the production profile. Add a production webhook in RevenueCat pointing at the
   deployed `/api/webhooks/revenuecat`.
4. Rebuild (`eas build --profile production`).

**App Review buys with a sandbox account against the production server.** Set
`REVENUECAT_ALLOW_SANDBOX=true` on the production server while a version is in review (or keep
it on: sandbox purchases cost nothing and only reviewers and testers make them), and send the
production webhook's **Sandbox** events too. Otherwise the reviewer's purchase never unlocks
Plus and the review can fail.
