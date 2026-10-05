import type { Language } from "@/server/language";
import { ar } from "./ar";
import { en, type Messages } from "./en";
import { fr } from "./fr";

export type { Messages };

/** Every language's messages. Shared with the server: keep it free of React Native imports. */
export const MESSAGES: Record<Language, Messages> = { en, fr, ar };
