import { isClerkAPIResponseError } from "@clerk/expo";
import type { Messages } from "@/i18n";

/**
 * Mirrors Clerk Dashboard → User & authentication → Password → minimum length,
 * so a short password is caught before it's sent. Change both together.
 */
export const PASSWORD_MIN_LENGTH = 8;

/** The form fields Clerk's errors point at, by the `paramName` it reports. */
export type AuthField = "identifier" | "email" | "username" | "password" | "code";

const FIELD_BY_PARAM: Record<string, AuthField> = {
  identifier: "identifier",
  email_address: "email",
  username: "username",
  password: "password",
  current_password: "password",
  new_password: "password",
  code: "code",
};

type ClerkErrorEntry = { code?: string; longMessage?: string; meta?: { paramName?: string } };

export type AuthError = { code: string; field: AuthField | null; message: string };

/**
 * Clerk's error, in the app's language and pinned to the field it's about.
 * Clerk words its errors in English only, so each known code gets our own
 * translation; anything else falls back to a generic "try again".
 */
export function translateAuthError(error: unknown, t: Messages): AuthError {
  // Clerk's list of errors; read off the object too, in case it comes from a
  // copy of Clerk's error class the type check doesn't recognise.
  const list = isClerkAPIResponseError(error)
    ? error.errors
    : (error as { errors?: ClerkErrorEntry[] } | null)?.errors;
  const first = Array.isArray(list) ? list[0] : undefined;
  const code = first?.code ?? (error as { code?: string } | null)?.code ?? "";
  const field = FIELD_BY_PARAM[first?.meta?.paramName ?? ""] ?? null;
  const e = t.authErrors;

  const message = (() => {
    switch (code) {
      case "form_identifier_not_found":
        return e.accountNotFound;
      case "form_password_incorrect":
      case "form_password_validation_failed":
        return e.wrongPassword;
      case "form_identifier_exists":
      case "external_account_exists":
      case "identification_exists":
        return field === "username" ? e.usernameTaken : e.emailTaken;
      case "form_param_format_invalid":
        return field === "email" ? e.invalidEmail : e.invalidValue;
      case "form_username_invalid_character":
        return e.invalidUsernameCharacters;
      case "form_username_invalid_length":
        return e.invalidUsernameLength;
      case "form_password_pwned":
      case "form_password_pwned__sign_in":
        return e.pwnedPassword;
      case "form_password_length_too_short":
        return e.passwordTooShort(PASSWORD_MIN_LENGTH);
      case "form_password_not_strong_enough":
      case "form_password_size_in_bytes_exceeded":
        return e.weakPassword;
      case "form_code_incorrect":
        return e.wrongCode;
      case "verification_expired":
      case "verification_failed":
        return e.codeExpired;
      case "too_many_requests":
      case "user_locked":
        return e.tooManyAttempts;
      case "strategy_for_user_invalid":
        return e.useSocial;
      default:
        if (__DEV__) console.warn("Unhandled Clerk error", code, first?.longMessage ?? error);
        return t.common.pleaseTryAgain;
    }
  })();

  return { code, field, message };
}
