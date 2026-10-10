// Minimal client for the Expo Push API (https://docs.expo.dev/push-notifications/sending-notifications/).
// Expo hands Android messages to FCM using the FCM V1 key stored in EAS credentials,
// and iOS messages to APNs using the APNs key stored there.

const SEND_URL = "https://exp.host/--/api/v2/push/send";
const RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts";
const MAX_MESSAGES_PER_REQUEST = 100;
const MAX_RECEIPT_IDS_PER_REQUEST = 1000;
const REQUEST_TIMEOUT_MS = 30_000;

export type ExpoPushMessage = {
  to: string;
  title?: string;
  body?: string;
  data?: Record<string, unknown>;
  sound?: "default" | null;
  priority?: "default" | "normal" | "high";
  channelId?: string;
  ttl?: number;
  /** Android: replaces an already-displayed notification with the same tag. */
  tag?: string;
  /** Coalesces in transit; on iOS also replaces a displayed notification (max 64 bytes). */
  collapseId?: string;
  /** iOS: notifications sharing a thread stack together in Notification Center. */
  threadId?: string;
  /** iOS: 0–1, how prominently the notification summary features it. */
  relevanceScore?: number;
  /** iOS: lets the app's notification service extension change it before it shows, e.g. to attach `richContent.image`. */
  mutableContent?: boolean;
  /** The notification category, whose buttons the app registered (setNotificationCategoryAsync). */
  categoryId?: string;
  /**
   * A picture (JPEG or PNG URL) shown with the notification. Android shows it by itself;
   * iOS through the app's notification service extension (targets/notification-service).
   */
  richContent?: { image: string };
};

type ExpoPushErrorDetails = { error?: string; [key: string]: unknown };

export type ExpoPushTicket =
  | { status: "ok"; id: string }
  | { status: "error"; message: string; details?: ExpoPushErrorDetails };

export type ExpoPushReceipt =
  | { status: "ok" }
  | { status: "error"; message: string; details?: ExpoPushErrorDetails };

export class ExpoPushRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retriable: boolean,
  ) {
    super(message);
    this.name = "ExpoPushRequestError";
  }
}

const EXPO_PUSH_TOKEN_PATTERN = /^(?:Exponent|Expo)PushToken\[[^\]]+\]$/;

export function isExpoPushToken(token: string): boolean {
  return EXPO_PUSH_TOKEN_PATTERN.test(token);
}

/** What to do about the error codes Expo reports in tickets and receipts. */
export function describePushError(code: string | null | undefined): string {
  switch (code) {
    case "DeviceNotRegistered":
      return "The device can no longer receive pushes (app uninstalled or token rotated); its token was removed.";
    case "InvalidCredentials":
      return "Expo has no valid push credentials for this app. Android: upload the Firebase FCM V1 service account key with `eas credentials`. iOS: set up an APNs key.";
    case "MismatchSenderId":
      return "google-services.json and the FCM V1 service account key in EAS come from different Firebase projects.";
    case "MessageTooBig":
      return "The notification payload exceeded 4 KB.";
    case "MessageRateExceeded":
      return "Too many messages to this device; back off and retry later.";
    default:
      return "See https://docs.expo.dev/push-notifications/sending-notifications/#errors";
  }
}

async function postToExpo<T>(url: string, body: unknown): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  // Only needed if "Enhanced push security" is turned on for the Expo account.
  if (process.env.EXPO_ACCESS_TOKEN) {
    headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    throw new ExpoPushRequestError(
      `Could not reach the Expo push service: ${(err as Error).message}`,
      0,
      true,
    );
  }

  const json = (await res.json().catch(() => null)) as
    | { errors?: { code: string; message: string }[] }
    | null;
  if (!res.ok) {
    const detail =
      json?.errors?.map((e) => `${e.code}: ${e.message}`).join("; ") || res.statusText;
    throw new ExpoPushRequestError(
      `Expo push request failed (${res.status}): ${detail}`,
      res.status,
      res.status === 429 || res.status >= 500,
    );
  }
  return json as T;
}

/** Sends messages in batches of 100. Tickets come back in message order. */
export async function sendExpoPushMessages(
  messages: ExpoPushMessage[],
): Promise<ExpoPushTicket[]> {
  const tickets: ExpoPushTicket[] = [];
  for (let i = 0; i < messages.length; i += MAX_MESSAGES_PER_REQUEST) {
    const chunk = messages.slice(i, i + MAX_MESSAGES_PER_REQUEST);
    const { data } = await postToExpo<{ data: ExpoPushTicket[] }>(SEND_URL, chunk);
    tickets.push(...data);
  }
  return tickets;
}

/** Receipts by ticket ID. IDs without a receipt yet are simply absent. */
export async function getExpoPushReceipts(
  ticketIds: string[],
): Promise<Record<string, ExpoPushReceipt>> {
  const receipts: Record<string, ExpoPushReceipt> = {};
  for (let i = 0; i < ticketIds.length; i += MAX_RECEIPT_IDS_PER_REQUEST) {
    const ids = ticketIds.slice(i, i + MAX_RECEIPT_IDS_PER_REQUEST);
    const { data } = await postToExpo<{ data: Record<string, ExpoPushReceipt> }>(
      RECEIPTS_URL,
      { ids },
    );
    Object.assign(receipts, data);
  }
  return receipts;
}
