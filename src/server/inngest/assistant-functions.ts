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

const HEALTH_OUTCOMES = {
  added: "the owner added it to the health record",
  dismissed: "the owner dismissed it",
  pending: "the owner hasn't answered it yet",
} as const;

/** An earlier reply as the assistant reads it back, with what became of its cards. */
function historyContent(row: typeof assistantMessages.$inferSelect): string {
  const healthEntries = row.healthEntries ?? [];
  if (row.role !== "assistant" || (row.activities.length === 0 && healthEntries.length === 0 && !row.healthReport)) {
    return row.content;
  }
  const notes: string[] = [];
  if (row.activities.length) {
    const offered = row.activities
      .map((a) => `- "${a.title}": ${OUTCOMES[a.status] ?? OUTCOMES.pending}`)
      .join("\n");
    notes.push(`[Care activities you offered:\n${offered}]`);
  }
  if (healthEntries.length) {
    const offered = healthEntries
      .map((h) => {
        const name = (h.entry.data as { name?: string; reason?: string; clinic?: string }).name ?? "";
        return `- ${h.entry.kind}${name ? ` "${name}"` : ""}: ${HEALTH_OUTCOMES[h.status] ?? HEALTH_OUTCOMES.pending}`;
      })
      .join("\n");
    notes.push(`[Health record entries you offered:\n${offered}]`);
  }
  if (row.healthReport) notes.push("[You offered the health record as a PDF to download.]");
  return `${row.content}\n\n${notes.join("\n")}`;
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
          healthEntries: answer.healthEntries.map((entry) => ({
            id: randomUUID(),
            entry,
            status: "pending" as const,
          })),
          healthReport: answer.healthReport,
        })
        .where(eq(assistantMessages.id, replyId));
    });

    console.log(
      `[inngest:assistant] Reply ${replyId}: activities=${answer.activities.length} healthEntries=${answer.healthEntries.length} healthReport=${answer.healthReport}`,
    );
    return { replyId, activities: answer.activities.length, healthEntries: answer.healthEntries.length };
  },
);
