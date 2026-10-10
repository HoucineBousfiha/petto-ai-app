import Anthropic from "@anthropic-ai/sdk";

// The text jobs: reading a description, the starter routine, tidying a spoken
// description, rewriting the summary. Moved from Haiku 4.5 to Sonnet 5.5 by the
// owner's choice, 2026-10-10. Sonnet 5.5 thinks by default; each call sets its
// effort, and its max_tokens leaves room for the thinking.
export const MODEL_ID = "claude-sonnet-5-5" as const;

// Reading a pet's photo (type, breed, age, sex) needs sharper eyes than Haiku
// had: it took a 3-month-old puppy for an adult. Owner's choice, 2026-10-07.
export const PHOTO_MODEL_ID = "claude-sonnet-5-5" as const;

// The assistant chat answers health and care questions as a vet would, so it
// gets the sharper model too. Owner's choice, 2026-10-07.
export const ASSISTANT_MODEL_ID = "claude-sonnet-5-5" as const;

// Reading the owner's vet documents (vaccine cards, vet notes, invoices,
// prescriptions; photos and PDFs) for the Add a pet flow. Owner's choice,
// 2026-10-08. Sonnet 5.5 thinks adaptively by default ("disabled" is refused);
// effort sets how hard. Dates on these papers become reminders, and a wrong
// one is the worst failure, so it reads at high effort.
export const DOCUMENT_MODEL_ID = "claude-sonnet-5-5" as const;
export const DOCUMENT_EFFORT = "high" as const;

// US dollars per million tokens, for the cost recorded with each pet intake.
// Cache writes are the 5-minute kind (1.25× input).
const PRICING: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2.5 },
  // Older intakes' records still name it.
  "claude-haiku-4-5-20251001": { input: 1, output: 5, cacheRead: 0.1, cacheWrite: 1.25 },
};

export type TokenUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

/** What a call cost, from the response's usage; thinking is billed as output. */
export function costOf(model: string, usage: TokenUsage) {
  const price = PRICING[model];
  const tokens = {
    inputTokens: usage.input_tokens,
    outputTokens: usage.output_tokens,
    cacheReadTokens: usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
  };
  const costUsd = price
    ? (tokens.inputTokens * price.input +
        tokens.outputTokens * price.output +
        tokens.cacheReadTokens * price.cacheRead +
        tokens.cacheWriteTokens * price.cacheWrite) /
      1_000_000
    : 0;
  return { model, ...tokens, costUsd: Math.round(costUsd * 1_000_000) / 1_000_000 };
}

const apiKey = process.env.CLAUDE_API_KEY ?? process.env.ANTHROPIC_API_KEY;

if (!apiKey) {
  console.error(
    "[ai/client] CLAUDE_API_KEY is not set in .env — AI features will fail.",
  );
}

export const anthropic = new Anthropic({ apiKey });
