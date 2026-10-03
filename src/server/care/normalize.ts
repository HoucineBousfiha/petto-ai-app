export type RoutinePreferences = {
  mealsPerDay?: number;
  firstMealTime?: string;
  exercisePerDay?: number;
  takesMedication?: boolean;
  medicationName?: string;
  medicationTime?: string;
  groomingFrequency?: string;
  upcomingVetVisit?: string;
};

export type NormalizedPetInfo = {
  name: string;
  species: string | null;
  breed: string | null;
  age: string | null;
  weightKg: number | null;
  activityLevel: string | null;
  mealsPerDay: number | null;
  diet: string | null;
  allergies: string | null;
  medicalNotes: string | null;
  originalDescription: string | null;
  routinePreferences: RoutinePreferences | null;
};

export type PlanSource = "description" | "form" | "default";

export function hasRoutineAnswers(prefs: RoutinePreferences | null | undefined): boolean {
  if (!prefs) return false;
  return !!(
    prefs.mealsPerDay ||
    prefs.firstMealTime ||
    prefs.exercisePerDay ||
    prefs.takesMedication ||
    prefs.groomingFrequency ||
    prefs.upcomingVetVisit
  );
}

type PetRecord = {
  name: string;
  species: string | null;
  breed: string | null;
  birthdate: string | null;
  weightKg: string | null;
  activityLevel: string | null;
  diet: string | null;
  allergies: string | null;
  notes: string | null;
};

export function normalizePetInfo(
  pet: PetRecord,
  description: string | null,
  routinePrefs: RoutinePreferences | null,
): NormalizedPetInfo {
  let age: string | null = null;
  if (pet.birthdate) {
    const parts = pet.birthdate.split("-");
    const year = Number(parts[0]);
    if (year && !isNaN(year)) {
      const now = new Date();
      const years = now.getFullYear() - year;
      age = years < 1 ? "under 1 year" : `${years} year${years === 1 ? "" : "s"}`;
    }
  }

  let mealsPerDay: number | null = null;
  if (routinePrefs?.mealsPerDay) {
    mealsPerDay = routinePrefs.mealsPerDay;
  } else if (pet.diet) {
    const m = pet.diet.match(/(\d)\s*(?:times?|meals?|x)/i);
    if (m) mealsPerDay = parseInt(m[1], 10);
    else if (/twice/i.test(pet.diet)) mealsPerDay = 2;
    else if (/three|3/i.test(pet.diet)) mealsPerDay = 3;
    else if (/once|one/i.test(pet.diet)) mealsPerDay = 1;
  }

  return {
    name: pet.name,
    species: pet.species,
    breed: pet.breed,
    age,
    weightKg: pet.weightKg ? parseFloat(pet.weightKg) || null : null,
    activityLevel: pet.activityLevel,
    mealsPerDay,
    diet: pet.diet,
    allergies: pet.allergies,
    medicalNotes: pet.notes,
    originalDescription: description,
    routinePreferences: routinePrefs,
  };
}

export function synthesizeDescription(info: NormalizedPetInfo): string {
  const parts: string[] = [];

  parts.push(`${info.name} is a ${info.species || "pet"}.`);

  if (info.breed) parts.push(`Breed: ${info.breed}.`);
  if (info.age) parts.push(`Age: ${info.age}.`);
  if (info.weightKg) parts.push(`Weight: ${info.weightKg} kg.`);
  if (info.activityLevel) parts.push(`Activity level: ${info.activityLevel}.`);

  const prefs = info.routinePreferences;
  if (prefs) {
    if (prefs.mealsPerDay) {
      const time = prefs.firstMealTime ? `, first meal at ${prefs.firstMealTime}` : "";
      parts.push(`Eats ${prefs.mealsPerDay} meal${prefs.mealsPerDay === 1 ? "" : "s"} per day${time}.`);
    }
    if (prefs.exercisePerDay) {
      const label = info.species?.toLowerCase() === "dog" ? "walk" : "play session";
      parts.push(`Gets ${prefs.exercisePerDay} ${label}${prefs.exercisePerDay === 1 ? "" : "s"} per day.`);
    }
    if (prefs.takesMedication && prefs.medicationName) {
      const time = prefs.medicationTime ? ` at ${prefs.medicationTime}` : "";
      parts.push(`Takes medication: ${prefs.medicationName}${time}.`);
    }
    if (prefs.groomingFrequency && prefs.groomingFrequency !== "none") {
      parts.push(`Grooming: ${prefs.groomingFrequency}.`);
    }
    if (prefs.upcomingVetVisit) {
      parts.push(`Has an upcoming vet visit on ${prefs.upcomingVetVisit}.`);
    }
  } else {
    if (info.mealsPerDay) {
      parts.push(`Eats ${info.mealsPerDay} meal${info.mealsPerDay === 1 ? "" : "s"} per day.`);
    }
  }

  if (info.diet) parts.push(`Diet: ${info.diet}.`);
  if (info.allergies) parts.push(`Allergies: ${info.allergies}.`);
  if (info.medicalNotes) parts.push(`Notes: ${info.medicalNotes}.`);

  return parts.join(" ");
}
