/**
 * Replaying mutations by key, without the database, so it can be tested.
 * `idempotency.ts` plugs in the Neon table.
 */

/** The header the app sends a mutation's key in. */
export const IDEMPOTENCY_HEADER = "Idempotency-Key";

/** Keys are made on the device (a UUID); anything else is refused. */
export function isValidIdempotencyKey(key: string): boolean {
  return key.length >= 8 && key.length <= 255 && /^[A-Za-z0-9_-]+$/.test(key);
}

export type StoredResponse = {
  key: string;
  userId: string;
  endpoint: string;
  responseStatus: string;
  responseBody: unknown;
};

export type IdempotencyStore = {
  find(key: string): Promise<StoredResponse | null>;
  save(row: StoredResponse): Promise<void>;
};

/**
 * What a request with an already-used key gets: the response stored for it, or
 * a 409 when the key was used by someone else or on another endpoint.
 */
export function replayStored(
  stored: StoredResponse,
  userId: string,
  endpoint: string,
): Response {
  if (stored.userId !== userId || stored.endpoint !== endpoint) {
    return Response.json(
      { error: "Idempotency key conflict", code: "idempotency_conflict" },
      { status: 409 },
    );
  }
  return Response.json(stored.responseBody, {
    status: parseInt(stored.responseStatus, 10),
  });
}

/**
 * Runs `run` once per key: a replayed key gets the first answer and changes
 * nothing. Answers the client should act on (2xx and 4xx) are stored; a server
 * error isn't, so a retry runs it again.
 */
export async function runIdempotent(
  store: IdempotencyStore,
  key: string,
  userId: string,
  endpoint: string,
  run: () => Promise<Response>,
): Promise<Response> {
  const stored = await store.find(key);
  if (stored) return replayStored(stored, userId, endpoint);

  const response = await run();
  if (response.status < 500) {
    let body: unknown = null;
    try {
      body = await response.clone().json();
    } catch {
      body = null;
    }
    await store.save({
      key,
      userId,
      endpoint,
      responseStatus: String(response.status),
      responseBody: body,
    });
  }
  return response;
}
