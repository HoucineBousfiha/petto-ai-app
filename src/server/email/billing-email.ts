// The emails about an owner's PETTO Plus subscription: welcome, free trial,
// welcome back, renewal, cancellation and the end of Plus. Worded in the
// owner's app language (src/i18n/messages), right to left in Arabic, with a
// receipt for purchases. Pure, so every kind and language is tested
// (billing-email.test.ts).

import { MESSAGES } from "@/i18n/messages";
import type { Messages } from "@/i18n/messages/en";
import { utcToZonedParts } from "../care/timezone";
import type { Language } from "../language";
import { PLAN_LIMITS, type BillingPeriod } from "../plan/limits";
import type { BillingEventType } from "../billing/events";
import { PLUS_PRICES } from "@/utils/plus-prices";
import manifest from "@/utils/app-images.json";
import palette from "@/theme/palette";

export type BillingEmailKind = "welcome" | "trialStarted" | "resubscribed" | "renewed" | "canceled" | "ended";

/**
 * Which email a plan change gets: a first start is a welcome, a later one a
 * welcome back. A development reset gets none.
 */
export function billingEmailKind(type: BillingEventType, hadPlusBefore: boolean): BillingEmailKind | null {
  switch (type) {
    case "trial.started":
      return "trialStarted";
    case "subscription.started":
      return hadPlusBefore ? "resubscribed" : "welcome";
    case "renewed":
      return "renewed";
    case "canceled":
      return "canceled";
    case "expired":
      return "ended";
    // A renewal turned back on, a grace period, a state read from the store, a
    // development reset: nothing the owner needs an email about.
    case "uncanceled":
    case "extended":
    case "synced":
    case "reset":
      return null;
  }
}

export type BillingEmailInput = {
  kind: BillingEmailKind;
  language: Language;
  firstName: string | null;
  timeZone: string;
  period: BillingPeriod | null;
  /** ISO: when the event happened (the receipt's date). */
  occurredAt: string;
  /** ISO: the end of the trial or paid period. */
  periodEnd: string | null;
  /** The billing event's id, shown as the receipt number. */
  receiptId: string;
  /** No payment was taken (the mock purchase). */
  mock: boolean;
  /** What the store charged, in its currency, when the event says; else the list price in dollars. */
  price?: { amount: number; currency: string } | null;
};

/** Where each language writes amounts (Western digits in Arabic). */
const MONEY_LOCALE: Record<Language, string> = { en: "en-US", fr: "fr-FR", ar: "ar-u-nu-latn" };

/** "$29.99", "29,99 €", "29.99 US$": an amount as the owner's language writes that currency. */
export function formatMoney(amount: number, currency: string, language: Language): string {
  try {
    return new Intl.NumberFormat(MONEY_LOCALE[language], { style: "currency", currency }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export type RenderedEmail = { subject: string; html: string; text: string };

const C = palette.light;
const LOGO = `${manifest.endpoint}/tr:w-96,h-96${manifest.images["app-logo"].path}`;
const PLUS_LOGO = `${manifest.endpoint}/tr:w-96,h-96${manifest.images["logo-petto-plus"].path}`;

/** The emails of a move up to Plus, whose header shows PETTO → PETTO Plus. */
const UPGRADE_KINDS: BillingEmailKind[] = ["welcome", "trialStarted", "resubscribed"];

function escape(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** A day in the owner's time zone, written the way their language writes dates. */
function day(t: Messages, iso: string, timeZone: string): string {
  const [y, m, d] = utcToZonedParts(new Date(iso), timeZone).date.split("-").map(Number);
  return t.dates.dayMonth(new Date(y, m - 1, d), true);
}

/** A short receipt number from the event id: "PT-3F2A9C1B". */
export function receiptNumber(id: string): string {
  const hex = id.replace(/[^A-Za-z0-9]/g, "").slice(-8).toUpperCase();
  return `PT-${hex}`;
}

type Receipt = { rows: [string, string][]; note: string | null };

function receiptOf(t: Messages, input: BillingEmailInput): Receipt | null {
  if (!["welcome", "trialStarted", "resubscribed", "renewed"].includes(input.kind) || !input.period) return null;
  const r = t.emails.receipt;
  const annual = input.period === "annual";
  const listPrice = t.plus.price(PLUS_PRICES[input.period]);
  const price = input.price ? formatMoney(input.price.amount, input.price.currency, input.language) : listPrice;
  const end = input.periodEnd ? day(t, input.periodEnd, input.timeZone) : null;
  const rows: [string, string][] = [
    [r.number, receiptNumber(input.receiptId)],
    [r.date, day(t, input.occurredAt, input.timeZone)],
    [r.plan, t.emails.plan(annual)],
  ];
  if (end) rows.push([r.period, r.range(day(t, input.occurredAt, input.timeZone), end)]);
  rows.push([r.amount, input.kind === "trialStarted" && end ? r.trialAmount(listPrice, end) : price]);
  rows.push([r.payment, input.mock ? r.mockPayment : r.storePayment]);
  return { rows, note: input.mock ? r.mockNote : null };
}

function copyOf(t: Messages, input: BillingEmailInput): { subject: string; title: string; paragraphs: string[]; benefits: boolean } {
  const e = t.emails;
  const end = input.periodEnd ? day(t, input.periodEnd, input.timeZone) : "";
  const annual = input.period === "annual";
  switch (input.kind) {
    case "welcome":
      return { ...e.welcome, paragraphs: [e.welcome.body, e.manageHint], benefits: true };
    case "trialStarted":
      return {
        ...e.trialStarted,
        paragraphs: [e.trialStarted.body(end, t.plus.price(PLUS_PRICES.annual)), e.manageHint],
        benefits: true,
      };
    case "resubscribed":
      return { ...e.resubscribed, paragraphs: [e.resubscribed.body, e.manageHint], benefits: true };
    case "renewed":
      return { ...e.renewed, paragraphs: [e.renewed.body(annual), e.manageHint], benefits: false };
    case "canceled":
      return { ...e.canceled, paragraphs: [e.canceled.body(end), e.canceled.comeBack], benefits: false };
    case "ended":
      return { ...e.ended, paragraphs: [e.ended.body, e.ended.comeBack], benefits: false };
  }
}

export function renderBillingEmail(input: BillingEmailInput): RenderedEmail {
  const t = MESSAGES[input.language];
  const rtl = input.language === "ar";
  const dir = rtl ? "rtl" : "ltr";
  const start = rtl ? "right" : "left";
  const end = rtl ? "left" : "right";
  const copy = copyOf(t, input);
  const receipt = receiptOf(t, input);
  const b = t.emails.benefits;
  const plus = PLAN_LIMITS.plus;
  const benefits = copy.benefits
    ? [b.pets(plus.pets), b.assistant(plus.assistantMessagesPerDay), b.documents(plus.documentsPerPet, plus.documentReadsPerDay), b.pdf]
    : [];
  const greeting = t.emails.hello(input.firstName?.trim() || null);
  // What the inbox shows under the subject.
  const preheader = copy.paragraphs[0];
  const font = rtl
    ? "Tahoma, 'Segoe UI', Arial, sans-serif"
    : "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

  const logo = `<img src="${LOGO}" width="48" height="48" alt="PETTO" style="display:block;border:0;border-radius:12px">`;
  // A move up to Plus shows the PETTO logo, an arrow, then the Plus logo; the
  // arrow points the way the language reads.
  const logoHtml = UPGRADE_KINDS.includes(input.kind)
    ? `<table role="presentation" cellpadding="0" cellspacing="0" dir="${dir}"><tr>
            <td valign="middle">${logo}</td>
            <td valign="middle" style="padding:0 14px;font-size:22px;line-height:22px;color:${C.textSecondary}">${rtl ? "&#8592;" : "&#8594;"}</td>
            <td valign="middle"><img src="${PLUS_LOGO}" width="48" height="48" alt="PETTO Plus" style="display:block;border:0;border-radius:12px"></td>
          </tr></table>`
    : logo;

  const p = (text: string) =>
    `<p style="margin:0 0 14px;font-size:15px;line-height:23px;color:${C.textPrimary};text-align:${start}">${escape(text)}</p>`;

  const benefitsHtml = benefits.length
    ? `<tr><td style="padding:6px 28px 4px">
        <p style="margin:0 0 10px;font-size:13px;font-weight:700;${rtl ? "" : "letter-spacing:0.4px;text-transform:uppercase;"}color:${C.accentText};text-align:${start}">${escape(t.emails.whatPlusAdds)}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${benefits
          .map(
            (text) => `<tr><td width="26" valign="top" style="padding:0 0 8px;font-size:15px;line-height:22px;color:${C.success}">&#10003;</td>
            <td style="padding:0 0 8px;font-size:15px;line-height:22px;color:${C.textPrimary};text-align:${start}">${escape(text)}</td></tr>`,
          )
          .join("")}</table>
      </td></tr>`
    : "";

  const receiptHtml = receipt
    ? `<tr><td style="padding:14px 28px 6px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${C.cardLine};border-radius:14px;background:${C.background}">
          <tr><td colspan="2" style="padding:14px 16px 6px;font-size:15px;font-weight:700;color:${C.textPrimary};text-align:${start}">${escape(t.emails.receipt.title)}</td></tr>
          ${receipt.rows
            .map(
              ([label, value]) => `<tr>
              <td style="padding:7px 16px;font-size:13px;color:${C.textSecondary};text-align:${start};border-top:1px solid ${C.cardLine}">${escape(label)}</td>
              <td style="padding:7px 16px;font-size:13px;font-weight:600;color:${C.textPrimary};text-align:${end};border-top:1px solid ${C.cardLine}">${escape(value)}</td>
            </tr>`,
            )
            .join("")}
        </table>
        ${receipt.note ? `<p style="margin:10px 0 0;font-size:12px;line-height:18px;color:${C.textSecondary};text-align:${start}">${escape(receipt.note)}</p>` : ""}
      </td></tr>`
    : "";

  const html = `<!doctype html>
<html lang="${input.language}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escape(copy.subject)}</title></head>
<body style="margin:0;padding:0;background:${C.backgroundWarm};font-family:${font}" dir="${dir}">
  <!-- The inbox's preview line: the message itself, not the tagline under the logo. -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escape(preheader)}${"&#8204;&nbsp;".repeat(60)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.backgroundWarm}">
    <tr><td align="center" style="padding:28px 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${C.card};border:1px solid ${C.cardLine};border-radius:22px" dir="${dir}">
        <tr><td align="center" style="padding:28px 28px 8px">
          ${logoHtml}
          <p style="margin:8px 0 0;font-size:12px;color:${C.textSecondary}">${escape(t.emails.tagline)}</p>
        </td></tr>
        <tr><td style="padding:12px 28px 4px">
          <h1 style="margin:0 0 14px;font-size:24px;line-height:30px;color:${C.textPrimary};text-align:${start}">${escape(copy.title)}</h1>
          ${p(greeting)}
          ${copy.paragraphs.slice(0, 1).map(p).join("")}
        </td></tr>
        ${benefitsHtml}
        ${receiptHtml}
        <tr><td style="padding:14px 28px 6px">
          ${copy.paragraphs.slice(1).map(p).join("")}
          ${p(t.emails.signOff)}
        </td></tr>
      </table>
      <p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:18px;color:${C.textSecondary};text-align:center" dir="${dir}">${escape(t.emails.footer)}</p>
    </td></tr>
  </table>
</body>
</html>`;

  const text = [
    copy.title,
    "",
    greeting,
    "",
    copy.paragraphs[0],
    ...(benefits.length ? ["", t.emails.whatPlusAdds, ...benefits.map((x) => `- ${x}`)] : []),
    ...(receipt
      ? ["", t.emails.receipt.title, ...receipt.rows.map(([l, v]) => `${l}: ${v}`), ...(receipt.note ? ["", receipt.note] : [])]
      : []),
    ...copy.paragraphs.slice(1).flatMap((x) => ["", x]),
    "",
    t.emails.signOff,
    "",
    "—",
    t.emails.footer,
  ].join("\n");

  return { subject: copy.subject, html, text };
}
