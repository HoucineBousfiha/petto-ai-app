import { useState } from "react";
import type { LimitName } from "@/server/plan/limits";
import { closePlusSheet, usePlusSheet } from "@/utils/paywall";
import { ManageSubscriptionSheet } from "./ManageSubscriptionSheet";
import { PaywallSheet } from "./PaywallSheet";

/**
 * The paywall and Manage subscription, for the whole app: any screen opens
 * them with openPaywall() / openManageSubscription(). In the root layout,
 * for a signed-in owner.
 */
export function PlusSheets() {
  const sheet = usePlusSheet();
  // The reason stays while the sheet slides away, so its text doesn't jump.
  const [reason, setReason] = useState<LimitName | null>(null);
  const nextReason = sheet?.kind === "paywall" ? sheet.reason : reason;
  if (nextReason !== reason) setReason(nextReason);

  return (
    <>
      <PaywallSheet visible={sheet?.kind === "paywall"} reason={nextReason} onClose={closePlusSheet} />
      <ManageSubscriptionSheet visible={sheet?.kind === "manage"} onClose={closePlusSheet} />
    </>
  );
}
