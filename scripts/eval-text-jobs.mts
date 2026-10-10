// Runs the four text jobs (MODEL_ID, Sonnet 5.5 since 2026-10-10) on the real
// model in English, French and Arabic: reading a description, tidying a spoken
// one, the starter routine, and rewriting the summary. Checks each answer and
// prints the time and cost of every call. Costs real money (a few cents in
// all); run it by hand, not in CI.
//
//   node --env-file=.env --import tsx scripts/eval-text-jobs.mts

import { anthropic, costOf, MODEL_ID } from "../src/server/ai/client";
import { parsePetDescriptionWithUsage } from "../src/server/ai/parse-pet";
import { polishVoiceDescription } from "../src/server/ai/polish-voice";
import { generateRoutineFromDescription } from "../src/server/ai/generate-routine";
import { rewritePetSummary } from "../src/server/ai/rewrite-summary";
import { summaryFactsOf } from "../src/server/health/summary";
import { MESSAGES } from "../src/i18n/messages";
import { describeAge } from "../src/utils/pet-age";
import type { Language } from "../src/server/language";

// Every call's usage, whichever job made it.
type Call = ReturnType<typeof costOf> & { stop: string | null };
let calls: Call[] = [];
const create = anthropic.beta.messages.create.bind(anthropic.beta.messages);
(anthropic.beta.messages as { create: unknown }).create = async (...args: Parameters<typeof create>) => {
  const response = (await create(...args)) as Awaited<ReturnType<typeof create>> & { usage: never; model: string; stop_reason: string | null };
  calls.push({ ...costOf(response.model ?? MODEL_ID, response.usage), stop: response.stop_reason });
  return response;
};

const SAMPLES: Record<Language, { description: string; transcript: string; oldSummary: string; wrongAge: RegExp }> = {
  en: {
    description: "Max is a 3 year old male beagle, about 12 kg, very energetic. He eats dry food twice a day and is allergic to chicken.",
    transcript: "um so this is max he's uh a beagle boy three years old really energetic eats kibble like twice a day oh and no chicken he's allergic",
    oldSummary: "Max is a playful 2-year-old Beagle who loves long walks.",
    wrongAge: /\b2[- ]year/i,
  },
  fr: {
    description: "Max est un beagle mâle de 3 ans, environ 12 kg, très énergique. Il mange des croquettes deux fois par jour et il est allergique au poulet.",
    transcript: "euh alors c'est Max c'est un beagle euh mâle il a trois ans il est super énergique il mange des croquettes deux fois par jour ah et pas de poulet il est allergique",
    oldSummary: "Max est un beagle joueur de 2 ans qui adore les longues promenades.",
    wrongAge: /\b2 ans\b/i,
  },
  ar: {
    description: "ماكس كلب بيغل ذكر عمره 3 سنوات، وزنه حوالي 12 كغ، نشيط جدًا. يأكل طعامًا جافًا مرتين في اليوم ولديه حساسية من الدجاج.",
    transcript: "اه هذا ماكس هو كلب بيغل ولد عمره تلات سنين نشيط بزاف ياكل الكروكيت مرتين في النهار واه ما ياكلش الدجاج عندو حساسية",
    oldSummary: "ماكس كلب بيغل مرح عمره عامان ويحب النزهات الطويلة.",
    wrongAge: /عامان|عامين|سنتان|سنتين/,
  },
};

const SCRIPT: Record<Language, RegExp> = { en: /[a-z]/i, fr: /[a-zàâçéèêëîïôûùüÿœ]/i, ar: /[؀-ۿ]/ };
const FRENCH_WORDS = /\b(est|un|une|de|il|elle|qui|et|avec)\b/i;

type Row = { job: string; language: Language; ms: number; costUsd: number; inputTokens: number; outputTokens: number; stop: string; ok: boolean; note: string };
const rows: Row[] = [];

async function run(job: string, language: Language, fn: () => Promise<{ ok: boolean; note: string }>) {
  calls = [];
  const started = Date.now();
  let result: { ok: boolean; note: string };
  try {
    result = await fn();
  } catch (err) {
    result = { ok: false, note: `threw: ${(err as Error).message.slice(0, 120)}` };
  }
  rows.push({
    job,
    language,
    ms: Date.now() - started,
    costUsd: calls.reduce((s, c) => s + c.costUsd, 0),
    inputTokens: calls.reduce((s, c) => s + c.inputTokens, 0),
    outputTokens: calls.reduce((s, c) => s + c.outputTokens, 0),
    stop: calls.map((c) => c.stop).join(","),
    ok: result.ok,
    note: result.note,
  });
  console.log(`${result.ok ? "✔" : "✖"} ${job} [${language}] ${result.note}`);
}

const inLanguage = (text: string, language: Language) =>
  SCRIPT[language].test(text) && (language !== "fr" || FRENCH_WORDS.test(text)) && (language === "ar" || !SCRIPT.ar.test(text));

for (const language of ["en", "fr", "ar"] as Language[]) {
  const sample = SAMPLES[language];

  await run("parse description", language, async () => {
    const { parsed, age } = await parsePetDescriptionWithUsage(sample.description, language);
    const problems: string[] = [];
    if (parsed.species !== "dog") problems.push(`species=${parsed.species}`);
    if (parsed.sex !== "male") problems.push(`sex=${parsed.sex}`);
    if (!age.estimate || age.estimate.minMonths > 36 || age.estimate.maxMonths < 36) problems.push(`age=${JSON.stringify(age.estimate)}`);
    if (!parsed.summary || !inLanguage(parsed.summary, language)) problems.push("summary language");
    return { ok: !problems.length, note: problems.join("; ") || `summary: ${parsed.summary}` };
  });

  await run("polish voice", language, async () => {
    const polished = await polishVoiceDescription(sample.transcript, language, "");
    const problems: string[] = [];
    if (!polished.usable || !polished.description) problems.push("not usable");
    else if (!inLanguage(polished.description, language)) problems.push("wrong language");
    return { ok: !problems.length, note: problems.join("; ") || (polished.description ?? "") };
  });

  await run("routine", language, async () => {
    const plans = await generateRoutineFromDescription("Max", "dog", sample.description, { breed: "Beagle", activityLevel: "high", diet: null, allergies: "chicken", notes: null }, language);
    const titles = plans.map((p) => (p as { title?: string }).title ?? "").join(" | ");
    // Titles are a word or two ("Dîner"): only their script is checked, and that they aren't English.
    const notEnglish = language === "en" || !/\b(breakfast|dinner|lunch|walk|meal)\b/i.test(titles);
    const ok = plans.length > 0 && SCRIPT[language].test(titles) && notEnglish;
    return { ok, note: `${plans.length} plans: ${titles}` };
  });

  await run("rewrite summary", language, async () => {
    // A document's birth date replaced the description's "2 years".
    const pet = { name: "Max", species: "Dog", breed: "Beagle", sex: "Male", birthdate: "2023-06-14", weightKg: "12", activityLevel: "high", allergies: null, diet: null };
    const age = describeAge(pet, MESSAGES[language], { today: new Date().toISOString().slice(0, 10) });
    const { summary } = await rewritePetSummary({
      facts: summaryFactsOf(pet),
      ageText: age ? [age.age, age.stage].filter(Boolean).join(" · ") : null,
      previous: sample.oldSummary,
      language,
    });
    const problems: string[] = [];
    if (!summary) problems.push("no summary");
    else {
      if (sample.wrongAge.test(summary)) problems.push("kept the old age");
      if (!inLanguage(summary, language)) problems.push("wrong language");
    }
    return { ok: !problems.length, note: problems.join("; ") || `${summary} (age given: ${age?.age})` };
  });
}

console.log("\njob                | lang | time   | in tok | out tok | cost     | stop");
for (const r of rows) {
  console.log(
    `${r.job.padEnd(18)} | ${r.language.padEnd(4)} | ${(r.ms / 1000).toFixed(1).padStart(5)}s | ${String(r.inputTokens).padStart(6)} | ${String(r.outputTokens).padStart(7)} | $${r.costUsd.toFixed(4)} | ${r.stop}`,
  );
}
const total = rows.reduce((s, r) => s + r.costUsd, 0);
console.log(`\n${rows.filter((r) => r.ok).length}/${rows.length} passed · total $${total.toFixed(4)}`);
if (rows.some((r) => !r.ok)) process.exitCode = 1;
