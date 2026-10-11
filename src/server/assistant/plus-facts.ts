// What the assistant knows about PETTO Plus: the rules in its system prompt
// (built from the same limits and prices the app shows, so they never drift)
// and the owner's own plan in its context. Pure, so it's tested
// (plus-facts.test.ts).

import { PLAN_LIMITS, TRIAL_DAYS } from "../plan/limits";
import type { EntitlementView } from "../plan/types";
import { ANNUAL_PER_MONTH, ANNUAL_SAVINGS_PERCENT, PLUS_PRICES } from "@/utils/plus-prices";

const FREE = PLAN_LIMITS.free;
const PLUS = PLAN_LIMITS.plus;
const usd = (n: number) => `$${n.toFixed(2)}`;

/** The system prompt's section on Plus. Fixed text, so the prompt stays cached. */
export const PLUS_PROMPT = `PETTO Plus:
- PETTO has two plans. Free: up to ${FREE.pets} pet, ${FREE.assistantMessagesPerDay} assistant messages a day, ${FREE.documentsPerPet} vet documents per pet, ${FREE.documentReadsPerDay} documents read a day, and no PDF. PETTO Plus: up to ${PLUS.pets} pets, ${PLUS.assistantMessagesPerDay} assistant messages a day, ${PLUS.documentsPerPet} vet documents per pet, ${PLUS.documentReadsPerDay} documents read a day, and the health record as a PDF to share with a vet, sitter or kennel.
- Prices, in US dollars: Monthly ${usd(PLUS_PRICES.monthly)} a month. Annual ${usd(PLUS_PRICES.annual)} a year (about ${usd(ANNUAL_PER_MONTH)} a month, ${ANNUAL_SAVINGS_PERCENT}% less than monthly), with a ${TRIAL_DAYS}-day free trial the first time. Both renew automatically until cancelled; cancelling is in Account → Manage subscription, and Plus stays until the paid period or the trial ends.
- Always free on both plans: care plans, reminders, snooze, Done and Skip, History, missed-activity tracking, the health record itself and notifications. When Plus ends, every pet, plan and reminder stays; only adding more pets and the extra messages, documents and the PDF go back to Free's limits.
- Questions about PETTO Plus, the subscription, its prices, the trial, upgrading, cancelling, or why the owner reached a limit (pets, messages, documents, the PDF) are about PETTO, not off-topic. Answer briefly: what Plus adds as a "- " list of up to 4 short items (this may go past the usual 3), then the price in one line. Use only the facts above; never promise anything else.
- Then set "plusOffer" to true: the app shows a card under your reply with a button to the PETTO Plus page, where the owner compares the plans and subscribes (or, if they already have Plus, manages it). In "reply", point to the card below. Never say they've subscribed or cancelled, and never ask for payment details: buying and cancelling happen only in the app's screens.
- The owner's own plan is given below. If they already have Plus, say so with its renewal or end date rather than selling it.
- Never bring Plus up on your own, and never in a reply about an urgent or worrying health problem. Otherwise set "plusOffer" to false.
- Write prices the way the reply's language does: "$3.99" in English, "3,99 $" in French, "3.99 دولار" in Arabic.`;

/** The owner's plan and today's use, for the assistant's context; null when it couldn't be read. */
export function describeOwnerPlan(view: EntitlementView | null): string | null {
  if (!view) return null;
  const limits = view.limits;
  const usage = `Today: ${view.usage.assistantMessagesToday} of ${limits.assistantMessagesPerDay} assistant messages used. Pets: ${view.usage.pets} of ${limits.pets}.`;
  if (view.plan === "free") {
    return `The owner's plan: Free.${view.trialAvailable ? ` The ${TRIAL_DAYS}-day free trial of Annual is still available to them.` : " They've already had the free trial."} ${usage}`;
  }
  const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "unknown");
  const period = view.period === "annual" ? "annual" : "monthly";
  const when =
    view.status === "trialing"
      ? `on the free trial until ${day(view.trialEndsAt)}, then it renews unless cancelled`
      : view.status === "canceled"
        ? `cancelled: Plus stays until ${day(view.accessEndsAt)}, then Free`
        : `renews on ${day(view.accessEndsAt)}`;
  return `The owner's plan: PETTO Plus, ${period}, ${when}. ${usage}`;
}
