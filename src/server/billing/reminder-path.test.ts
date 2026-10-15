// Hard rule: reminders and core care never read the plan. A failed or slow
// entitlement lookup must never stop a medication reminder, Done/Skip/Snooze
// or the missed sweep. This walks every import these modules make, all the
// way down, and fails if any of them reaches the plan or billing code.

import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, it } from "node:test";

const ROOT = resolve(__dirname, "../../..");
const SRC = join(ROOT, "src");

/** The reminder path: server reminders, the missed sweep, the phone's own reminders, and the care actions. */
const REMINDER_PATH = [
  "src/server/inngest/reminder-functions.ts", // plan-care-reminders, deliver-care-reminder
  "src/server/inngest/care-functions.ts", // mark-missed-care, occurrence-action
  "src/utils/local-reminders.ts",
  "src/hooks/use-local-reminders.ts",
  "src/notifications/reminder-actions.ts", // Snooze from a reminder
  "src/offline/care-queue.ts", // queued Done/Skip/Snooze
  "src/server/routes/api/care/occurrences/action+api.ts",
  "src/server/routes/api/care/occurrences+api.ts",
  "src/server/routes/api/care/plans+api.ts",
  "src/server/routes/api/care/plans/[id]+api.ts",
  "src/server/routes/api/care/logs+api.ts",
  "src/server/routes/api/push-tokens/local-reminders+api.ts",
];

/** Where the plan lives: none of it may be reached from the reminder path. */
const FORBIDDEN = [
  "src/server/plan/",
  "src/server/billing/",
  "src/server/caps.ts",
  "src/billing/",
  "src/server/routes/api/billing/",
  "src/server/routes/api/webhooks/revenuecat+api.ts",
  "src/hooks/use-plus-offer.ts",
  "src/utils/plus-prices.ts",
  "src/hooks/use-entitlement.ts",
  "src/hooks/use-plus-purchase.ts",
  "src/utils/paywall.ts",
  "src/components/plus/",
  "src/app/plus.tsx",
];

const IMPORT = /(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|require\(\s*["']([^"']+)["']\s*\)/g;

function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null; // a package
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, join(base, "index.ts"), join(base, "index.tsx")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/** Every file of ours `entry` reaches through its imports, with the chain that reached each. */
function importGraph(entry: string): Map<string, string[]> {
  const seen = new Map<string, string[]>([[entry, [entry]]]);
  const queue = [entry];
  while (queue.length) {
    const file = queue.shift()!;
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(IMPORT)) {
      const target = resolveImport(file, match[1] ?? match[2] ?? match[3]);
      if (!target || seen.has(target)) continue;
      seen.set(target, [...seen.get(file)!, target]);
      queue.push(target);
    }
  }
  return seen;
}

describe("the reminder path", () => {
  for (const entry of REMINDER_PATH) {
    it(`${entry} never imports the plan or billing code`, () => {
      const path = join(ROOT, entry);
      assert.ok(existsSync(path), `${entry} is missing: update this test's list`);
      const graph = importGraph(path);
      assert.ok(graph.size > 1, `${entry} imports nothing we can see: is the import pattern still right?`);
      for (const [file, chain] of graph) {
        const rel = relative(ROOT, file);
        const hit = FORBIDDEN.find((f) => (f.endsWith("/") ? rel.startsWith(f) : rel === f));
        assert.equal(hit, undefined, `${entry} reaches ${rel}: ${chain.map((c) => relative(ROOT, c)).join(" → ")}`);
      }
    });
  }

  it("is checked against the files the plan actually lives in", () => {
    for (const file of ["src/server/plan/limits.ts", "src/server/plan/entitlement.ts", "src/server/billing/events.ts"]) {
      assert.ok(existsSync(join(ROOT, file)), file);
    }
  });
});
