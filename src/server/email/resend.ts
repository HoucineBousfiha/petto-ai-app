// Sending email through Resend (https://resend.com/docs/api-reference/emails/send-email),
// with a plain HTTPS call: no SDK, so nothing native or browser-only reaches
// the server bundle. Server-only: the API key never leaves the server env.

const RESEND_URL = "https://api.resend.com/emails";

/** Who the email is from. Resend only sends from a domain verified in the Resend dashboard. */
const DEFAULT_FROM = "PETTO <onboarding@resend.dev>";
/** Where replies go: PETTO's official inbox. */
const DEFAULT_REPLY_TO = "petto.ai.contact@gmail.com";

/** The API key: RESEND_API_KEY, or the RESEND-KEY name it was first saved under. */
export function resendApiKey(): string | null {
  return process.env.RESEND_API_KEY || process.env["RESEND-KEY"] || null;
}

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Resend sends one email per key for 24 h: a retried job never emails twice. */
  idempotencyKey: string;
  tags?: Record<string, string>;
};

/** Why an email wasn't sent, and whether trying again can help. */
export class EmailError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryable: boolean,
    /**
     * Resend is still in test mode (no verified domain): it only delivers to the
     * Resend account's own address. A setup state, not a failure.
     */
    public testModeOnly = false,
  ) {
    super(message);
    this.name = "EmailError";
  }
}

/**
 * Development only: every email goes to this address instead of the owner's,
 * so the flow can be tried before a domain is verified (Resend then only
 * delivers to its account's own address). Never set in production.
 */
export function testRecipient(): string | null {
  return process.env.EMAIL_TEST_RECIPIENT?.trim() || null;
}

export async function sendEmail(email: OutgoingEmail): Promise<{ id: string; to: string }> {
  const key = resendApiKey();
  if (!key) throw new EmailError("No Resend API key in the server env", 0, false);
  const to = testRecipient() ?? email.to;

  const response = await fetch(RESEND_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "Idempotency-Key": email.idempotencyKey,
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || DEFAULT_FROM,
      to: [to],
      reply_to: process.env.EMAIL_REPLY_TO || DEFAULT_REPLY_TO,
      subject: email.subject,
      html: email.html,
      text: email.text,
      // Tag values may only hold letters, digits, _ and -.
      tags: Object.entries(email.tags ?? {}).map(([name, value]) => ({
        name,
        value: value.replace(/[^A-Za-z0-9_-]/g, "_"),
      })),
    }),
  });

  const body = (await response.json().catch(() => null)) as { id?: string; message?: string; name?: string } | null;
  if (!response.ok || !body?.id) {
    // Rate limits and Resend's own errors pass; a bad request or key won't get better by retrying.
    const retryable = response.status === 429 || response.status >= 500;
    const testModeOnly = response.status === 403 && /only send testing emails/i.test(body?.message ?? "");
    throw new EmailError(
      `Resend ${response.status}: ${body?.name ?? ""} ${body?.message ?? ""}`.trim(),
      response.status,
      retryable,
      testModeOnly,
    );
  }
  return { id: body.id, to };
}
