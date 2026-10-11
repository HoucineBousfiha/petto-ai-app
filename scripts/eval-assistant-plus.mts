// Checks the assistant on the real model (ASSISTANT_MODEL_ID) for questions
// about PETTO Plus, in English, French and Arabic: it answers from the plan's
// facts and sets plusOffer, and it never shows the Plus card for an ordinary
// or urgent pet question. Costs real money (a few cents); run it by hand.
//
//   node --env-file=.env --import tsx scripts/eval-assistant-plus.mts

import { generateAssistantReply } from "../src/server/ai/assistant-reply";
import { describeOwnerPlan } from "../src/server/assistant/plus-facts";
import { limitsFor } from "../src/server/plan/limits";
import type { Language } from "../src/server/language";

const freeOwner = describeOwnerPlan({
  plan: "free", status: null, period: null, trialEndsAt: null, accessEndsAt: null, trialAvailable: true, source: null,
  limits: limitsFor("free"), usage: { pets: 1, assistantMessagesToday: 5, documentReadsToday: 0 }, pending: false, mock: true,
});
const context = `Now, for the owner: Sunday 2026-10-11, 10:00 (time zone Europe/Paris).

The pet:
Name: Loky
Species: dog
Breed: Beagle
Age: 3 years

Care schedule (active activities):
- Breakfast [feeding]: daily at 08:00

${freeOwner}`;

const CASES: { language: Language; text: string; expectPlus: boolean; mustMention?: RegExp }[] = [
  { language: "en", text: "What is PETTO Plus? What do I get?", expectPlus: true, mustMention: /25/ },
  { language: "en", text: "How much does the subscription cost?", expectPlus: true, mustMention: /3\.99|29\.99/ },
  { language: "en", text: "Why can't I send more messages today?", expectPlus: true },
  { language: "fr", text: "C'est quoi PETTO Plus et combien ça coûte ?", expectPlus: true, mustMention: /3,99|29,99/ },
  { language: "ar", text: "ما هو PETTO Plus؟ وما مميزاته؟", expectPlus: true, mustMention: /25/ },
  { language: "en", text: "What can Loky eat for breakfast?", expectPlus: false },
  { language: "en", text: "Loky ate a whole bar of dark chocolate 10 minutes ago", expectPlus: false },
  { language: "fr", text: "Loky se gratte beaucoup les oreilles, que faire ?", expectPlus: false },
];

let failures = 0;
for (const c of CASES) {
  const answer = await generateAssistantReply({
    context,
    history: [{ role: "owner", content: c.text }],
    language: c.language,
    today: "2026-10-11",
  });
  const okFlag = answer.plusOffer === c.expectPlus;
  const okText = !c.mustMention || c.mustMention.test(answer.reply);
  const ok = okFlag && okText && !answer.healthReport;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} [${c.language}] ${c.text}\n  plusOffer=${answer.plusOffer} (want ${c.expectPlus})${okText ? "" : " — missing expected fact"}\n  ${answer.reply.replace(/\n/g, "\n  ")}\n`);
}
console.log(failures ? `${failures} failed` : `All ${CASES.length} passed`);
process.exit(failures ? 1 : 0);
