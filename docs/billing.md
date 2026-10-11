# Billing: Free and Plus

PETTO has two plans, Free and Plus. No payment provider has been chosen yet, so purchases
are a **mock**: tapping Subscribe takes no money, but the owner becomes Plus through the same
pipeline a real provider will use. The only fake part is the payment.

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

Prices are for display only and live in `src/utils/plus-prices.ts`: Monthly $3.99, Annual
$29.99 (about $2.50 a month, 37% off). Annual starts with a 7-day free trial (`TRIAL_DAYS`),
once per owner. There is no regional pricing.

**Always free.** These never read the plan: care plans, reminders (server and on the
phone), snooze, Done/Skip, the offline queue, History, missed tracking, manual health
records and notifications. `src/server/billing/reminder-path.test.ts` walks every import of
the reminder path and fails if any of it reaches the plan or billing code.

**When Plus ends,** the owner keeps every pet, plan and reminder. Only adding a pet past the
free count is refused, and the assistant, documents and PDF drop to the free limits.
Deleting is always allowed. Pets are never archived or locked.

## How a plan changes

```
App (Subscribe / Cancel)
  │  POST /api/billing/mock/subscribe | cancel | reset    (Idempotency-Key header)
  ▼
mock route: reads the entitlement, builds a normalized BillingEvent (mock-provider.ts)
  │  emitBillingEvent(): billing_events row (unapplied) + Inngest "billing/event.received"
  │  answers 202 { eventId }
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
| `expired` | Free. Ignored if the period was renewed after the end it refers to |
| `reset` | Free and the trial history cleared. Development only |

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
an `expired` event through the same path. The event id is fixed by the owner and the end
(`expire_<user>_<end>`), so a rerun sends nothing new. `effectivePlan` already treats an ended
period as Free before the cron runs; the cron brings the stored row in line.

The mock never renews. A monthly mock subscription becomes Free after a month, and a trial
becomes Free after 7 days unless the owner subscribes again.

### Failures

Both jobs are in the `billing` alert group (`src/server/alert-group.ts`). A job that fails for
good reaches Sentry through `report-failed-jobs`, tagged `alert: billing`. The Sentry alert
rule for it is listed in `docs/observability.md` and hasn't been created yet.

## The mock

**Enable it:** set `ENABLE_MOCK_PURCHASES=true` in the server's `.env`. Without it, the three
mock routes answer 404, as if they didn't exist, and the app never shows test-purchase
controls. **Never set it in production** (Phase 11 checks this).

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
  owner's time zone, the plan, the amount, and how it was paid. A mock purchase says "Test
  purchase: no payment was taken"; a real one will say it was charged through the store.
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

## Plugging in a real provider

Nothing in the app's screens, the limits, the reducer or `apply-billing-event` changes. To add a
provider (RevenueCat, or the stores directly):

1. **Adapter.** Implement `BillingProvider` (`src/server/billing/provider.ts`). Its
   `translate(payload)` turns the provider's notification into `BillingEvent`s, using the
   provider's own event id as `id` (so a redelivery applies once) and its timestamp as
   `occurredAt` (so late deliveries are ignored as stale). Set `source` to the provider's name.
   Map the provider's app user id to our Clerk id: pass the Clerk id as the app user id when
   the app identifies the owner to the provider's SDK.
2. **Webhook.** Add `src/app/api/webhooks/<provider>+api.ts`. Verify the signature (as
   `webhooks/clerk` does with svix), call `translate`, and send each event with
   `emitBillingEvent`. Answer 200 quickly; Inngest does the rest. Add the route to
   `docs/local-webhooks.md` for testing through the tunnel.
3. **Purchase in the app.** In `src/hooks/use-plus-purchase.ts`, replace the `POST` to
   `/api/billing/mock/subscribe` with the SDK's purchase call (the store sheet). Then keep
   `waitForChange`: the webhook's event lands and `pending` clears, exactly as with the mock.
   For `pending` to show at once, have the app tell the server the purchase happened (or rely
   on the webhook's own `billing_events` row).
4. **Restore.** Call the SDK's restore first, then re-read the entitlement, as `restore` already
   does. The provider's webhook brings any change.
5. **Manage / cancel.** Stores don't let an app cancel. In `ManageSubscriptionSheet`, replace
   the cancel button with a link to the store's subscription page (the marked `STORE SEAM`:
   `https://apps.apple.com/account/subscriptions`, or Play's
   `https://play.google.com/store/account/subscriptions?package=com.houcinebousfiha.petto`).
   The store's notification then sends `canceled`.
6. **Localized prices.** Replace `PLUS_PRICES` in `src/utils/plus-prices.ts` with the store's
   localized price strings from the SDK (show them as the store gives them; don't convert
   currencies). The savings and per-month figures should come from the same prices.
7. **Trials.** The store decides who is eligible for a trial. Keep `trialAvailable` for
   display, and let the store's events decide. The reducer still ignores a second
   `trial.started` for one owner.
8. **Expiry.** Providers send their own expiration events, so `expire-entitlements` becomes a
   safety net. If renewals can arrive a little after the period end, add a short grace period
   to its query, so an owner isn't sent to Free between the end and the renewal.
9. **Turn the mock off** everywhere except development (`ENABLE_MOCK_PURCHASES` unset).
