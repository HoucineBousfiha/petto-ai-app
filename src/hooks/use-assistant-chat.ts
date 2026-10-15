import { useAuth } from "@clerk/expo";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import { getT } from "@/i18n";
import type { AssistantMessage } from "@/server/assistant/types";
import { useApi } from "./use-api";
import { handlePlanLimit } from "@/utils/paywall";
import { markAssistantLimitReached, setAssistantUsage } from "./use-assistant-usage";
import { markNewActivities } from "@/utils/new-activities";
import { toast } from "@/utils/toast";

// The reply is written in Inngest; the app checks on it until it's there.
const POLL_MS = 1000;
// After this long, check less often: the job is retrying or the phone was asleep.
const SLOW_POLL_AFTER_MS = 60_000;
const SLOW_POLL_MS = 5000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Each pet's conversation as last seen, so switching back shows it at once. */
const conversations = new Map<string, AssistantMessage[]>();

let localId = 0;

/** What the owner sends: text, a photo already uploaded, or both. */
export type OwnerMessageDraft = {
  text: string;
  imageUrl?: string | null;
  /** The photo's file on the phone, shown until the server has the message. */
  localImageUri?: string | null;
};

/**
 * A pet's chat with the assistant. Sending returns at once with a pending
 * reply (the typing indicator) that's polled until the assistant has written it.
 * `fresh` holds replies that arrived while the chat was open, to type out;
 * `revealed` those that have since finished typing, whose cards animate in.
 */
export function useAssistantChat(petId: string | null) {
  const { apiFetch } = useApi();
  const { userId } = useAuth();
  const [messages, setMessages] = useState<AssistantMessage[]>(() =>
    petId ? (conversations.get(petId) ?? []) : [],
  );
  const [loading, setLoading] = useState(!!petId && !conversations.has(petId));
  const [error, setError] = useState(false);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  const petIdRef = useRef(petId);
  const [shownPetId, setShownPetId] = useState(petId);

  // Another pet: show its conversation as last seen while it reloads.
  if (petId !== shownPetId) {
    setShownPetId(petId);
    setMessages(petId ? (conversations.get(petId) ?? []) : []);
    setLoading(!!petId && !conversations.has(petId));
    setError(false);
    setFresh(new Set());
    setRevealed(new Set());
  }
  useEffect(() => {
    petIdRef.current = petId;
  }, [petId]);

  /** Changes a pet's conversation, on screen too if it's the one showing. */
  const update = useCallback((forPet: string, change: (list: AssistantMessage[]) => AssistantMessage[]) => {
    const next = change(conversations.get(forPet) ?? []);
    conversations.set(forPet, next);
    if (petIdRef.current === forPet) setMessages(next);
  }, []);

  const replace = useCallback(
    (forPet: string, message: AssistantMessage) =>
      update(forPet, (list) => list.map((m) => (m.id === message.id ? message : m))),
    [update],
  );

  const load = useCallback(async () => {
    if (!petId) return;
    try {
      const data = await apiFetch(`/api/assistant/messages?petId=${petId}`);
      // A message sent while this was loading stays until the server has it.
      update(petId, (list) => {
        const loaded = data.messages as AssistantMessage[];
        const unsent = list.filter((m) => m.id.startsWith("local-"));
        return [...loaded, ...unsent];
      });
      if (petIdRef.current === petId) setError(false);
    } catch {
      if (petIdRef.current === petId) setError(true);
    } finally {
      if (petIdRef.current === petId) setLoading(false);
    }
  }, [apiFetch, petId, update]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Checks on pending replies until each is written or has failed.
  const pendingIds = messages
    .filter((m) => m.role === "assistant" && m.status === "pending" && !m.id.startsWith("local-"))
    .map((m) => m.id)
    .join(",");
  useEffect(() => {
    if (!petId || !pendingIds) return;
    let cancelled = false;
    const startedAt = Date.now();
    (async () => {
      let waiting = pendingIds.split(",");
      while (!cancelled && waiting.length) {
        await wait(Date.now() - startedAt > SLOW_POLL_AFTER_MS ? SLOW_POLL_MS : POLL_MS);
        if (cancelled) return;
        const results = await Promise.all(
          waiting.map((id) =>
            apiFetch(`/api/assistant/messages/${id}`)
              .then((d) => d.message as AssistantMessage)
              .catch(() => null),
          ),
        );
        if (cancelled) return;
        for (const message of results) {
          if (!message || message.status === "pending") continue;
          replace(petId, message);
          if (message.status === "completed") setFresh((s) => new Set(s).add(message.id));
        }
        waiting = waiting.filter((id) => {
          const done = results.find((r) => r?.id === id);
          return !done || done.status === "pending";
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiFetch, pendingIds, petId, replace]);

  /**
   * Sends the owner's message: text, an uploaded photo, or both. The photo
   * shows from the phone's copy until the server has it. Resolves false if it
   * couldn't be sent.
   */
  const send = useCallback(
    async ({ text, imageUrl = null, localImageUri = null }: OwnerMessageDraft): Promise<boolean> => {
      if (!petId) return false;
      const n = ++localId;
      const now = new Date().toISOString();
      const ownerTemp: AssistantMessage = {
        id: `local-${n}`,
        petId,
        role: "owner",
        content: text,
        imageUrl: localImageUri ?? imageUrl,
        status: "completed",
        activities: [],
        healthEntries: [],
        healthReport: false,
        plusOffer: false,
        createdAt: now,
      };
      const replyTemp: AssistantMessage = {
        ...ownerTemp,
        id: `local-${n}-reply`,
        role: "assistant",
        content: "",
        imageUrl: null,
        status: "pending",
      };
      update(petId, (list) => [...list, ownerTemp, replyTemp]);

      try {
        const data = await apiFetch("/api/assistant/messages", {
          method: "POST",
          body: JSON.stringify({ petId, text, imageUrl, timezone: timeZone() }),
        });
        const [message, reply] = data.messages as AssistantMessage[];
        update(petId, (list) =>
          list.map((m) => (m.id === ownerTemp.id ? message : m.id === replyTemp.id ? reply : m)),
        );
        if (userId && data.usage) setAssistantUsage(userId, data.usage);
        return true;
      } catch (err) {
        update(petId, (list) => list.filter((m) => m.id !== ownerTemp.id && m.id !== replyTemp.id));
        const t = getT();
        const code = (err as { code?: string }).code;
        if (code === "plan_limit") {
          // Free's messages are used: the card turns to Plus, and the paywall explains it.
          if (userId) markAssistantLimitReached(userId, "free");
          handlePlanLimit(err);
        } else if (code === "daily_limit") {
          if (userId) markAssistantLimitReached(userId);
          Alert.alert(t.assistant.limitReachedTitle, t.assistant.limitReachedBody);
        } else {
          Alert.alert(t.common.somethingWentWrong, t.assistant.sendFailed);
        }
        return false;
      }
    },
    [apiFetch, petId, update, userId],
  );

  /** Asks again for a reply that failed. */
  const retry = useCallback(
    async (id: string) => {
      if (!petId) return;
      update(petId, (list) => list.map((m) => (m.id === id ? { ...m, status: "pending" } : m)));
      try {
        const data = await apiFetch(`/api/assistant/messages/${id}`, {
          method: "POST",
          body: JSON.stringify({ timezone: timeZone() }),
        });
        replace(petId, data.message as AssistantMessage);
      } catch {
        update(petId, (list) => list.map((m) => (m.id === id ? { ...m, status: "failed" } : m)));
        const t = getT();
        Alert.alert(t.common.somethingWentWrong, t.common.checkConnection);
      }
    },
    [apiFetch, petId, replace, update],
  );

  /** The owner's answer to some of a reply's offered care activities: one card, or "Add all". */
  const answerActivities = useCallback(
    async (messageId: string, activityIds: string[], action: "add" | "dismiss") => {
      if (!petId) return;
      const before = (conversations.get(petId) ?? []).find((m) => m.id === messageId);
      // Dismissing shows at once; adding waits for the server, the button spinning.
      if (action === "dismiss") {
        update(petId, (list) =>
          list.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  activities: m.activities.map((a) =>
                    activityIds.includes(a.id) ? { ...a, status: "dismissed" } : a,
                  ),
                }
              : m,
          ),
        );
      }
      try {
        const data = await apiFetch(`/api/assistant/messages/${messageId}/activities`, {
          method: "POST",
          body: JSON.stringify({ activityIds, action, timezone: timeZone() }),
        });
        const message = data.message as AssistantMessage;
        replace(petId, message);
        // Home tags what was just added "New" when the owner goes back to it.
        if (action === "add") {
          markNewActivities(
            message.activities
              .filter((a) => activityIds.includes(a.id) && a.status === "added" && a.planId)
              .map((a) => a.planId!),
          );
        }
        if (data.failed > 0) {
          const t = getT();
          Alert.alert(t.common.somethingWentWrong, t.assistant.addFailed);
        }
      } catch {
        if (before) replace(petId, before);
        const t = getT();
        Alert.alert(
          t.common.somethingWentWrong,
          action === "add" ? t.assistant.addFailed : t.common.pleaseTryAgain,
        );
      }
    },
    [apiFetch, petId, replace, update],
  );

  /** The owner's answer to some of a reply's offered health record entries: one card, or "Add all". */
  const answerHealthEntries = useCallback(
    async (messageId: string, entryIds: string[], action: "add" | "dismiss") => {
      if (!petId) return;
      const before = (conversations.get(petId) ?? []).find((m) => m.id === messageId);
      // Dismissing shows at once; adding waits for the server, the button spinning.
      if (action === "dismiss") {
        update(petId, (list) =>
          list.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  healthEntries: (m.healthEntries ?? []).map((h) =>
                    entryIds.includes(h.id) ? { ...h, status: "dismissed" } : h,
                  ),
                }
              : m,
          ),
        );
      }
      try {
        const data = await apiFetch(`/api/assistant/messages/${messageId}/health-entries`, {
          method: "POST",
          body: JSON.stringify({ entryIds, action, timezone: timeZone() }),
        });
        replace(petId, data.message as AssistantMessage);
        if (data.failed > 0) {
          const t = getT();
          Alert.alert(t.common.somethingWentWrong, t.assistant.health.addFailed);
        }
      } catch {
        if (before) replace(petId, before);
        const t = getT();
        Alert.alert(
          t.common.somethingWentWrong,
          action === "add" ? t.assistant.health.addFailed : t.common.pleaseTryAgain,
        );
      }
    },
    [apiFetch, petId, replace, update],
  );

  /** Deletes the pet's conversation. */
  const clear = useCallback(async () => {
    if (!petId) return;
    const before = conversations.get(petId) ?? [];
    update(petId, () => []);
    try {
      await apiFetch(`/api/assistant/messages?petId=${petId}`, { method: "DELETE" });
      toast.success(getT().toast.chatCleared);
    } catch {
      update(petId, () => before);
      toast.error(getT().toast.chatClearFailed);
    }
  }, [apiFetch, petId, update]);

  /** A fresh reply has finished typing itself out. */
  const markShown = useCallback((id: string) => {
    setFresh((s) => {
      if (!s.has(id)) return s;
      const next = new Set(s);
      next.delete(id);
      return next;
    });
    setRevealed((s) => (s.has(id) ? s : new Set(s).add(id)));
  }, []);

  return { messages, loading, error, fresh, revealed, markShown, send, retry, answerActivities, answerHealthEntries, clear, reload: load };
}
