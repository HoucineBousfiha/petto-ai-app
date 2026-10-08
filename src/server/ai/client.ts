import Anthropic from "@anthropic-ai/sdk";

export const MODEL_ID = "claude-haiku-4-5-20251001" as const;

// Reading a pet's photo (type, breed, age, sex) needs sharper eyes than Haiku's:
// it took a 3-month-old puppy for an adult. Owner's choice, 2026-10-07.
export const PHOTO_MODEL_ID = "claude-sonnet-5-5" as const;

// The assistant chat answers health and care questions as a vet would, so it
// gets the sharper model too. Owner's choice, 2026-10-07.
export const ASSISTANT_MODEL_ID = "claude-sonnet-5-5" as const;

const apiKey = process.env.CLAUDE_API_KEY ?? process.env.ANTHROPIC_API_KEY;

if (!apiKey) {
  console.error(
    "[ai/client] CLAUDE_API_KEY is not set in .env — AI features will fail.",
  );
}

export const anthropic = new Anthropic({ apiKey });
