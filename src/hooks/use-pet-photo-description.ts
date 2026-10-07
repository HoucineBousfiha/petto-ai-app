import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import { getT } from "@/i18n";
import { useApi } from "./use-api";
import { useTypewriter } from "./use-typewriter";
import type { useImagePicker } from "./use-image-picker";

const MAX_DESCRIPTION = 500;
// The photo is read in Inngest; the app checks the job until it's done.
const POLL_MS = 1000;
const POLL_TIMEOUT_MS = 45_000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type PhotoDescription = {
  verdict: "pet" | "not_a_pet" | "unclear";
  description?: string | null;
  followUp?: string | null;
};

/**
 * The Describe tab's photo: once it's uploaded, the AI looks at it and writes
 * what it sees into the description box, next to anything the owner typed,
 * plus one line saying what to add. A photo with no pet in it is turned away.
 * While it works, `reading` and then `writing` drive the box's AI animations.
 */
export function usePetPhotoDescription({
  description,
  onDescriptionChange,
  imagePicker,
}: {
  description: string;
  onDescriptionChange: (text: string) => void;
  imagePicker: ReturnType<typeof useImagePicker>;
}) {
  const { apiFetch } = useApi();
  // Both belong to one photo, so they vanish once it's removed or replaced
  // (from either tab, or when the sheet reopens).
  const [readingPhoto, setReadingPhoto] = useState<string | null>(null);
  // The line under the box: what to add next, or why the photo couldn't be read.
  const [hint, setHint] = useState<{ photo: string; text: string } | null>(null);
  const descriptionRef = useRef(description);
  const photoRef = useRef(imagePicker.uri);
  // The AI's last text, so a new photo replaces it instead of piling up.
  const lastFillRef = useRef<string | null>(null);
  const pickPhotoRef = useRef<() => void>(() => {});
  const { writing, typeInto } = useTypewriter(onDescriptionChange);

  useEffect(() => {
    descriptionRef.current = description;
  }, [description]);
  useEffect(() => {
    photoRef.current = imagePicker.uri;
  }, [imagePicker.uri]);

  /** Types the AI's text in, next to what the owner wrote or over its own last text. */
  const fill = useCallback(
    (text: string) => {
      const current = descriptionRef.current;
      const last = lastFillRef.current;
      let before: string;
      let after = "";
      if (last && current.includes(last)) {
        const at = current.indexOf(last);
        before = current.slice(0, at);
        after = current.slice(at + last.length);
      } else if (!current.trim()) {
        before = "";
      } else {
        before = `${current.trimEnd()} `;
      }
      const typed = text.slice(0, Math.max(0, MAX_DESCRIPTION - before.length - after.length));
      lastFillRef.current = typed === text ? text : null;

      typeInto(before, typed, after);
    },
    [typeInto],
  );

  const describe = useCallback(
    async (photoUrl: string) => {
      const photo = photoRef.current;
      if (!photo) return;
      // The answer is dropped if the owner has since removed or replaced the photo.
      const stillShown = () => photoRef.current === photo;
      setReadingPhoto(photo);
      try {
        const { jobId } = await apiFetch("/api/pets/describe-photo", {
          method: "POST",
          body: JSON.stringify({ photoUrl, description: descriptionRef.current }),
        });
        let result: PhotoDescription | null = null;
        const giveUpAt = Date.now() + POLL_TIMEOUT_MS;
        while (!result) {
          await wait(POLL_MS);
          if (!stillShown()) return;
          const job = await apiFetch(`/api/pets/describe-photo/${jobId}`);
          if (job.status === "completed" && job.result) result = job.result as PhotoDescription;
          else if (job.status === "failed") throw new Error(job.errorMessage || "Photo job failed");
          else if (Date.now() > giveUpAt) throw new Error("Photo job timed out");
        }
        if (!stillShown()) return;
        const t = getT();

        if (result.verdict === "pet" && result.description) {
          fill(result.description.trim());
          setHint({ photo, text: result.followUp?.trim() || t.addPet.photoFollowUp });
        } else if (result.verdict === "not_a_pet") {
          // Not a picture to put on the pet's profile either.
          imagePicker.reset();
          Alert.alert(t.addPet.notAPetTitle, t.addPet.notAPetBody, [
            { text: t.common.cancel, style: "cancel" },
            { text: t.addPet.chooseAnotherPhoto, onPress: () => pickPhotoRef.current() },
          ]);
        } else {
          // It may still be their pet, so the photo stays unless they swap it.
          setHint({ photo, text: t.addPet.photoDescribeYourself });
          Alert.alert(t.addPet.unclearPhotoTitle, t.addPet.unclearPhotoBody, [
            { text: t.addPet.keepPhoto, style: "cancel" },
            { text: t.addPet.chooseAnotherPhoto, onPress: () => pickPhotoRef.current() },
          ]);
        }
      } catch (err) {
        if (!stillShown()) return;
        console.warn("[add-pet] Describing the photo failed:", (err as Error).message);
        setHint({ photo, text: getT().addPet.photoReadFailed });
      } finally {
        setReadingPhoto((current) => (current === photo ? null : current));
      }
    },
    [apiFetch, fill, imagePicker],
  );

  const pickPhoto = useCallback(() => {
    imagePicker.showImageSourcePicker(async (source) => {
      const uploaded = await imagePicker.pickAndUpload(source, "/pets");
      if (uploaded) await describe(uploaded.url);
    });
  }, [imagePicker, describe]);

  useEffect(() => {
    pickPhotoRef.current = pickPhoto;
  }, [pickPhoto]);

  const shown = imagePicker.uri;
  const reading = !!shown && readingPhoto === shown;
  return {
    reading,
    writing,
    // The box is the AI's while it reads the photo and types its text in.
    busy: reading || writing,
    hint: shown && hint?.photo === shown ? hint.text : null,
    pickPhoto,
  };
}

export type PetPhotoDescription = ReturnType<typeof usePetPhotoDescription>;
