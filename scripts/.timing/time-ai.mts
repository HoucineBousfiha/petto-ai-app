// Local timing of the Add a pet AI calls (dev key, made-up pets). Not committed.
import { anthropic } from "../../src/server/ai/client";
import { parsePetDescription } from "../../src/server/ai/parse-pet";
import { generateRoutine } from "../../src/server/ai/generate-routine";
import { careGuideFor } from "../../src/server/care/species-care";
import { normalizePetInfo } from "../../src/server/care/normalize";
import type { Language } from "../../src/server/language";
import { writeFileSync } from "node:fs";

const EFFORT = process.env.ROUTINE_EFFORT; // override the routine's effort
const OUT = process.env.OUT!;
let last: { ms: number; usage: unknown } = { ms: 0, usage: null };
const create = anthropic.beta.messages.create.bind(anthropic.beta.messages);
(anthropic.beta.messages as any).create = async (params: any, opts: any) => {
  const isRoutine = String(params.system).includes("care planner");
  const p = isRoutine && EFFORT ? { ...params, output_config: { effort: EFFORT } } : params;
  const t = Date.now();
  const r = await create(p, opts);
  last = { ms: Date.now() - t, usage: (r as any).usage };
  return r;
};

const PETS: { id: string; lang: Language; text: string }[] = [
  { id: "dog-en", lang: "en", text: "Max is a 3 year old golden retriever, male, about 32 kg. Very energetic, loves fetch. Eats dry food twice a day." },
  { id: "cat-fr", lang: "fr", text: "Minou est une chatte européenne de 8 ans, stérilisée, plutôt calme. Elle mange des croquettes matin et soir et une pâtée le midi." },
  { id: "bird-en", lang: "en", text: "Kiwi is a 1 year old budgie, lives in a cage in the living room, eats seed mix and some vegetables." },
  { id: "med-en", lang: "en", text: "Bella is a 10 year old female beagle, 14 kg, with arthritis and itchy skin. She takes Apoquel 16 mg once a day at 8am with breakfast, and Metacam in the evening with dinner at 6pm. Two short walks a day." },
  { id: "hamster-ar", lang: "ar", text: "بندق هامستر سوري ذكر عمره ستة أشهر. يأكل خليط الحبوب وقطعة خضار صغيرة كل مساء، ونظف قفصه مرة في الأسبوع يوم الجمعة." },
];

async function run(pet: (typeof PETS)[number]) {
  const parsed = await parsePetDescription(pet.text, pet.lang);
  const parse = last;
  const today = new Date().toISOString().slice(0, 10);
  const rec = { name: parsed.name ?? "Pet", species: parsed.species ?? null, breed: parsed.breed ?? null, birthdate: parsed.birthdate ?? null,
    weightKg: parsed.weightKg != null ? String(parsed.weightKg) : null, activityLevel: parsed.activityLevel ?? null, diet: parsed.diet ?? null,
    allergies: parsed.allergies ?? null, notes: parsed.notes ?? null };
  const normalized = normalizePetInfo(rec as any, pet.text, null);
  const guide = careGuideFor({ species: rec.species, breed: rec.breed, sex: parsed.sex ?? null, birthdate: rec.birthdate, weightKg: parsed.weightKg ?? null, activityLevel: rec.activityLevel } as any, today);
  const t = Date.now();
  const plans = await generateRoutine(normalized, pet.text, guide, pet.lang);
  const routine = { ...last, total: Date.now() - t };
  return { id: pet.id, parse, routine, plans };
}

const results = await Promise.all(PETS.map(run));
writeFileSync(OUT, JSON.stringify(results, null, 2));
for (const r of results) console.log(r.id, "parse", r.parse.ms, "ms", JSON.stringify(r.parse.usage).slice(0, 120), "| routine", r.routine.ms, "ms", JSON.stringify(r.routine.usage).slice(0, 160), r.plans.length, "plans");
