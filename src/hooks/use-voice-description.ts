import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import { getT } from "@/i18n";
import type { Language } from "@/server/language";
import { useApi } from "./use-api";
import { useTypewriter } from "./use-typewriter";

const MAX_DESCRIPTION = 500;
// The transcript is tidied in Inngest; the app checks the job until it's done.
const POLL_MS = 800;
const POLL_TIMEOUT_MS = 30_000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type PolishedVoice = { usable: boolean; description: string | null };

/**
 * Describing the pet by voice. The phone turns speech into text (in the voice
 * sheet), then the AI tidies it into what the owner would have typed, and it
 * types itself into the box after anything already there.
 */
export function useVoiceDescription({
  description,
  onDescriptionChange,
}: {
  description: string;
  onDescriptionChange: (text: string) => void;
}) {
  const { apiFetch } = useApi();
  const { writing, typeInto } = useTypewriter(onDescriptionChange);
  const [sheetOpen, setSheetOpen] = useState(false);
  const descriptionRef = useRef(description);
  useEffect(() => {
    descriptionRef.current = description;
  }, [description]);

  /** Adds `text` after what's in the box, as far as the 500 characters allow. */
  const append = useCallback(
    (text: string) => {
      const current = descriptionRef.current.trimEnd();
      const before = current ? `${current} ` : "";
      typeInto(before, text.slice(0, Math.max(0, MAX_DESCRIPTION - before.length)), "");
    },
    [typeInto],
  );

  /**
   * Called by the voice sheet once the owner is done talking. Resolves when the
   * sheet can close: the text is on its way into the box, or there was nothing to add.
   */
  const submitTranscript = useCallback(
    async (transcript: string, spokenLanguage: Language) => {
      try {
        const { jobId } = await apiFetch("/api/pets/voice-description", {
          method: "POST",
          body: JSON.stringify({ transcript, spokenLanguage, description: descriptionRef.current }),
        });
        let result: PolishedVoice | null = null;
        const giveUpAt = Date.now() + POLL_TIMEOUT_MS;
        while (!result) {
          await wait(POLL_MS);
          const job = await apiFetch(`/api/pets/voice-description/${jobId}`);
          if (job.status === "completed" && job.result) result = job.result as PolishedVoice;
          else if (job.status === "failed") throw new Error(job.errorMessage || "Voice job failed");
          else if (Date.now() > giveUpAt) throw new Error("Voice job timed out");
        }

        if (result.usable && result.description) {
          append(result.description);
        } else {
          const t = getT();
          Alert.alert(t.addPet.voice.notAboutPetTitle, t.addPet.voice.notAboutPetBody);
        }
      } catch (err) {
        // Better the owner's own words, untidied, than losing them.
        console.warn("[voice] Tidying the transcript failed:", (err as Error).message);
        append(transcript.trim());
      }
    },
    [apiFetch, append],
  );

  return {
    /** The voice text is typing itself into the box. */
    writing,
    open: useCallback(() => setSheetOpen(true), []),
    sheet: {
      visible: sheetOpen,
      onClose: () => setSheetOpen(false),
      onSubmit: submitTranscript,
    },
  };
}

export type VoiceDescription = ReturnType<typeof useVoiceDescription>;
