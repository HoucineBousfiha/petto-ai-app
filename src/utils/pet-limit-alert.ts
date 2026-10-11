import { Alert } from "react-native";
import { getT } from "@/i18n";
import { PLAN_LIMITS } from "@/server/plan/limits";

/** Tells a Plus owner they hold as many pets as PETTO keeps (Free owners get the paywall instead). */
export function alertPetLimit(limit = PLAN_LIMITS.plus.pets) {
  const t = getT();
  Alert.alert(t.common.petLimitTitle, t.common.petLimitBody(limit));
}
