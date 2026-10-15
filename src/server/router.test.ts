// The router serves every API route from one Expo route (src/server/router.ts).
// These read its route table as text, so they don't load the server: every
// handler file is listed once, at the path its file says, and each path wins
// its own requests in the order the table gives.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, it } from "node:test";
import { matchRoute } from "./route-match";

const SERVER = resolve(__dirname);
const ROUTES_DIR = join(SERVER, "routes", "api");
const source = readFileSync(join(SERVER, "router.ts"), "utf8");

/** import * as name from "./routes/api/…+api" → name: "/api/…" */
const importedPath = new Map<string, string>();
for (const [, name, file] of source.matchAll(/import \* as (\w+) from "\.\/routes(\/api\/[^"]+)\+api";/g)) {
  importedPath.set(name, file);
}

/** The table's rows, in order. */
const routes = [...source.matchAll(/\["(\/api\/[^"]+)", (\w+)\]/g)].map(([, path, name]) => ({ path, name }));

function handlerFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return handlerFiles(full);
    return entry.name.endsWith("+api.ts") ? [full] : [];
  });
}

/** A request path for a route: each [param] filled in. */
function sample(path: string): string {
  return path.replace(/\[[^\]]+\]/g, "abc123");
}

describe("API router", () => {
  it("lists every handler file once, at the path its file gives", () => {
    const files = handlerFiles(ROUTES_DIR).map((file) => `/api/${relative(ROUTES_DIR, file).replace(/\+api\.ts$/, "")}`);
    assert.equal(routes.length, files.length, "one table row per handler file");
    for (const route of routes) {
      assert.equal(importedPath.get(route.name), route.path, `${route.name} is imported from the file for ${route.path}`);
    }
    assert.deepEqual(new Set(routes.map((r) => r.path)), new Set(files));
  });

  it("gives each route its own requests, in the table's order", () => {
    for (const route of routes) {
      assert.equal(matchRoute(routes, sample(route.path))?.path, route.path, sample(route.path));
      assert.equal(matchRoute(routes, `${sample(route.path)}/`)?.path, route.path, `${sample(route.path)}/`);
    }
  });

  it("puts fixed paths before the dynamic ones they look like", () => {
    assert.equal(matchRoute(routes, "/api/pets/intake")?.path, "/api/pets/intake");
    assert.equal(matchRoute(routes, "/api/pets/ai-parse")?.path, "/api/pets/ai-parse");
    assert.equal(matchRoute(routes, "/api/pets/7f3c")?.path, "/api/pets/[id]");
    assert.equal(matchRoute(routes, "/api/pets/7f3c/health/e1/reminder")?.path, "/api/pets/[id]/health/[entryId]/reminder");
    assert.equal(matchRoute(routes, "/api/care/occurrences/action")?.path, "/api/care/occurrences/action");
    assert.equal(matchRoute(routes, "/api/push-tokens/local-reminders")?.path, "/api/push-tokens/local-reminders");
  });

  it("matches nothing else", () => {
    assert.equal(matchRoute(routes, "/api/unknown"), null);
    assert.equal(matchRoute(routes, "/api/pets/a/b/c/d/e"), null);
    assert.equal(matchRoute(routes, "/api/pushxtokens"), null);
  });
});
