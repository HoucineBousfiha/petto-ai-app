// Reports a server-side failure (an Inngest job, an API route) to Sentry, the
// same project the app reports to. A plain HTTP call to Sentry's store
// endpoint: the server bundle can't take a native SDK, and this needs none.
//
// Only what's passed in is sent: an error's name and message, and ids and
// statuses as tags. Never pass a document's contents, an owner's description
// or anything the AI read: messages here must be our own wording.

const DSN = process.env.SENTRY_DSN;

type Tags = Record<string, string | number | boolean | null | undefined>;

function storeEndpoint(dsn: string): { url: string; key: string } | null {
  const match = dsn.match(/^https:\/\/([^@]+)@([^/]+)\/(\d+)$/);
  if (!match) return null;
  const [, key, host, project] = match;
  return { url: `https://${host}/api/${project}/store/`, key };
}

/** Never throws, and never holds up the caller for long. */
export async function reportServerError(where: string, error: unknown, tags: Tags = {}): Promise<void> {
  const name = error instanceof Error ? error.name : "Error";
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[${where}] ${name}: ${message}`, tags);

  const endpoint = DSN ? storeEndpoint(DSN) : null;
  if (!endpoint) return;
  try {
    await fetch(endpoint.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${endpoint.key}, sentry_client=petto-server/1.0`,
      },
      body: JSON.stringify({
        platform: "node",
        level: "error",
        logger: where,
        environment: process.env.NODE_ENV ?? "development",
        exception: { values: [{ type: name, value: message.slice(0, 500) }] },
        tags: Object.fromEntries(
          Object.entries({ where, ...tags })
            .filter(([, v]) => v != null)
            .map(([k, v]) => [k, String(v).slice(0, 200)]),
        ),
      }),
      signal: AbortSignal.timeout(3_000),
    });
  } catch {
    // Reporting must never fail the job it reports on.
  }
}
