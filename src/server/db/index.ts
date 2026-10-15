import { neon, Pool } from "@neondatabase/serverless";
import { drizzle as drizzleHttp } from "drizzle-orm/neon-http";
import { drizzle as drizzleWebSocket } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

// The server runs on EAS Hosting (Cloudflare Workers), where a connection
// opened during one request can't be used by another: a shared WebSocket pool
// made queries fail at random once two requests overlapped. So queries go
// over HTTP, one request each, and a transaction gets a connection of its own
// that it closes when it ends.

// neon() throws at once on a missing URL; without DATABASE_URL (unit tests)
// the first query fails instead, as it did with the pool.
const url = process.env.DATABASE_URL || "postgresql://DATABASE_URL-not-set@localhost/none";

export const db = drizzleHttp(neon(url), { schema });

function transactionDb(pool: Pool) {
  return drizzleWebSocket(pool, { schema });
}

export type Transaction = Parameters<Parameters<ReturnType<typeof transactionDb>["transaction"]>[0]>[0];

/** Runs `run` in one transaction, on a connection opened for it and closed after. */
export async function transaction<T>(run: (tx: Transaction) => Promise<T>): Promise<T> {
  const pool = new Pool({ connectionString: url });
  try {
    return await transactionDb(pool).transaction(run);
  } finally {
    await pool.end();
  }
}
