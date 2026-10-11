import { closePlusSheet, usePlusSheet } from "@/utils/paywall";
import { ManageSubscriptionSheet } from "./ManageSubscriptionSheet";

/**
 * Manage subscription, for the whole app: any screen opens it with
 * openManageSubscription(). In the root layout, for a signed-in owner. The
 * Plus page itself is a full-screen route (src/app/plus.tsx).
 */
export function PlusSheets() {
  const sheet = usePlusSheet();
  return <ManageSubscriptionSheet visible={sheet?.kind === "manage"} onClose={closePlusSheet} />;
}
