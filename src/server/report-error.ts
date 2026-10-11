// Reports a server-side failure (an Inngest job, an API route) to Sentry, the
// same project the app reports to. A plain HTTP call to Sentry's store
// endpoint: the server bundle can't take a native SDK, and this needs none.
//
// Only what's passed in is sent: an error's name and message, and ids and
// statuses as tags. Never pass a document's contents, an owner's description
// or anything the AI read: messages here must be our own wording.

import { alertGroup, errorFingerprint } from "./alert-group";

type Tags = Record<string, string | number | boolean | null | undefined>;

/** Links an error to the request it happened in (see tracing.ts). */
export type TraceLink = { traceId: string; spanId: string };

/** Where events for SENTRY_DSN go; null when it's unset (local dev) or malformed. */
export function sentryTarget(): { base: string; key: string; auth: string } | null {
  const match = process.env.SENTRY_DSN?.match(/^https:\/\/([^@]+)@([^/]+)\/(\d+)$/);
  if (!match) return null;
  const [, key, host, project] = match;
  return {
    base: `https://${host}/api/${project}`,
    key,
    auth: `Sentry sentry_version=7, sentry_key=${key}, sentry_client=petto-server/1.0`,
  };
}

export function sentryEnvironment(): string {
  return process.env.SENTRY_ENVIRONMENT ?? process.env.NODE_ENV ?? "development";
}

/**
 * Never throws, and never holds up the caller for long. Every report carries an
 * `alert` tag (reminders, ai, billing, api, other) that Sentry's alert rules filter on.
 */
export async function reportServerError(
  where: string,
  error: unknown,
  tags: Tags = {},
  trace?: TraceLink,
): Promise<void> {
  const name = error instanceof Error ? error.name : "Error";
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[${where}] ${name}: ${message}`, tags);

  const target = sentryTarget();
  if (!target) return;
  try {
    await fetch(`${target.base}/store/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Sentry-Auth": target.auth },
      body: JSON.stringify({
        platform: "node",
        level: "error",
        logger: where,
        environment: sentryEnvironment(),
        exception: { values: [{ type: name, value: message.slice(0, 500) }] },
        // One issue per kind of failure, not one per id in its message.
        fingerprint: errorFingerprint(where, name, message),
        tags: Object.fromEntries(
          Object.entries({ alert: alertGroup(where), where, ...tags })
            .filter(([, v]) => v != null)
            .map(([k, v]) => [k, String(v).slice(0, 200)]),
        ),
        ...(trace
          ? { contexts: { trace: { trace_id: trace.traceId, span_id: trace.spanId, op: "http.server" } } }
          : {}),
      }),
      signal: AbortSignal.timeout(3_000),
    });
  } catch {
    // Reporting must never fail the job it reports on.
  }
}
