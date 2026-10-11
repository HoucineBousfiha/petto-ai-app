// PETTO's care guide: what a good everyday routine looks like for each kind of
// pet PETTO knows (ALL_PET_TYPES in src/utils/pet-details.ts). One source for
// both the starter routine the AI writes (as its reference) and the one the
// rules give when the AI can't be reached.
//
// The routines follow common vet and keeper guidance, kept practical: what an
// owner actually does each day and week. No medicine and no vet visits: those
// come only from what the owner says or from their documents.

import { MESSAGES, type Messages } from "@/i18n/messages";
import { ageOn, lifeStage, parseBirth, type LifeStage } from "@/utils/pet-age";
import { DEFAULT_LANGUAGE, type Language } from "../language";
import type { CareType, RepeatRule } from "./types";

/** What the guide reads about a pet. */
export type PetCareFacts = {
  species: string | null;
  breed?: string | null;
  sex?: string | null;
  /** "YYYY-MM-DD", "YYYY-MM" or "YYYY"; an estimated age is saved as its middle month. */
  birthdate?: string | null;
  weightKg?: number | null;
  activityLevel?: string | null;
};

type TitleKey = Exclude<keyof Messages["suggestions"], "medication">;

type Template = {
  type: CareType;
  title: TitleKey;
  /** Wall-clock times in the owner's zone. */
  times: string[];
  repeat: RepeatRule;
  /** Days from today to the first one, for activities that come round every few weeks. */
  startInDays?: number;
  /** Part of the routine the rules set up on their own; the rest are offered. */
  core?: boolean;
  when?: (pet: Pet) => boolean;
};

type SpeciesCare = {
  /** Keeper's notes for the AI: what matters for this kind of pet. */
  guidance: string;
  routine: Template[];
};

/** The facts with the age worked out. */
type Pet = PetCareFacts & { key: string; ageMonths: number | null; stage: LifeStage | null };

const DAILY: RepeatRule = { type: "daily" };
/** Weekdays as JS counts them: 0 is Sunday. */
const on = (...weekdays: number[]): RepeatRule => ({ type: "weekdays", weekdays });
const every = (intervalDays: number): RepeatRule => ({ type: "interval", intervalDays });
const SAT = 6;
const SUN = 0;

const under = (months: number) => (p: Pet) => p.ageMonths !== null && p.ageMonths < months;
const notUnder = (months: number) => (p: Pet) => !under(months)(p);
const highEnergy = (p: Pet) => p.activityLevel?.trim().toLowerCase() === "high";
const notMale = (p: Pet) => !/^(male|m)$/i.test(p.sex?.trim() ?? "");
const notSenior = (p: Pet) => p.stage !== "senior";

const SPECIES_CARE: Record<string, SpeciesCare> = {
  dog: {
    guidance: `Adult dogs eat 2 measured meals a day; puppies under 6 months eat 3 (often 4 under 3 months). Most dogs need 2 walks a day and a third for high-energy breeds (herding, working, sporting, terriers) or young dogs; seniors do better with shorter, gentler walks. Puppies need short daily training and socialisation sessions. Brush weekly (daily for long or double coats, e.g. huskies, shepherds, doodles), brush teeth several times a week (daily is best), trim nails about monthly, check ears weekly (floppy-eared breeds get infections) and check for fleas and ticks after outdoor time. Bath about monthly, not more.`,
    routine: [
      { type: "exercise", title: "morningWalk", times: ["07:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "breakfast", times: ["07:30"], repeat: DAILY, core: true },
      { type: "feeding", title: "lunch", times: ["12:30"], repeat: DAILY, core: true, when: under(6) },
      { type: "exercise", title: "middayWalk", times: ["13:00"], repeat: DAILY, core: true, when: (p) => (highEnergy(p) || under(12)(p)) && notSenior(p) },
      { type: "exercise", title: "trainingSession", times: ["17:00"], repeat: DAILY, core: true, when: under(12) },
      { type: "feeding", title: "dinner", times: ["18:00"], repeat: DAILY, core: true },
      { type: "exercise", title: "eveningWalk", times: ["18:30"], repeat: DAILY, core: true },
      { type: "grooming", title: "brushing", times: ["10:00"], repeat: on(SUN), core: true },
      { type: "grooming", title: "teethBrushing", times: ["20:00"], repeat: on(1, 3, 5), core: true },
      { type: "grooming", title: "nailTrim", times: ["10:00"], repeat: every(30), startInDays: 7 },
      { type: "custom", title: "fleaTickCheck", times: ["19:00"], repeat: on(3) },
      { type: "grooming", title: "bath", times: ["10:30"], repeat: every(30), startInDays: 14, when: notUnder(3) },
    ],
  },

  cat: {
    guidance: `Adult cats do best on 2 or more small meals a day; kittens under 6 months need 3–4. Cats drink little, so fresh water daily (a fountain or wet food helps the kidneys). Scoop the litter box every day and fully change it weekly. Indoor cats need 10–15 minutes of active play at least once a day, ideally at dusk when they're most active. Brush weekly (daily for long-haired breeds like Persians and Maine Coons), trim claws every 2–3 weeks, brush teeth a few times a week.`,
    routine: [
      { type: "feeding", title: "breakfast", times: ["07:30"], repeat: DAILY, core: true },
      { type: "custom", title: "freshWater", times: ["07:30"], repeat: DAILY, core: true },
      { type: "grooming", title: "litterBoxClean", times: ["09:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "lunch", times: ["13:00"], repeat: DAILY, core: true, when: under(6) },
      { type: "feeding", title: "dinner", times: ["18:30"], repeat: DAILY, core: true },
      { type: "exercise", title: "playSession", times: ["19:30"], repeat: DAILY, core: true },
      { type: "grooming", title: "brushing", times: ["10:00"], repeat: on(SUN), core: true },
      { type: "grooming", title: "litterDeepClean", times: ["10:30"], repeat: on(SAT) },
      { type: "grooming", title: "nailTrim", times: ["10:00"], repeat: every(21), startInDays: 7 },
      { type: "grooming", title: "teethBrushing", times: ["20:30"], repeat: on(2, 5) },
    ],
  },

  bird: {
    guidance: `Small birds (budgies, canaries, finches, cockatiels, lovebirds): pellets or seed mix every morning with empty husks blown off, fresh vegetables and a little fruit daily, fresh water every day (it fouls fast). Flighted birds need time out of the cage or a large flight cage, and social interaction daily. 10–12 hours of dark, quiet sleep: cover the cage at night. Change cage paper and wipe perches weekly, offer a shallow bath a couple of times a week.`,
    routine: [
      { type: "feeding", title: "morningFeed", times: ["07:30"], repeat: DAILY, core: true },
      { type: "custom", title: "freshWater", times: ["07:30"], repeat: DAILY, core: true },
      { type: "feeding", title: "freshVegetables", times: ["12:00"], repeat: DAILY, core: true },
      { type: "exercise", title: "outOfCageTime", times: ["17:00"], repeat: DAILY, core: true },
      { type: "custom", title: "bedtimeCageCover", times: ["20:30"], repeat: DAILY },
      { type: "grooming", title: "cageCleaning", times: ["10:00"], repeat: on(SAT), core: true },
      { type: "grooming", title: "birdBath", times: ["11:00"], repeat: on(2, 5) },
    ],
  },

  parrot: {
    guidance: `Parrots (African greys, amazons, conures, macaws, cockatoos) need a pellet base with fresh vegetables and some fruit daily (seeds only as treats; never avocado, chocolate, caffeine or salty food), fresh water every day, at least 2–3 hours out of the cage, and daily mental work: foraging toys, training. They are very social and get destructive or pluck feathers when bored or lonely. 10–12 hours of sleep: cover the cage at night. Mist or offer a bath a couple of times a week; clean the cage weekly and food bowls daily.`,
    routine: [
      { type: "feeding", title: "morningFeed", times: ["07:30"], repeat: DAILY, core: true },
      { type: "custom", title: "freshWater", times: ["07:30"], repeat: DAILY, core: true },
      { type: "exercise", title: "foragingTraining", times: ["10:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "freshVegetables", times: ["13:00"], repeat: DAILY, core: true },
      { type: "exercise", title: "outOfCageTime", times: ["17:00"], repeat: DAILY, core: true },
      { type: "custom", title: "bedtimeCageCover", times: ["20:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "cageCleaning", times: ["10:30"], repeat: on(SAT), core: true },
      { type: "grooming", title: "birdBath", times: ["11:00"], repeat: on(2, 5) },
    ],
  },

  fish: {
    guidance: `Most aquarium fish eat once or twice a day, only what they finish in 2–3 minutes; overfeeding is the most common killer. Check the fish, the temperature and the filter daily. Change 20–25% of the water weekly with dechlorinated water at the same temperature, test the water (ammonia, nitrite, nitrate, pH) weekly, rinse filter media in old tank water about monthly, never under the tap. Goldfish need a filtered tank, not a bowl.`,
    routine: [
      { type: "feeding", title: "morningFeeding", times: ["08:30"], repeat: DAILY, core: true },
      { type: "custom", title: "tankCheck", times: ["08:30"], repeat: DAILY, core: true },
      { type: "feeding", title: "eveningFeeding", times: ["18:30"], repeat: DAILY },
      { type: "grooming", title: "partialWaterChange", times: ["10:00"], repeat: on(SAT), core: true },
      { type: "custom", title: "waterTest", times: ["10:00"], repeat: on(3) },
      { type: "grooming", title: "filterClean", times: ["10:30"], repeat: every(30), startInDays: 14 },
    ],
  },

  rabbit: {
    guidance: `Hay is 80% of a rabbit's diet and must be available all the time; add a handful of leafy greens daily and a small measure of pellets (fruit and carrots only as treats). Fresh water daily. Rabbits need at least 3–4 hours out of the enclosure every day, ideally morning and evening, and do best in pairs. Spot clean the litter tray daily, deep clean weekly. Brush weekly (daily while moulting, and for long-haired breeds like Angoras and lionheads), trim nails every 6–8 weeks. Check teeth, weight and droppings weekly: no droppings for 12 hours is an emergency.`,
    routine: [
      { type: "feeding", title: "morningHay", times: ["07:30"], repeat: DAILY, core: true },
      { type: "custom", title: "freshWater", times: ["07:30"], repeat: DAILY, core: true },
      { type: "grooming", title: "cageSpotClean", times: ["09:00"], repeat: DAILY, core: true },
      { type: "exercise", title: "freeRoam", times: ["17:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "eveningVegetables", times: ["18:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "brushing", times: ["10:00"], repeat: on(SUN), core: true },
      { type: "grooming", title: "cageDeepClean", times: ["10:30"], repeat: on(SAT), core: true },
      { type: "custom", title: "healthCheck", times: ["18:30"], repeat: on(3) },
      { type: "grooming", title: "nailTrim", times: ["10:00"], repeat: every(42), startInDays: 14 },
    ],
  },

  hamster: {
    guidance: `Hamsters are nocturnal: feed, clean and play in the evening, never wake them in the day. A measured spoon of hamster mix or lab blocks each evening, a small piece of fresh vegetable a few times a week, fresh water daily. Spot clean the toilet corner every few days but deep clean only every 2–3 weeks, leaving some old bedding: full cleans stress them. They need a big enclosure, deep bedding to burrow and a solid wheel, and supervised time in a playpen. Check teeth and weight weekly. Syrian hamsters must live alone.`,
    routine: [
      { type: "feeding", title: "eveningFeeding", times: ["19:00"], repeat: DAILY, core: true },
      { type: "custom", title: "freshWater", times: ["19:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "freshVegetables", times: ["19:30"], repeat: on(1, 3, 5) },
      { type: "exercise", title: "playTime", times: ["20:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "cageSpotClean", times: ["19:15"], repeat: on(2, 5), core: true },
      { type: "grooming", title: "cageDeepClean", times: ["19:30"], repeat: every(14), startInDays: 14, core: true },
      { type: "custom", title: "healthCheck", times: ["20:15"], repeat: on(SUN) },
    ],
  },

  "guinea pig": {
    guidance: `Guinea pigs can't make vitamin C: they need fresh vegetables every day (bell pepper, leafy greens), about a cup a day, plus unlimited hay and a measure of vitamin-C pellets. Fresh water daily. They are herd animals and should live in pairs or more. They need floor time out of the cage daily, a daily spot clean and a weekly deep clean. Weigh them weekly (weight loss is often the first sign of illness), brush weekly (daily for long-haired breeds like Peruvians), trim nails monthly.`,
    routine: [
      { type: "feeding", title: "morningVeggies", times: ["08:00"], repeat: DAILY, core: true },
      { type: "custom", title: "freshWater", times: ["08:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "cageSpotClean", times: ["09:00"], repeat: DAILY, core: true },
      { type: "exercise", title: "floorTime", times: ["17:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "eveningHayVeggies", times: ["18:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "cageDeepClean", times: ["10:00"], repeat: on(SAT), core: true },
      { type: "custom", title: "weighIn", times: ["10:30"], repeat: on(SUN) },
      { type: "grooming", title: "brushing", times: ["11:00"], repeat: on(SUN) },
      { type: "grooming", title: "nailTrim", times: ["10:00"], repeat: every(30), startInDays: 14 },
    ],
  },

  turtle: {
    guidance: `Most pet turtles (sliders, cooters, musk turtles) are aquatic: juveniles under a year eat daily, adults every 2–3 days, mostly leafy greens and aquatic plants with turtle pellets and occasional protein. They need a dry basking spot with a heat lamp and a UVB lamp on about 12 hours a day (UVB bulbs lose strength and need replacing every 6–12 months), and powerful filtration. Check water and basking temperatures daily, change 25% of the water weekly, rinse the filter monthly, check the shell weekly for soft spots or rot. Wash hands after handling (salmonella). Tortoises (land turtles) instead eat greens daily and need a dry enclosure and a shallow soak weekly.`,
    routine: [
      { type: "custom", title: "tankCheck", times: ["09:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "feeding", times: ["10:00"], repeat: DAILY, core: true, when: under(12) },
      { type: "feeding", title: "feeding", times: ["10:00"], repeat: on(1, 3, 5), core: true, when: notUnder(12) },
      { type: "grooming", title: "partialWaterChange", times: ["10:30"], repeat: on(SAT), core: true },
      { type: "custom", title: "healthCheck", times: ["11:00"], repeat: on(SUN) },
      { type: "grooming", title: "filterClean", times: ["10:30"], repeat: every(30), startInDays: 14 },
    ],
  },

  snake: {
    guidance: `Common pet snakes (corn snakes, ball pythons, king snakes) eat whole prey (frozen-thawed, never live): juveniles about every 5–7 days, adults every 10–14 days; ball pythons may fast for weeks in winter. Feed in the evening and don't handle for 48 hours after a meal. Fresh water in a bowl big enough to soak in, changed every few days. Check the warm and cool side temperatures and the humidity daily, spot clean as soon as it's soiled, deep clean the enclosure monthly. A shed should come off in one piece; stuck shed points to low humidity.`,
    routine: [
      { type: "custom", title: "enclosureCheck", times: ["09:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "feeding", times: ["19:00"], repeat: every(7), core: true, when: under(12) },
      { type: "feeding", title: "feeding", times: ["19:00"], repeat: every(14), core: true, when: notUnder(12) },
      { type: "custom", title: "freshWater", times: ["09:00"], repeat: on(1, 4), core: true },
      { type: "grooming", title: "spotClean", times: ["09:30"], repeat: on(SAT), core: true },
      { type: "grooming", title: "enclosureDeepClean", times: ["10:00"], repeat: every(30), startInDays: 21 },
    ],
  },

  lizard: {
    guidance: `Bearded dragons and most pet lizards: juveniles eat insects daily (2–3 times), adults mostly fresh greens daily with insects 2–3 times a week. Dust insects with calcium (and a multivitamin about weekly). Leopard geckos eat only insects: juveniles daily, adults every 2–3 days. Lizards need a basking spot and, for day-active species, a UVB tube about 12 hours a day, replaced every 6–12 months. Check temperatures daily, fresh water daily, spot clean daily, deep clean monthly. A weekly warm bath helps hydration and shedding.`,
    routine: [
      { type: "custom", title: "enclosureCheck", times: ["08:30"], repeat: DAILY, core: true },
      { type: "feeding", title: "freshGreens", times: ["09:00"], repeat: DAILY, core: true },
      { type: "custom", title: "freshWater", times: ["09:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "insectFeeding", times: ["12:00"], repeat: DAILY, core: true, when: under(12) },
      { type: "feeding", title: "insectFeeding", times: ["12:00"], repeat: on(1, 3, 5), core: true, when: notUnder(12) },
      { type: "grooming", title: "spotClean", times: ["17:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "warmBath", times: ["16:00"], repeat: on(SUN) },
      { type: "grooming", title: "enclosureDeepClean", times: ["10:00"], repeat: every(30), startInDays: 21 },
    ],
  },

  frog: {
    guidance: `Pet frogs (tree frogs, pacman frogs, dart frogs) eat gut-loaded live insects dusted with calcium: juveniles daily, adults every 2–3 days, in the evening when they're active. Most need high humidity: mist the enclosure daily and keep a dish of dechlorinated water, changed daily (frogs absorb through their skin, so tap water must be treated). Check temperature and humidity daily, spot clean weekly, deep clean monthly. Handle as little as possible, with wet, clean hands.`,
    routine: [
      { type: "custom", title: "mistingFreshWater", times: ["08:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "insectFeeding", times: ["19:00"], repeat: DAILY, core: true, when: under(12) },
      { type: "feeding", title: "insectFeeding", times: ["19:00"], repeat: on(1, 3, 5), core: true, when: notUnder(12) },
      { type: "grooming", title: "spotClean", times: ["10:00"], repeat: on(SAT), core: true },
      { type: "grooming", title: "enclosureDeepClean", times: ["10:30"], repeat: every(30), startInDays: 21 },
    ],
  },

  ferret: {
    guidance: `Ferrets are obligate carnivores with a fast metabolism: high-protein ferret kibble or raw available most of the day (they eat 8–10 small meals), topped up morning and evening, fresh water always. They sleep 14–18 hours but need at least 4 hours of play out of the cage daily, in a ferret-proofed room. Scoop litter daily, wash bedding weekly. Trim nails every 2 weeks, clean ears every 2 weeks, bathe rarely (it makes them smellier).`,
    routine: [
      { type: "feeding", title: "morningFeed", times: ["08:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "litterBoxClean", times: ["08:30"], repeat: DAILY, core: true },
      { type: "exercise", title: "playTime", times: ["18:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "eveningFeed", times: ["19:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "beddingClean", times: ["10:00"], repeat: on(SAT), core: true },
      { type: "grooming", title: "nailTrim", times: ["10:30"], repeat: every(14), startInDays: 7 },
      { type: "custom", title: "earCheck", times: ["10:45"], repeat: every(14), startInDays: 7 },
    ],
  },

  chinchilla: {
    guidance: `Chinchillas are crepuscular: feed and play at dusk. Unlimited hay and a measure of chinchilla pellets daily, very few treats (no fruit, nuts or seeds), fresh water daily. They overheat above about 24°C. A dust bath 2–3 times a week for 10–15 minutes keeps their dense fur clean; never wet them. They need daily supervised play in a safe, cool room. Spot clean daily, deep clean weekly, weigh weekly and watch the teeth (they grow all their life).`,
    routine: [
      { type: "grooming", title: "cageSpotClean", times: ["09:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "pelletsHay", times: ["18:00"], repeat: DAILY, core: true },
      { type: "custom", title: "freshWater", times: ["18:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "dustBath", times: ["19:00"], repeat: on(1, 3, 5), core: true },
      { type: "exercise", title: "playTime", times: ["19:30"], repeat: DAILY, core: true },
      { type: "grooming", title: "cageDeepClean", times: ["10:00"], repeat: on(SAT), core: true },
      { type: "custom", title: "weighIn", times: ["18:30"], repeat: on(SUN) },
    ],
  },

  hedgehog: {
    guidance: `African pygmy hedgehogs are nocturnal insectivores: a measured portion of high-protein, low-fat hedgehog or cat food each evening plus a few live insects, fresh water daily. They gain weight easily: weigh weekly. Keep them at 23–27°C (below about 20°C they can attempt a dangerous hibernation). They run kilometres a night: the wheel needs cleaning daily. Handle them daily so they stay tame, deep clean the cage weekly, trim nails monthly.`,
    routine: [
      { type: "grooming", title: "wheelSpotClean", times: ["09:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "eveningFeeding", times: ["19:30"], repeat: DAILY, core: true },
      { type: "custom", title: "freshWater", times: ["19:30"], repeat: DAILY, core: true },
      { type: "exercise", title: "playTime", times: ["21:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "cageDeepClean", times: ["10:00"], repeat: on(SAT), core: true },
      { type: "custom", title: "weighIn", times: ["20:00"], repeat: on(SUN) },
      { type: "grooming", title: "nailTrim", times: ["20:30"], repeat: every(30), startInDays: 14 },
    ],
  },

  horse: {
    guidance: `Horses are grazers: forage (hay or pasture) most of the day, about 1.5–2% of body weight, with any concentrate split into at least 2 feeds; fresh water always (check troughs twice a day). Pick out hooves daily, groom daily (and before riding), daily turnout or exercise, muck out the stall daily. The farrier comes every 6–8 weeks. Check the body, legs and hooves daily for heat, swelling or injury.`,
    routine: [
      { type: "feeding", title: "morningFeed", times: ["07:00"], repeat: DAILY, core: true },
      { type: "custom", title: "waterCheck", times: ["07:00", "18:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "hoofPicking", times: ["07:30"], repeat: DAILY, core: true },
      { type: "exercise", title: "turnout", times: ["08:30"], repeat: DAILY, core: true },
      { type: "grooming", title: "muckOut", times: ["09:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "groomingSession", times: ["16:30"], repeat: DAILY, core: true },
      { type: "feeding", title: "eveningFeed", times: ["18:00"], repeat: DAILY, core: true },
      { type: "appointment", title: "farrierVisit", times: ["10:00"], repeat: every(42), startInDays: 28 },
    ],
  },

  pig: {
    guidance: `Pet pigs (mini and pot-bellied) eat 2 measured meals a day of mini-pig pellets plus vegetables (about 2% of body weight in total; they get fat easily), fresh water always. They need daily outdoor time to root and graze, and lots of attention: they're smart and get bored. Their skin gets dry: brush and moisturise weekly. Clean the litter area daily and the bedding weekly. Hooves and tusks need trimming every few months.`,
    routine: [
      { type: "feeding", title: "breakfast", times: ["08:00"], repeat: DAILY, core: true },
      { type: "custom", title: "freshWater", times: ["08:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "litterBoxClean", times: ["08:30"], repeat: DAILY, core: true },
      { type: "exercise", title: "outdoorRooting", times: ["10:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "dinner", times: ["17:30"], repeat: DAILY, core: true },
      { type: "grooming", title: "skinCare", times: ["11:00"], repeat: on(SUN), core: true },
      { type: "grooming", title: "beddingClean", times: ["10:30"], repeat: on(SAT) },
      { type: "grooming", title: "hoofTrim", times: ["10:00"], repeat: every(90), startInDays: 30 },
    ],
  },

  goat: {
    guidance: `Goats are browsers and herd animals (never keep one alone): good hay always available, browse or pasture daily, grain only in small amounts, loose goat minerals always (never sheep minerals for goats: they need copper), fresh water twice a day. Clean the shelter weekly, trim hooves every 6–8 weeks, and check them weekly: eyelid colour (FAMACHA, for worms), coat and droppings.`,
    routine: [
      { type: "feeding", title: "hayFeeding", times: ["07:00"], repeat: DAILY, core: true },
      { type: "custom", title: "freshWater", times: ["07:00", "17:30"], repeat: DAILY, core: true },
      { type: "exercise", title: "browseTime", times: ["09:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "eveningFeed", times: ["17:30"], repeat: DAILY, core: true },
      { type: "grooming", title: "stallCleaning", times: ["10:00"], repeat: on(SAT), core: true },
      { type: "custom", title: "mineralCheck", times: ["07:30"], repeat: on(1) },
      { type: "custom", title: "healthCheck", times: ["10:30"], repeat: on(SUN) },
      { type: "grooming", title: "hoofTrim", times: ["10:00"], repeat: every(42), startInDays: 21 },
    ],
  },

  chicken: {
    guidance: `Chickens: layer feed always available (chick starter under about 18 weeks), fresh water daily, grit and oyster shell on the side, scratch grains and kitchen treats only in the afternoon and sparingly. Let them out in the morning and lock the coop at dusk every night against predators. Collect eggs daily. Refresh bedding and clean the coop weekly, and check for mites and lice weekly (under the wings, around the vent). Chickens need company: keep at least three.`,
    routine: [
      { type: "custom", title: "openCoop", times: ["07:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "morningFeed", times: ["07:00"], repeat: DAILY, core: true },
      { type: "custom", title: "freshWater", times: ["07:00"], repeat: DAILY, core: true },
      { type: "feeding", title: "scratchTreats", times: ["15:00"], repeat: DAILY },
      { type: "custom", title: "collectEggs", times: ["17:00"], repeat: DAILY, core: true, when: (p) => notMale(p) && notUnder(5)(p) },
      { type: "custom", title: "closeCoop", times: ["20:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "coopClean", times: ["10:00"], repeat: on(SAT), core: true },
      { type: "custom", title: "healthCheck", times: ["10:30"], repeat: on(SUN) },
    ],
  },

  duck: {
    guidance: `Ducks eat waterfowl feed (never medicated chick feed; ducklings need extra niacin) and always need drinking water deep enough to dunk their whole head, to clear their eyes and nostrils: they make it dirty fast, so refresh it daily. A swimming pool is good for them; change it every couple of days. Ducks lay early in the morning. Lock them up at night against predators, clean the shelter weekly. They are social: keep at least two.`,
    routine: [
      { type: "feeding", title: "morningFeed", times: ["07:30"], repeat: DAILY, core: true },
      { type: "custom", title: "freshWater", times: ["07:30"], repeat: DAILY, core: true },
      { type: "custom", title: "collectEggs", times: ["08:00"], repeat: DAILY, when: (p) => notMale(p) && notUnder(5)(p) },
      { type: "grooming", title: "poolRefresh", times: ["10:00"], repeat: every(2), core: true },
      { type: "feeding", title: "eveningFeed", times: ["17:30"], repeat: DAILY, core: true },
      { type: "custom", title: "closeCoop", times: ["20:00"], repeat: DAILY, core: true },
      { type: "grooming", title: "shelterClean", times: ["10:30"], repeat: on(SAT), core: true },
    ],
  },
};

/** Names owners use for a kind the guide knows under another. */
const ALIASES: Record<string, string> = {
  puppy: "dog",
  kitten: "cat",
  budgie: "bird",
  budgerigar: "bird",
  parakeet: "bird",
  canary: "bird",
  finch: "bird",
  cockatiel: "bird",
  lovebird: "bird",
  goldfish: "fish",
  betta: "fish",
  bunny: "rabbit",
  "bearded dragon": "lizard",
  gecko: "lizard",
  "leopard gecko": "lizard",
  iguana: "lizard",
  tortoise: "turtle",
  hen: "chicken",
  rooster: "chicken",
};

/** For a kind the guide doesn't know: the basics every pet needs. */
const GENERAL_CARE: SpeciesCare = {
  guidance: `Every pet needs a regular feeding time, fresh water every day, a clean home (a quick daily tidy and a weekly deep clean), daily attention or enrichment, and a weekly look over its body, weight and droppings. Use what you know about this kind of animal (diet, activity hours, cleaning needs) to make the routine fit it.`,
  routine: [
    { type: "feeding", title: "feeding", times: ["08:00"], repeat: DAILY, core: true },
    { type: "custom", title: "freshWater", times: ["08:00"], repeat: DAILY, core: true },
    { type: "exercise", title: "playAttention", times: ["18:00"], repeat: DAILY },
    { type: "grooming", title: "habitatClean", times: ["10:00"], repeat: on(SAT), core: true },
    { type: "custom", title: "healthCheck", times: ["10:30"], repeat: on(SUN) },
  ],
};

/** The guide's name for the pet's kind, or null when it has no page for it. */
export function careSpeciesKey(species: string | null | undefined): string | null {
  const key = (species ?? "").trim().toLowerCase();
  if (SPECIES_CARE[key]) return key;
  return ALIASES[key] ?? null;
}

/** Every kind the guide has a page for, for the test that keeps it in step with ALL_PET_TYPES. */
export const CARE_GUIDE_SPECIES = Object.keys(SPECIES_CARE);

function ageInMonths(birthdate: string | null | undefined, today: string): number | null {
  const birth = parseBirth(birthdate);
  return birth ? (ageOn(birth, today)?.months ?? null) : null;
}

function withAge(facts: PetCareFacts, today: string): Pet {
  const key = careSpeciesKey(facts.species) ?? "";
  const ageMonths = ageInMonths(facts.birthdate, today);
  const stage =
    ageMonths === null
      ? null
      : lifeStage(key, ageMonths, { breed: facts.breed, weightKg: facts.weightKg });
  return { ...facts, key, ageMonths, stage };
}

function careFor(pet: Pet): SpeciesCare {
  return SPECIES_CARE[pet.key] ?? GENERAL_CARE;
}

function templatesFor(pet: Pet): Template[] {
  return careFor(pet).routine.filter((t) => !t.when || t.when(pet));
}

/** One activity of the starter routine, titled in the owner's language. */
export type StarterActivity = {
  type: CareType;
  title: string;
  timesOfDay: string[];
  repeatRule: RepeatRule;
  /** Days from today to its first occurrence; 0 starts it today. */
  startInDays: number;
  /** Part of the routine set up on its own; the rest is offered to add. */
  isPreselected: boolean;
};

/**
 * The routine PETTO's guide gives this pet: its kind's everyday care,
 * adjusted for its age, sex and energy. `today` is the owner's "YYYY-MM-DD".
 */
export function starterRoutine(
  facts: PetCareFacts,
  today: string,
  language: Language = DEFAULT_LANGUAGE,
): StarterActivity[] {
  const titles = MESSAGES[language].suggestions;
  return templatesFor(withAge(facts, today)).map((t) => ({
    type: t.type,
    title: titles[t.title],
    timesOfDay: t.times,
    repeatRule: t.repeat,
    startInDays: t.startInDays ?? 0,
    isPreselected: !!t.core,
  }));
}

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function describeRepeat(rule: RepeatRule): string {
  switch (rule.type) {
    case "daily":
      return "daily";
    case "weekdays":
      return `on ${(rule.weekdays ?? []).map((d) => `${WEEKDAY_NAMES[d]} (${d})`).join(", ")}`;
    case "interval":
      return `every ${rule.intervalDays} days`;
    default:
      return "once";
  }
}

function describeAge(pet: Pet): string | null {
  if (pet.ageMonths === null) return null;
  const age =
    pet.ageMonths < 24
      ? `${pet.ageMonths} month${pet.ageMonths === 1 ? "" : "s"}`
      : `${Math.floor(pet.ageMonths / 12)} years`;
  return pet.stage ? `${age} (${pet.stage === "baby" ? "baby/juvenile" : pet.stage})` : age;
}

/**
 * The guide's page for this pet, for the AI that writes its routine: the
 * keeper's notes and the baseline routine (English titles) it adapts.
 */
export function careGuideFor(facts: PetCareFacts, today: string): string {
  const pet = withAge(facts, today);
  const care = careFor(pet);
  const kind = pet.key || facts.species?.trim() || "pet of unknown type";
  const age = describeAge(pet);
  const english = MESSAGES.en.suggestions;

  const baseline = templatesFor(pet).map((t) => {
    const start = t.startInDays ? `, first one in ${t.startInDays} days` : "";
    const optional = t.core ? "" : " [optional]";
    return `- ${t.type} "${english[t.title]}" at ${t.times.join(" and ")}, ${describeRepeat(t.repeat)}${start}${optional}`;
  });

  return `PETTO care guide for: ${kind}${SPECIES_CARE[pet.key] ? "" : " (no dedicated page; general guidance)"}
${age ? `Age: ${age}\n` : ""}
Keeper's notes:
${care.guidance}

Baseline starter routine for this pet (already adjusted for its age and sex where known):
${baseline.join("\n")}`;
}
