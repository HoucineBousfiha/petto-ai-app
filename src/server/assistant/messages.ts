import { and, eq } from "drizzle-orm";
import { db } from "../db";
import { assistantMessages } from "../db/schema";
import { inngest } from "../inngest/client";
import type { Language } from "../language";
import type { AssistantMessage } from "./types";

type Row = typeof assistantMessages.$inferSelect;

/** A message as the app sees it. */
export function toAssistantMessage(row: Row): AssistantMessage {
  return {
    id: row.id,
    petId: row.petId,
    role: row.role === "assistant" ? "assistant" : "owner",
    content: row.content,
    imageUrl: row.imageUrl ?? null,
    status: row.status as AssistantMessage["status"],
    activities: row.activities ?? [],
    healthEntries: row.healthEntries ?? [],
    healthReport: row.healthReport ?? false,
    plusOffer: row.plusOffer ?? false,
    createdAt: row.createdAt.toISOString(),
  };
}

/** One of the owner's messages, or null if it isn't theirs. */
export async function findOwnMessage(userId: string, id: string): Promise<Row | null> {
  const [row] = await db
    .select()
    .from(assistantMessages)
    .where(and(eq(assistantMessages.id, id), eq(assistantMessages.userId, userId)))
    .limit(1);
  return row ?? null;
}

/** Asks Inngest to write a pending reply; marks it failed if the request doesn't go through. */
export async function requestReply(reply: Row, timeZone: string, language: Language): Promise<Row> {
  try {
    await inngest.send({
      name: "assistant/message.sent",
      data: { replyId: reply.id, userId: reply.userId, petId: reply.petId, timeZone, language },
    });
    return reply;
  } catch (err) {
    console.error(`[assistant] Couldn't start reply ${reply.id}:`, err);
    const [failed] = await db
      .update(assistantMessages)
      .set({ status: "failed" })
      .where(eq(assistantMessages.id, reply.id))
      .returning();
    return failed ?? { ...reply, status: "failed" };
  }
}

/** The message id at the end of the path, before any of `trailing` segments. */
export function messageIdFrom(request: Request, trailing = 0): string | null {
  const segments = new URL(request.url).pathname.split("/").filter(Boolean);
  const id = segments[segments.length - 1 - trailing] ?? "";
  return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}
