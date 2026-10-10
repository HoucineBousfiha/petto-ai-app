# Clerk webhook in local development

Every account gets its `users` row in Neon from Clerk's webhook, never from the app:

```
Clerk ──POST──▶ /api/webhooks/clerk (svix-verified) ──▶ Inngest ──▶ sync-clerk-user ──▶ users
```

Clerk can't reach `localhost`, so locally the webhook goes through a public tunnel to Metro,
which serves the API routes on port 8081. Without it, a new account signs in but stays on
"Setting up your account" (`503 user_provisioning`), because its row never arrives.

## What has to be running

1. **Metro**: `npx expo start`, serving the API routes on `http://localhost:8081`.
2. **Inngest Dev Server**, which runs `sync-clerk-user` and the other jobs:
   ```bash
   npx inngest-cli@latest dev -u http://localhost:8081/api/inngest
   ```
   `INNGEST_DEV=1` in `.env` points the server's `inngest.send` at it.
3. **The tunnel** (below).

## Option A: ngrok (installed on this Mac)

```bash
ngrok http 8081
```

It prints a public URL like `https://1a2b-3c4d.ngrok-free.app`. The webhook endpoint is that
URL plus `/api/webhooks/clerk`.

The free plan gives a new URL each time ngrok starts, and the Clerk endpoint then has to be
edited. To avoid that, claim the free static domain (ngrok dashboard → Domains) and start it
with it every time:

```bash
ngrok http 8081 --url https://<your-name>.ngrok-free.app
```

ngrok's browser warning page only shows to browsers; Clerk's POSTs go straight through.

## Option B: the Clerk CLI's relay

No ngrok account needed, and the URL can stay the same across restarts:

```bash
npx -y clerk@latest webhooks listen --token "$(npx -y clerk@latest webhooks token)" \
  --forward-to http://localhost:8081/api/webhooks/clerk
```

It prints a relay URL (`https://webhooks.clerk.com/in/c_…/`). Use that as the endpoint
URL below, as it is. Keep the same `--token` to keep the same URL.

## Point Clerk at it (once per URL)

1. Clerk Dashboard → the **development** instance → **Webhooks** → **Add Endpoint**.
2. **Endpoint URL**: the tunnel URL + `/api/webhooks/clerk` (or the relay URL from option B).
3. **Events**: `user.created`, `user.updated`, `user.deleted`. Others are answered 200 and ignored.
4. Create it, open it, and copy its **Signing Secret** (`whsec_…`) into `.env`:
   ```
   CLERK_WEBHOOK_SIGNING_SECRET=whsec_...
   ```
   Then restart Metro so the route reads it.

Each endpoint has its own secret. Deleting and re-adding the endpoint gives a new one, and
every delivery fails with `400 Invalid signature` until `.env` has it.

## Check that it works

- Clerk Dashboard → the endpoint → **Testing** → send `user.created`. The endpoint's log
  should show `200 {"received":true}`, and the Inngest Dev Server
  (http://localhost:8288) a `clerk/user.created` event with a `sync-clerk-user` run.
  (A test event's user doesn't exist in Clerk, so that run's row is a throwaway.)
- Sign up in the app with a new email: the provisioning screen gives way to onboarding within
  a few seconds, and `npm run db:studio` shows the new row in `users`.
- A delivery that failed while the tunnel was down can be resent from the endpoint's
  **Message Attempts** in the dashboard. Replays are safe: `sync-clerk-user` upserts.

## When it doesn't arrive

| Symptom | Cause |
|---|---|
| Endpoint log: connection error / 404 from ngrok | Tunnel not running, or the URL changed (free ngrok restarts). Update the endpoint URL |
| `400 Missing svix headers` | Something other than Clerk called the route, or a proxy stripped the headers |
| `400 Invalid signature` | `.env` has another endpoint's secret, or Metro wasn't restarted after changing it |
| `500 CLERK_WEBHOOK_SIGNING_SECRET is not set` | Missing from `.env`; Metro restarted without it |
| `500 Couldn't queue the event` | Inngest Dev Server not running (Clerk retries on its own) |
| `200` but no `users` row | Look at the `sync-clerk-user` run in the Inngest Dev Server; `DATABASE_URL` must point at the dev branch |

Production doesn't need a tunnel: its endpoint points at the deployed API (Phase 11 of `PLAN.md`),
with its own signing secret in the production env.
