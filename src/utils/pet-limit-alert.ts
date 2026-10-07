import { Alert } from "react-native";
import { getT } from "@/i18n";
import { MAX_PETS } from "@/utils/pet-limit";

/** Tells the owner they're at the free plan's pet limit. */
export function alertPetLimit() {
  const t = getT();
  Alert.alert(t.common.petLimitTitle, t.common.petLimitBody(MAX_PETS));
}

/** True when another pet still fits; otherwise says so and returns false. */
export function canAddPet(petCount: number): boolean {
  if (petCount < MAX_PETS) return true;
  alertPetLimit();
  return false;
}
