import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSentryTrace, routeName, spanStatus, startTrace } from "./tracing";

describe("routeName", () => {
  it("names a route the same whatever its ids", () => {
    assert.equal(
      routeName("get", "/api/pets/3f2a1b4c-1111-4a2b-9c3d-0123456789ab/health/9e8d7c6b-2222-4f3e-8d2c-ba9876543210"),
      "GET /api/pets/[id]/health/[id]",
    );
    assert.equal(routeName("GET", "/api/notifications/123"), "GET /api/notifications/[id]");
  });

  it("keeps the route's own words", () => {
    assert.equal(routeName("POST", "/api/care/occurrences/action"), "POST /api/care/occurrences/action");
    assert.equal(routeName("PUT", "/api/push-tokens/local-reminders"), "PUT /api/push-tokens/local-reminders");
  });
});

describe("spanStatus", () => {
  it("maps HTTP answers to Sentry's statuses", () => {
    assert.equal(spanStatus(200), "ok");
    assert.equal(spanStatus(304), "ok");
    assert.equal(spanStatus(400), "invalid_argument");
    assert.equal(spanStatus(401), "unauthenticated");
    assert.equal(spanStatus(403), "permission_denied");
    assert.equal(spanStatus(404), "not_found");
    assert.equal(spanStatus(409), "already_exists");
    assert.equal(spanStatus(422), "invalid_argument");
    assert.equal(spanStatus(429), "resource_exhausted");
    assert.equal(spanStatus(500), "internal_error");
    assert.equal(spanStatus(502), "internal_error");
    assert.equal(spanStatus(503), "unavailable");
  });
});

describe("parseSentryTrace", () => {
  const traceId = "0123456789abcdef0123456789abcdef";
  const spanId = "0123456789abcdef";

  it("reads the app's trace and its sampling decision", () => {
    assert.deepEqual(parseSentryTrace(`${traceId}-${spanId}-1`), { traceId, parentSpanId: spanId, sampled: true });
    assert.deepEqual(parseSentryTrace(`${traceId}-${spanId}-0`), { traceId, parentSpanId: spanId, sampled: false });
    assert.deepEqual(parseSentryTrace(`${traceId}-${spanId}`), { traceId, parentSpanId: spanId });
  });

  it("ignores a missing or malformed header", () => {
    assert.equal(parseSentryTrace(null), null);
    assert.equal(parseSentryTrace("nonsense"), null);
    assert.equal(parseSentryTrace(`${traceId}-short-1`), null);
  });
});

describe("startTrace", () => {
  it("continues the app's trace and follows its decision", () => {
    const traceId = "0123456789abcdef0123456789abcdef";
    const request = new Request("https://petto.test/api/pets/3f2a1b4c-1111-4a2b-9c3d-0123456789ab", {
      headers: { "sentry-trace": `${traceId}-0123456789abcdef-0` },
    });
    const trace = startTrace(request);
    assert.equal(trace.traceId, traceId);
    assert.equal(trace.parentSpanId, "0123456789abcdef");
    assert.equal(trace.sampled, false);
    assert.equal(trace.name, "GET /api/pets/[id]");
    assert.match(trace.spanId, /^[0-9a-f]{16}$/);
  });

  it("starts a new trace for a request without one", () => {
    const trace = startTrace(new Request("https://petto.test/api/me", { method: "PATCH" }));
    assert.match(trace.traceId, /^[0-9a-f]{32}$/);
    assert.equal(trace.parentSpanId, undefined);
    assert.equal(trace.name, "PATCH /api/me");
  });
});
