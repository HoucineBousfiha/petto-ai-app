// Sends a sample of API requests to Sentry as performance transactions: the
// route, how long it took and how it answered. Like report-error.ts, a plain
// HTTP call (Sentry's envelope endpoint), sent after the response so it never
// slows the app down. Nothing from the request body or query string is sent.

import { deferTask } from "expo-server";
import { sentryEnvironment, sentryTarget, type TraceLink } from "./report-error";

/**
 * Share of requests traced when the app didn't decide for them:
 * SENTRY_TRACES_SAMPLE_RATE, 0.2 when unset.
 */
function sampleRate(): number {
  const rate = Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.2);
  return Number.isFinite(rate) ? Math.min(1, Math.max(0, rate)) : 0;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * "GET /api/pets/3f2a…/health/9b1c…" → "GET /api/pets/[id]/health/[id]": one
 * transaction name per route, whatever the ids.
 */
export function routeName(method: string, pathname: string): string {
  const path = pathname
    .split("/")
    .map((segment) => (UUID.test(segment) || /^\d+$/.test(segment) ? "[id]" : segment))
    .join("/");
  return `${method.toUpperCase()} ${path}`;
}

/** Sentry's span status for an HTTP answer. */
export function spanStatus(httpStatus: number): string {
  if (httpStatus < 400) return "ok";
  if (httpStatus === 401) return "unauthenticated";
  if (httpStatus === 403) return "permission_denied";
  if (httpStatus === 404) return "not_found";
  if (httpStatus === 409) return "already_exists";
  if (httpStatus === 429) return "resource_exhausted";
  if (httpStatus < 500) return "invalid_argument";
  if (httpStatus === 503) return "unavailable";
  return "internal_error";
}

/** Random lowercase hex: 16 bytes for a trace or event id, 8 for a span id. */
export const hex = (bytes: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");

/**
 * The app's `sentry-trace` header ("<trace id>-<span id>-<sampled>"), which the
 * React Native SDK adds to its requests. Continuing it shows the app's request
 * and the route's work as one trace in Sentry.
 */
export function parseSentryTrace(
  header: string | null,
): { traceId: string; parentSpanId: string; sampled?: boolean } | null {
  const match = header?.trim().match(/^([0-9a-f]{32})-([0-9a-f]{16})(?:-([01]))?$/);
  if (!match) return null;
  const [, traceId, parentSpanId, sampled] = match;
  return { traceId, parentSpanId, ...(sampled ? { sampled: sampled === "1" } : {}) };
}

export type Trace = TraceLink & { name: string; start: number; sampled: boolean; parentSpanId?: string };

/** Starts a request's trace: the app's, when it sent one, and its sampling decision with it. */
export function startTrace(request: Request): Trace {
  const parent = parseSentryTrace(request.headers.get("sentry-trace"));
  return {
    traceId: parent?.traceId ?? hex(16),
    spanId: hex(8),
    parentSpanId: parent?.parentSpanId,
    name: routeName(request.method, new URL(request.url).pathname),
    start: Date.now() / 1000,
    sampled: parent?.sampled ?? Math.random() < sampleRate(),
  };
}

/** Sends the finished request as a transaction, if it was sampled and Sentry is set up. */
export async function sendTransaction(trace: Trace, httpStatus: number, end = Date.now() / 1000): Promise<void> {
  if (!trace.sampled) return;
  await sendTransactionEvent({
    transaction: trace.name,
    transaction_info: { source: "route" },
    start_timestamp: trace.start,
    timestamp: end,
    platform: "node",
    environment: sentryEnvironment(),
    contexts: {
      trace: {
        trace_id: trace.traceId,
        span_id: trace.spanId,
        ...(trace.parentSpanId ? { parent_span_id: trace.parentSpanId } : {}),
        op: "http.server",
        status: spanStatus(httpStatus),
      },
    },
    tags: { "http.status_code": String(httpStatus) },
    spans: [],
  });
}

/**
 * Sends one transaction event (its root span in `contexts.trace`, children in
 * `spans`) through Sentry's envelope endpoint. Does nothing without SENTRY_DSN;
 * never throws.
 */
export async function sendTransactionEvent(fields: Record<string, unknown>): Promise<void> {
  const target = sentryTarget();
  if (!target) return;
  const eventId = hex(16);
  const event = { type: "transaction", event_id: eventId, ...fields };
  const envelope = [
    JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() }),
    JSON.stringify({ type: "transaction" }),
    JSON.stringify(event),
  ].join("\n");
  try {
    await fetch(`${target.base}/envelope/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-sentry-envelope", "X-Sentry-Auth": target.auth },
      body: envelope,
      signal: AbortSignal.timeout(3_000),
    });
  } catch {
    // Tracing must never fail a request or a job.
  }
}

/**
 * Runs `task` once the response is on its way, keeping the request alive until
 * it's done (EAS Hosting). Where the runtime can't defer (local dev), it runs
 * now without being awaited.
 */
export function afterResponse(task: () => Promise<void>): void {
  try {
    deferTask(task);
  } catch {
    void task().catch(() => {});
  }
}
