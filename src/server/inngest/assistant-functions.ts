import { randomUUID } from "crypto";
import { and, desc, eq, lte } from "drizzle-orm";
import { NonRetriableError } from "inngest";
import { inngest } from "./client";
import { db } from "../db";
import { assistantMessages } from "../db/schema";
import { generateAssistantReply, type HistoryMessage } from "../ai/assistant-reply";
import { buildAssistantContext } from "../assistant/context";
import { DEFAULT_LANGUAGE, toLanguage } from "../language";

// How much of the conversation the assistant rereads with each message.
const HISTORY_MESSAGES = 30;

const OUTCOMES = {
  added: "the owner added it to the pet's care",
  dismissed: "the owner dismissed it",
  pending: "the owner hasn't answered it yet",
} as const;

/** An earlier reply as the assistant reads it back, with what became of its cards. */
function historyContent(row: typeof assistantMessages.$inferSelect): string {
  if (row.role !== "assistant" || row.activities.length === 0) return row.content;
  const offered = row.activities
    .map((a) => `- "${a.title}": ${OUTCOMES[a.status] ?? OUTCOMES.pending}`)
    .join("\n");
  return `${row.content}\n\n[Care activities you offered:\n${offered}]`;
}

/**
 * The assistant's reply to an owner's message in a pet's chat. The app shows
 * the pending reply as a typing indicator and polls it until it's written.
 */
export const assistantReplyJob = inngest.createFunction(
  {
    id: "assistant-reply",
    name: "Assistant reply",
    triggers: [{ event: "assistant/message.sent" }],
    retries: 2,
    // One reply at a time in a pet's chat, so they come back in order.
    concurrency: { key: "event.data.petId", limit: 1 },
    // Only once every retry has failed, so the app stops waiting.
    onFailure: async ({ event, error }) => {
      const { replyId } = event.data.event.data as { replyId: string };
      console.error(`[inngest:assistant] Reply ${replyId} failed:`, error.message);
      await db
        .update(assistantMessages)
        .set({ status: "failed" })
        .where(eq(assistantMessages.id, replyId));
    },
  },
  async ({ event, step }) => {
    const { replyId, userId, petId, timeZone } = event.data as {
      replyId: string;
      userId: string;
      petId: string;
      timeZone: string;
      language?: string;
    };
    const language = toLanguage(event.data.language) ?? DEFAULT_LANGUAGE;

    const context = await step.run("read-pet-care", async () => {
      const built = await buildAssistantContext(userId, petId, timeZone);
      if (!built) throw new NonRetriableError("Pet not found");
      return built;
    });

    const history = await step.run("read-conversation", async () => {
      const [reply] = await db
        .select({ createdAt: assistantMessages.createdAt })
        .from(assistantMessages)
        .where(and(eq(assistantMessages.id, replyId), eq(assistantMessages.userId, userId)));
      // The conversation was cleared while the reply was on its way.
      if (!reply) throw new NonRetriableError("Reply no longer exists");

      const rows = await db
        .select()
        .from(assistantMessages)
        .where(
          and(
            eq(assistantMessages.petId, petId),
            eq(assistantMessages.userId, userId),
            eq(assistantMessages.status, "completed"),
            lte(assistantMessages.createdAt, reply.createdAt),
          ),
        )
        .orderBy(desc(assistantMessages.createdAt))
        .limit(HISTORY_MESSAGES);

      return rows.reverse().map(
        (row): HistoryMessage => ({
          role: row.role === "assistant" ? "assistant" : "owner",
          content: historyContent(row),
          imageUrl: row.imageUrl,
        }),
      );
    });

    if (!history.length || history[history.length - 1].role !== "owner") {
      throw new NonRetriableError("No owner message to answer");
    }

    const answer = await step.run("write-reply", () =>
      generateAssistantReply({ context: context.text, history, language, today: context.today }),
    );

    await step.run("save-reply", async () => {
      await db
        .update(assistantMessages)
        .set({
          status: "completed",
          content: answer.reply,
          activities: answer.activities.map((a) => ({
            ...a,
            id: randomUUID(),
            status: "pending" as const,
          })),
        })
        .where(eq(assistantMessages.id, replyId));
    });

    console.log(`[inngest:assistant] Reply ${replyId}: activities=${answer.activities.length}`);
    return { replyId, activities: answer.activities.length };
  },
);
