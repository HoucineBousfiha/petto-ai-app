import Anthropic from "@anthropic-ai/sdk";

export const MODEL_ID = "claude-haiku-4-5-20251001" as const;

const apiKey = process.env.CLAUDE_API_KEY ?? process.env.ANTHROPIC_API_KEY;

if (!apiKey) {
  console.error(
    "[ai/client] CLAUDE_API_KEY is not set in .env — AI features will fail.",
  );
}

export const anthropic = new Anthropic({ apiKey });
