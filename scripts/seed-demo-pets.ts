/**
 * Fills a PETTO account with three demo pets (Milo, Luna and Coco), each with a
 * full care routine and the history of an owner who has kept it up since the
 * pet was added, for screenshots and demos.
 *
 *   npx tsx --env-file=.env scripts/seed-demo-pets.ts <clerk user id>
 *   npx tsx --env-file=.env scripts/seed-demo-pets.ts <clerk user id> --remove
 *
 * It writes straight to the database in .env and isn't part of the app. Running
 * it again replaces the demo pets with fresh ones, with history up to the time
 * it runs; --remove deletes them. Nothing else on the account changes.
 *
 * The routine is live: from the next half-hour run of the reminder planner, the
 * account's devices get reminders for it like for any other activity.
 */

import { createHash, randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, notInArray } from "drizzle-orm";
import { db } from "@/server/db";
import {
  careLogs,
  careOccurrenceOverrides,
  carePlans,
  notifications,
  pets,
  pushTokens,
  users,
} from "@/server/db/schema";
import { computeOccurrences } from "@/server/care/occurrences";
import { remindBeforeOptions } from "@/server/care/remind-before";
import {
  addDaysToDate,
  resolveTimeZone,
  utcToZonedParts,
  zonedTimeToUtc,
} from "@/server/care/timezone";
import type { CarePlan, CareType, RepeatRule } from "@/server/care/types";
import { DEFAULT_LANGUAGE, toLanguage, type Language } from "@/server/language";
import type { CareReminderPayload } from "@/server/notifications/care-reminder-payload";
import {
  buildReminderCopy,
  buildReminderHeadline,
  type ReminderCopyInput,
} from "@/server/notifications/reminder-copy";

const [SUN, MON, TUE, WED, THU, FRI, SAT] = [0, 1, 2, 3, 4, 5, 6];
const ONE_DAY = 24 * 60;

const daily: RepeatRule = { type: "daily" };
const once: RepeatRule = { type: "once" };
const on = (...weekdays: number[]): RepeatRule => ({ type: "weekdays", weekdays });
const every = (intervalDays: number): RepeatRule => ({ type: "interval", intervalDays });

type DemoActivity = {
  type: CareType;
  title: string;
  times: string[];
  repeat: RepeatRule;
  /** Days from today it starts, the day it happens for a one-time one; else the day the pet was added. */
  startsIn?: number;
  /** Minutes ahead for a heads-up; none when left out. */
  headsUp?: number;
  /** False for routine the owner wants no reminders for. */
  reminders?: boolean;
  details?: Record<string, string>;
};

type DemoPet = {
  /** Names the pet's fixed id, so a re-run finds it. */
  key: string;
  addedDaysAgo: number;
  profile: Omit<typeof pets.$inferInsert, "id" | "userId" | "createdAt" | "updatedAt">;
  activities: DemoActivity[];
};

const DEMO_PETS: DemoPet[] = [
  {
    key: "milo",
    addedDaysAgo: 24,
    profile: {
      name: "Milo",
      species: "Dog",
      breed: "Golden Retriever",
      birthdate: "2022-03",
      sex: "Male",
      weightKg: "30.5",
      activityLevel: "High",
      diet: "Grain-free salmon & sweet potato kibble, 190 g twice a day. Carrot sticks as treats.",
      allergies: "Chicken",
      notes:
        "Loves fetch, swimming and his squeaky duck. Nervous during thunderstorms, so he wears his anxiety vest. Pulls on the leash when he sees cats.",
      aiSummary:
        "Milo is a joyful, sporty Golden Retriever who lives for fetch and a good swim. Two walks a day keep him happy, and he needs a little extra comfort when thunder rolls in.",
    },
    activities: [
      { type: "feeding", title: "Breakfast", times: ["07:30"], repeat: daily, headsUp: 10, details: { portion: "190 g kibble" } },
      { type: "medication", title: "Joint supplement", times: ["07:45"], repeat: daily, details: { dose: "1 chewable tablet" } },
      { type: "exercise", title: "Morning walk", times: ["08:00"], repeat: daily, headsUp: 15, details: { duration: "45 min" } },
      { type: "custom", title: "Fresh water refill", times: ["09:00", "17:00"], repeat: daily, reminders: false },
      { type: "exercise", title: "Fetch session", times: ["13:00"], repeat: daily },
      { type: "custom", title: "Recall & leash training", times: ["16:00"], repeat: on(MON, WED, FRI), headsUp: 15 },
      { type: "grooming", title: "Brushing", times: ["17:30"], repeat: on(MON, THU), headsUp: 30 },
      { type: "feeding", title: "Dinner", times: ["18:30"], repeat: daily, headsUp: 10, details: { portion: "190 g kibble" } },
      { type: "exercise", title: "Evening walk", times: ["19:30"], repeat: daily, headsUp: 15, details: { duration: "40 min" } },
      { type: "grooming", title: "Teeth brushing", times: ["21:00"], repeat: on(TUE, FRI, SUN) },
      { type: "exercise", title: "Beach run", times: ["10:00"], repeat: on(SUN), headsUp: 60 },
      { type: "grooming", title: "Ear cleaning", times: ["11:00"], repeat: on(SAT), headsUp: 30 },
      { type: "grooming", title: "Bath", times: ["10:30"], repeat: every(14), startsIn: -12, headsUp: 120 },
      { type: "medication", title: "Flea & tick chewable", times: ["09:00"], repeat: every(30), startsIn: -24, headsUp: 60 },
      { type: "medication", title: "Heartworm prevention", times: ["20:00"], repeat: every(30), startsIn: -10, headsUp: 30 },
      { type: "appointment", title: "Annual check-up & vaccines", times: ["10:00"], repeat: once, startsIn: -15, headsUp: ONE_DAY },
      { type: "appointment", title: "Grooming salon", times: ["15:00"], repeat: once, startsIn: 3, headsUp: 120 },
      { type: "appointment", title: "Rabies booster", times: ["11:00"], repeat: once, startsIn: 9, headsUp: ONE_DAY },
    ],
  },
  {
    key: "luna",
    addedDaysAgo: 20,
    profile: {
      name: "Luna",
      species: "Cat",
      breed: "British Shorthair",
      birthdate: "2020-08",
      sex: "Female",
      weightKg: "4.6",
      activityLevel: "Low",
      diet: "Wet food (pâté) morning and evening, plus 25 g of dry food at midday. Drinks from a water fountain.",
      allergies: "Dairy",
      notes:
        "Indoor cat. Loves sunny windowsills and her feather wand. Hides under the bed when guests arrive. Prone to hairballs in autumn.",
      aiSummary:
        "Luna is a calm, affectionate British Shorthair who rules the sunniest windowsill in the house. She likes a steady routine, an evening play session and a quiet home.",
    },
    activities: [
      { type: "feeding", title: "Breakfast", times: ["07:00"], repeat: daily, details: { portion: "85 g pâté" } },
      { type: "custom", title: "Water fountain check", times: ["08:00"], repeat: daily, reminders: false },
      { type: "custom", title: "Litter box scoop", times: ["09:00", "21:00"], repeat: daily },
      { type: "feeding", title: "Midday dry food", times: ["13:00"], repeat: daily, details: { portion: "25 g kibble" } },
      { type: "exercise", title: "Feather wand play", times: ["18:00"], repeat: daily, headsUp: 10 },
      { type: "feeding", title: "Dinner", times: ["19:00"], repeat: daily, headsUp: 10, details: { portion: "85 g pâté" } },
      { type: "medication", title: "Hairball gel", times: ["20:00"], repeat: on(MON, WED, FRI), headsUp: 15, details: { dose: "2 cm on her paw" } },
      { type: "grooming", title: "Brushing", times: ["11:00"], repeat: on(WED, SUN), headsUp: 30 },
      { type: "exercise", title: "Puzzle feeder play", times: ["10:00"], repeat: on(SAT, SUN) },
      { type: "grooming", title: "Teeth cleaning", times: ["21:30"], repeat: on(TUE, SAT) },
      { type: "custom", title: "Weekly weigh-in", times: ["09:30"], repeat: on(SUN), headsUp: 15 },
      { type: "custom", title: "Full litter change", times: ["10:30"], repeat: on(SAT), headsUp: 30 },
      { type: "grooming", title: "Nail trim", times: ["11:30"], repeat: every(14), startsIn: -8, headsUp: 60 },
      { type: "medication", title: "Flea treatment", times: ["09:00"], repeat: every(30), startsIn: -4, headsUp: 60 },
      { type: "medication", title: "Deworming tablet", times: ["08:30"], repeat: every(90), startsIn: -18 },
      { type: "appointment", title: "Annual check-up", times: ["10:00"], repeat: once, startsIn: -13, headsUp: ONE_DAY },
      { type: "appointment", title: "Dental cleaning", times: ["09:30"], repeat: once, startsIn: 5, headsUp: ONE_DAY },
    ],
  },
  {
    key: "coco",
    addedDaysAgo: 17,
    profile: {
      name: "Coco",
      species: "Rabbit",
      breed: "Holland Lop",
      birthdate: "2024-05",
      sex: "Male",
      weightKg: "1.8",
      activityLevel: "Moderate",
      diet: "Unlimited timothy hay, fresh greens twice a day and 1 tbsp of pellets. Fruit only as a treat.",
      allergies: "None known",
      notes:
        "Litter-trained and free-roams in the living room. Loves cilantro and chewing cardboard tunnels. Thumps when startled. Neutered in June 2025.",
      aiSummary:
        "Coco is a curious, floppy-eared Holland Lop with a big personality. He spends his afternoons exploring the living room and never says no to fresh cilantro.",
    },
    activities: [
      { type: "feeding", title: "Morning hay & pellets", times: ["08:00"], repeat: daily, details: { portion: "Unlimited hay + 1 tbsp pellets" } },
      { type: "custom", title: "Fresh water", times: ["08:15", "19:30"], repeat: daily, reminders: false },
      { type: "medication", title: "Probiotic supplement", times: ["09:00"], repeat: on(MON, THU), details: { dose: "1 scoop on his greens" } },
      { type: "grooming", title: "Brushing", times: ["10:00"], repeat: on(WED, SAT), headsUp: 30 },
      { type: "feeding", title: "Hay top-up", times: ["14:00"], repeat: daily },
      { type: "exercise", title: "Free roam time", times: ["16:00"], repeat: daily, headsUp: 10, details: { duration: "1 hour" } },
      { type: "exercise", title: "Tunnel & toy playtime", times: ["17:00"], repeat: on(TUE, THU) },
      { type: "feeding", title: "Apple slice treat", times: ["17:30"], repeat: on(FRI) },
      { type: "feeding", title: "Evening vegetables", times: ["18:00"], repeat: daily, headsUp: 10, details: { portion: "Cilantro, romaine, bell pepper" } },
      { type: "custom", title: "Enclosure spot clean", times: ["19:00"], repeat: daily, headsUp: 15 },
      { type: "custom", title: "Quick health check", times: ["20:00"], repeat: daily, details: { checklist: "Eyes, nose, teeth, droppings" } },
      { type: "custom", title: "Weekly weigh-in", times: ["09:00"], repeat: on(SUN) },
      { type: "custom", title: "Deep clean enclosure", times: ["11:00"], repeat: on(SUN), headsUp: 30 },
      { type: "grooming", title: "Nail trim", times: ["10:30"], repeat: every(28), startsIn: -17, headsUp: 60 },
      { type: "appointment", title: "Vet check-up", times: ["11:00"], repeat: once, startsIn: -9, headsUp: ONE_DAY },
      { type: "appointment", title: "Vaccination (RHDV2)", times: ["11:00"], repeat: once, startsIn: 12, headsUp: ONE_DAY },
    ],
  },
];

// How the owner keeps up: the chance a past occurrence was skipped, and how many
// minutes before or after its time it was usually done. Today's are all done.
const HABITS: Record<CareType, { skip: number; early: number; late: number }> = {
  feeding: { skip: 0.01, early: 10, late: 20 },
  medication: { skip: 0, early: 5, late: 25 },
  exercise: { skip: 0.07, early: 10, late: 35 },
  grooming: { skip: 0.08, early: 15, late: 60 },
  appointment: { skip: 0, early: 10, late: 10 },
  custom: { skip: 0.04, early: 15, late: 45 },
};

// Past routine logged neither way. Never medication or an appointment.
const FORGOTTEN = 0.02;

const SKIP_REASONS: Record<CareType, string[]> = {
  feeding: ["Wasn't hungry"],
  medication: [],
  exercise: ["Short on time today", "Not in the mood"],
  grooming: ["Not in the mood", "Moved to the weekend"],
  appointment: [],
  custom: ["Done earlier"],
};

// The notification history covers the reminders sent this long ago or less.
const NOTIFICATION_HOURS = 30;
// Notifications older than this have been read.
const READ_AFTER_HOURS = 2;
// Matches the reminder planner: a heads-up this far ahead of a next-day activity says "tomorrow".
const SAY_TOMORROW_AFTER_MINUTES = 6 * 60;

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

type Context = { userId: string; timeZone: string; language: Language; now: Date; today: string };

/** A fixed id for a demo pet on this account, so a re-run or --remove finds it. */
function demoPetId(userId: string, key: string): string {
  const hex = createHash("sha1").update(`petto-demo-pet:${userId}:${key}`).digest("hex");
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `${variant}${hex.slice(18, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

/** The same pseudo-random numbers on every run for the same seed (mulberry32). */
function randomFrom(seed: string): () => number {
  let state = createHash("sha256").update(seed).digest().readUInt32LE(0);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function chunks<T>(items: T[], size = 200): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}

function buildPet(demo: DemoPet, petId: string, ctx: Context) {
  const { userId, timeZone, language, now, today } = ctx;
  const addedOn = addDaysToDate(today, -demo.addedDaysAgo);
  const addedAt = zonedTimeToUtc(addedOn, "06:30", timeZone);
  const name = demo.profile.name;

  const pet: typeof pets.$inferInsert = {
    id: petId,
    userId,
    ...demo.profile,
    createdAt: addedAt,
    updatedAt: addedAt,
  };

  const plans: CarePlan[] = demo.activities.map((activity) => {
    const { type, repeat, headsUp } = activity;
    if (headsUp !== undefined && !remindBeforeOptions(type, repeat).includes(headsUp)) {
      throw new Error(`${name}'s ${activity.title}: the app doesn't offer a ${headsUp}-minute heads-up for it.`);
    }
    return {
      id: randomUUID(),
      petId,
      userId,
      type,
      title: activity.title,
      description: null,
      timesOfDay: activity.times,
      timezone: timeZone,
      repeatRule: repeat,
      startDate: activity.startsIn === undefined ? addedOn : addDaysToDate(today, activity.startsIn),
      extraDetails: activity.details ?? null,
      remindBeforeMinutes: headsUp ?? null,
      remindersEnabled: activity.reminders ?? true,
      source: "user",
      isActive: true,
      createdAt: addedAt,
      updatedAt: addedAt,
    };
  });

  // What the owner did with each occurrence up to now.
  const overrides: (typeof careOccurrenceOverrides.$inferInsert)[] = [];
  const logs: (typeof careLogs.$inferInsert)[] = [];
  const doneAt = new Map<string, Date>();

  for (const occurrence of computeOccurrences(plans, addedOn, today, [])) {
    const { planId, type, date, time } = occurrence;
    const dueAt = zonedTimeToUtc(date, time, timeZone);
    if (dueAt > now) continue;

    const random = randomFrom(`${demo.key}|${occurrence.title}|${date}|${time}`);
    const habit = HABITS[type];
    const isToday = date === today;
    const roll = random();
    const routine = type !== "medication" && type !== "appointment";
    if (!isToday && routine && roll < FORGOTTEN) continue;

    const skipped = !isToday && roll > 1 - habit.skip;
    const minutesOff = Math.round(-habit.early + random() * (habit.early + habit.late));
    const recordedAt = new Date(Math.min(dueAt.getTime() + minutesOff * MINUTE_MS, now.getTime()));
    const reasons = SKIP_REASONS[type];
    const notes = skipped && reasons.length > 0 ? reasons[Math.floor(random() * reasons.length)] : null;
    const status = skipped ? "skipped" : "completed";
    if (!skipped) doneAt.set(`${planId}|${date}|${time}`, recordedAt);

    overrides.push({
      planId,
      petId,
      userId,
      occurrenceDate: date,
      occurrenceTime: time,
      status,
      completedAt: skipped ? null : recordedAt,
      completedBy: skipped ? null : userId,
      notes,
      createdAt: recordedAt,
    });
    logs.push({
      planId,
      petId,
      userId,
      type,
      title: occurrence.title,
      status,
      scheduledAt: dueAt,
      recordedAt,
      completedBy: skipped ? null : userId,
      notes,
      extraDetails: occurrence.extraDetails,
      createdAt: recordedAt,
    });
  }

  // The reminders sent lately, as the notification history keeps them. One
  // wasn't sent when its activity was already done by then.
  const historyStart = now.getTime() - NOTIFICATION_HOURS * HOUR_MS;
  const readBefore = now.getTime() - READ_AFTER_HOURS * HOUR_MS;
  const sentNotifications: (typeof notifications.$inferInsert)[] = [];
  const recent = computeOccurrences(plans, addDaysToDate(today, -2), addDaysToDate(today, 1), []);

  for (const occurrence of recent) {
    if (!occurrence.remindersEnabled) continue;
    const { planId, type, date, time } = occurrence;
    const dueAt = zonedTimeToUtc(date, time, timeZone);
    const lead = occurrence.remindBeforeMinutes;
    const reminders: { kind: "due" | "heads-up"; sentAt: Date }[] = [{ kind: "due", sentAt: dueAt }];
    if (lead) reminders.push({ kind: "heads-up", sentAt: new Date(dueAt.getTime() - lead * MINUTE_MS) });

    for (const { kind, sentAt } of reminders) {
      const done = doneAt.get(`${planId}|${date}|${time}`);
      if (sentAt.getTime() <= historyStart || sentAt > now || (done && done <= sentAt)) continue;

      const copyInput: ReminderCopyInput = {
        petName: name,
        type,
        activityTitle: occurrence.title,
        dueTime: time,
        language,
        headsUp:
          kind === "heads-up" && lead
            ? {
                minutesUntilDue: lead,
                dueTomorrow:
                  lead >= SAY_TOMORROW_AFTER_MINUTES && utcToZonedParts(sentAt, timeZone).date !== date,
              }
            : undefined,
      };
      const data: CareReminderPayload & { careType: CareType } = {
        type: "care-reminder",
        kind,
        petId,
        planId,
        occurrenceDate: date,
        occurrenceTime: time,
        careType: type,
      };
      const readAfter = (2 + randomFrom(`${planId}|${date}|${time}|${kind}`)() * 40) * MINUTE_MS;

      sentNotifications.push({
        userId,
        petId,
        type: "care-reminder",
        title: buildReminderHeadline(copyInput),
        body: buildReminderCopy(copyInput).body,
        data,
        dedupeKey: `demo:${planId}:${date}:${time}:${kind}`,
        readAt: sentAt.getTime() < readBefore ? new Date(sentAt.getTime() + readAfter) : null,
        createdAt: sentAt,
      });
    }
  }

  return { pet, plans, overrides, logs, notifications: sentNotifications };
}

async function main() {
  const args = process.argv.slice(2);
  const userId = args.find((arg) => !arg.startsWith("--"));
  if (!userId) {
    throw new Error(
      "Usage: npx tsx --env-file=.env scripts/seed-demo-pets.ts <clerk user id> [--remove]",
    );
  }

  const [owner] = await db
    .select({ timezone: users.timezone, language: users.language })
    .from(users)
    .where(eq(users.clerkId, userId));
  if (!owner) {
    throw new Error(`No user ${userId} in the database. Sign in to the app with that account once, then run this again.`);
  }

  const demoIds = DEMO_PETS.map((demo) => demoPetId(userId, demo.key));
  const ownDemoPets = and(eq(pets.userId, userId), inArray(pets.id, demoIds));

  if (args.includes("--remove")) {
    const removed = await db.delete(pets).where(ownDemoPets).returning({ name: pets.name });
    console.log(
      removed.length > 0
        ? `Removed ${removed.map((p) => p.name).join(", ")} and all their activities.`
        : "This account has no demo pets.",
    );
    return;
  }

  // The free plan holds three pets, all of them the demo's.
  const others = await db
    .select({ name: pets.name })
    .from(pets)
    .where(and(eq(pets.userId, userId), isNull(pets.archivedAt), notInArray(pets.id, demoIds)));
  if (others.length > 0) {
    throw new Error(
      `This account already has ${others.map((p) => p.name).join(", ")}. Delete them in the app first: the demo adds three pets, the free plan's limit.`,
    );
  }

  const [device] = await db
    .select({ timezone: pushTokens.timezone })
    .from(pushTokens)
    .where(eq(pushTokens.userId, userId))
    .limit(1);
  const timeZone = resolveTimeZone(owner.timezone, device?.timezone);
  const now = new Date();
  const ctx: Context = {
    userId,
    timeZone,
    language: toLanguage(owner.language) ?? DEFAULT_LANGUAGE,
    now,
    today: utcToZonedParts(now, timeZone).date,
  };

  const seeded = DEMO_PETS.map((demo, i) => buildPet(demo, demoIds[i], ctx));

  await db.transaction(async (tx) => {
    // A re-run starts over; deleting a pet deletes its activities, history and notifications.
    await tx.delete(pets).where(ownDemoPets);
    for (const pet of seeded) {
      await tx.insert(pets).values(pet.pet);
      await tx.insert(carePlans).values(pet.plans);
      for (const rows of chunks(pet.overrides)) await tx.insert(careOccurrenceOverrides).values(rows);
      for (const rows of chunks(pet.logs)) await tx.insert(careLogs).values(rows);
      for (const rows of chunks(pet.notifications)) await tx.insert(notifications).values(rows);
    }
  });

  console.log(`Seeded ${userId} (${timeZone}, ${ctx.today}):`);
  for (const pet of seeded) {
    const skipped = pet.logs.filter((log) => log.status === "skipped").length;
    console.log(
      `  ${pet.pet.name.padEnd(5)} ${pet.plans.length} activities · ${pet.logs.length - skipped} done, ${skipped} skipped · ${pet.notifications.length} notifications`,
    );
  }
}

main()
  .catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => db.$client.end());
