# Observability (Sentry)

The app and the server report to the same Sentry project: `imhcndev / petto-ai-app`.

## What reaches Sentry

**From the app** (`@sentry/react-native`, set up in `src/app/_layout.tsx`): crashes and errors,
the signed-in owner's id, traces of the app's requests, session replays with all text and
images masked, and "Report an issue" from the menu.

The app also reports a PETTO Plus purchase that went wrong on the phone, tagged `alert: billing`
with a `billing_problem` tag (`src/billing/report-billing-problem.ts`):

| `billing_problem` | When |
|---|---|
| `store_error` | The store answered a purchase or restore with an unexpected error (`store_code` says which) |
| `identify_failed` | RevenueCat couldn't be pointed at the signed-in owner |
| `plans_unavailable` | The store's plans didn't load when the owner tapped Subscribe |
| `not_confirmed` | The store took the payment, but Plus wasn't applied after 30 s |
| `not_applied` | The store took the payment, but the server's plan didn't change |

| `test_store_failure` | "Failed purchase" chosen on the Test Store's sheet (development builds only), to try the alert |

A closed sheet, a payment waiting for approval (Ask to Buy) and no connection are normal and
aren't sent.

**From the server** (plain HTTP calls, no SDK, because the server bundle can't take a native
module: `src/server/report-error.ts`, `src/server/tracing.ts`):

| What | When | `alert` tag |
|---|---|---|
| A job that failed for good (retries used up) | Every Inngest function, through `report-failed-jobs` (`src/server/inngest/monitoring-functions.ts`) | `reminders`, `ai`, `billing` or `other` |
| A push Expo refused, or a receipt error from FCM/APNs | `deliver-care-reminder`; an uninstalled app (`DeviceNotRegistered`) isn't reported | `reminders` |
| A document the AI couldn't read, a description it couldn't read, a summary rewrite that failed | Inside the intake jobs; the job itself carries on | `ai` |
| An API route that answered 500 (or 502 for an unreadable AI answer) | `withAuth` in `src/server/http.ts`, with the route and the owner's id | `api` |
| The Clerk webhook failing (secret missing, event not queued) | `src/server/routes/api/webhooks/clerk+api.ts` | `api` |
| A sample of API requests as transactions: route, duration, status | `withAuth`, sent after the response | (performance) |

Which job belongs to which group is in `src/server/alert-group.ts`. A new job is reported
without doing anything; add it to `REMINDER_JOBS`, `AI_JOBS` or `BILLING_JOBS` there if its failure should page.
`billing` is `apply-billing-event` and `expire-entitlements` (Plus, `docs/billing.md`): a failure there
can leave an owner who paid on Free.

Reports carry ids only (`intakeId`, `reminderKey`, `runId`…), never what an owner typed, a
document's text or what the AI read. Reports of one kind of failure group into one issue
whatever ids their messages hold (`errorFingerprint`), so one bad night is one alert, not fifty.

API transactions continue the app's trace when the request carries the SDK's `sentry-trace`
header, so a tap in the app and the route behind it show as one trace.

## The assistant in Explore → Agents

Each assistant reply is sent as an agent run, following Sentry's manual instrumentation for
agents (`src/server/agent-tracing.ts`, called from the `assistant-reply` job):

```
invoke_agent PETTO Assistant          gen_ai.invoke_agent, the whole reply, from the owner's message
├─ read pet care                      building the pet's context
├─ read conversation                  the last 30 messages
├─ write reply
│  └─ chat claude-sonnet-5-5          gen_ai.chat, the Claude call
└─ save reply
```

- **Conversations** group by `gen_ai.conversation.id`, which is the pet's id (one chat per pet),
  and show the owner's id as the user.
- **The model call** carries the model asked for and the one that answered (they differ when
  the API fell back), thinking effort, max tokens, stop reason, response id, photos sent, and
  tokens: input (cache reads and writes included, as Sentry's cost needs), cached, output,
  total. Sentry works out the cost from the model and the tokens.
- **The run** carries the same tokens, the language, how many messages the model reread, and
  what the reply offered (care cards, health entries, the PDF card).
- **Errors**: a refusal or an empty answer marks the model call and the run failed
  (`error.type` `refusal` / `no_answer`); an API error marks the run with the error's class.
  Each failed attempt is a trace; if every retry fails, `report-failed-jobs` also files an issue.
- **No text** (owner's decision, 2026-10-10): no messages, context, prompts or replies, so the
  transcripts in Conversations are empty. Only ids, models, numbers and timings. Changing that
  would need the privacy policy to name Sentry and data-scrubbing rules for the `gen_ai.*`
  message attributes.
- There are no tool spans: the assistant makes one structured call, and its cards are part of
  that answer, not tool calls.

`SENTRY_AGENT_SAMPLE_RATE` (0 to 1, default `1`) sets the share of replies traced; the 25
messages a day per owner bound the volume. Sentry keeps these on the current plan without
Tracing (checked 2026-10-10: a test run showed in Explore → Agents with its cost). The Agents page
shows "Untitled conversation" and an "inputs and outputs weren't captured" banner: that's the
no-text choice, not a fault.

## Server environment

Set these where the API routes run (EAS Hosting env vars in production, `.env` locally):

| Variable | Value |
|---|---|
| `SENTRY_DSN` | The project's DSN, the same one the app uses in `src/app/_layout.tsx`. Without it, server reports only go to the console |
| `SENTRY_ENVIRONMENT` | `production` in production (defaults to `NODE_ENV`) |
| `SENTRY_TRACES_SAMPLE_RATE` | Share of API requests traced when the app didn't decide, 0 to 1 (default `0.2`) |
| `SENTRY_AGENT_SAMPLE_RATE` | Share of assistant replies sent to Explore → Agents, 0 to 1 (default `1`) |

The app traces every request (`tracesSampleRate: 1.0`) and the server follows the app's
decision, so in production nearly every request becomes a transaction. Lower the app's rate
before launch if that uses too much of the Sentry quota.

## Alert rules to create in Sentry

Sentry → Alerts → Create Alert → **Issues**, project `petto-ai-app`, environment `production`.

1. **Reminders failing.** Highest priority: a missed medication reminder loses trust for good.
   - When: *A new issue is created*, or *The issue changes state from resolved to unresolved*,
     or *The issue is seen more than 3 times in 1 hour*
   - If: *The event's tags match* `alert` equals `reminders`
   - Then: email the owner (and push through the Sentry app); action interval **5 minutes**
2. **AI failing.**
   - When: *The issue is seen more than 5 times in 1 hour*, or *A new issue is created*
   - If: `alert` equals `ai`
   - Then: email; action interval **1 hour**
3. **API errors.**
   - When: *A new issue is created*, or *The issue is seen more than 10 times in 1 hour*
   - If: `alert` equals `api`
   - Then: email; action interval **1 hour**
4. **Billing failing** (added with Plus, 2026-10-11): the server's billing jobs and routes, and
   purchases that failed on the phone.
   - When: *A new issue is created*, or *The issue is seen more than 3 times in 1 hour*
   - If: `alert` equals `billing`
   - Then: email; action interval **1 hour**
5. **Slow API** (Alerts → Create Alert → **Performance → Transaction duration**).
   - p95 of `transaction.duration` for `transaction.op:http.server` above **2 s** for 10 minutes.

Everything tagged `other` (cleanup jobs, account sync) shows in Issues without paging.

## Source maps

The `@sentry/react-native/expo` plugin in `app.json` uploads source maps during EAS builds. It
needs `SENTRY_AUTH_TOKEN` as an EAS environment variable (`eas env:create`, visibility *secret*).
After an `eas update`, upload that update's maps with `npx sentry-expo-upload-sourcemaps dist`.
(Phase 11 of `PLAN.md`.)

## Checking it locally

Server reports print to the Metro console as `[where] Name: message`. To see them in Sentry
too, put `SENTRY_DSN` in `.env` and restart Metro. The Inngest Dev Server
(http://localhost:8288) shows each `report-failed-jobs` run and what it reported.
