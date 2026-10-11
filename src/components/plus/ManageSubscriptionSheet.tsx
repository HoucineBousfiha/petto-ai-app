import { Alert, Linking, Platform, View } from "react-native";
import { storeManagementUrl } from "@/billing/purchases";
import { BottomSheet } from "@/components/BottomSheet";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Text } from "@/components/Text";
import { SecondaryButton, SheetCard, SheetFooter, SheetHeader, TipCard } from "@/components/sheet";
import { useEntitlement } from "@/hooks/use-entitlement";
import { usePlusPurchase } from "@/hooks/use-plus-purchase";
import { getT, useT, type Messages } from "@/i18n";
import type { EntitlementView } from "@/server/plan/types";
import { openPaywall } from "@/utils/paywall";
import { PlusBadge } from "./PlusBadge";
import { PlusFlowStatus } from "./PlusFlowStatus";

/**
 * Manage subscription: the plan, its next date, and the way to cancel. A
 * store subscription is cancelled in the store (apps can't), so the button
 * opens the store's subscription page; RevenueCat's webhook then sends
 * "canceled" and Plus stays until the period ends. MOCK (development): Cancel
 * emits that event through the server itself.
 */
export function ManageSubscriptionSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} surface="cream">
      <Manage onClose={onClose} />
    </BottomSheet>
  );
}

/** "Renews on 17 Oct 2027", "Free trial until…", "Plus until…": the line under the plan. */
export function planDateLine(t: Messages, view: EntitlementView): string | null {
  const copy = t.plus.manage;
  const date = (iso: string | null) => (iso ? t.dates.dayMonth(new Date(iso), true) : null);
  if (view.plan !== "plus") return null;
  if (view.status === "trialing" && view.trialEndsAt) return copy.trialUntil(date(view.trialEndsAt)!);
  if (!view.accessEndsAt) return null;
  return view.status === "canceled" ? copy.plusUntil(date(view.accessEndsAt)!) : copy.renewsOn(date(view.accessEndsAt)!);
}

function Manage({ onClose }: { onClose: () => void }) {
  const t = useT();
  const copy = t.plus.manage;
  const { entitlement } = useEntitlement();
  const purchase = usePlusPurchase();
  const { state } = purchase;

  // A subscription bought from a store is managed there; only a mock one here.
  const fromStore = entitlement?.source !== "mock";

  const openStore = async () => {
    const url = await storeManagementUrl();
    try {
      await Linking.openURL(url);
      // Coming back to the app refetches the plan; the webhook brings any change.
      onClose();
    } catch {
      const t = getT();
      Alert.alert(t.common.somethingWentWrong, t.common.pleaseTryAgain);
    }
  };

  const confirmCancel = () => {
    if (!entitlement?.accessEndsAt) return;
    const t = getT();
    Alert.alert(copy.cancelTitle, copy.cancelBody(t.dates.dayMonth(new Date(entitlement.accessEndsAt), true)), [
      { text: copy.keep, style: "cancel" },
      { text: copy.cancel, style: "destructive", onPress: () => void purchase.cancel() },
    ]);
  };

  if (state.step === "activating" || state.step === "submitting") {
    return (
      <View className="pb-6">
        <SheetHeader title={copy.title} />
        <PlusFlowStatus tone="working" title={t.plus.flow.updatingTitle} />
      </View>
    );
  }
  if (state.step === "done" && state.change === "cancel") {
    const until = state.entitlement.accessEndsAt
      ? t.dates.dayMonth(new Date(state.entitlement.accessEndsAt), true)
      : "";
    return (
      <View>
        <SheetHeader title={copy.title} onClose={onClose} />
        <PlusFlowStatus tone="success" title={copy.canceledTitle} body={copy.canceledBody(until)} />
        <SheetFooter compact>
          <PrimaryButton label={t.plus.flow.continue} className="flex-1" onPress={onClose} />
        </SheetFooter>
      </View>
    );
  }
  if (state.step === "slow" || state.step === "failed") {
    const slow = state.step === "slow";
    return (
      <View>
        <SheetHeader title={copy.title} onClose={onClose} />
        <PlusFlowStatus
          tone={slow ? "waiting" : "retry"}
          title={slow ? t.plus.flow.slowTitle : t.common.somethingWentWrong}
          body={slow ? t.plus.flow.slowBody : t.common.pleaseTryAgain}
        />
        <SheetFooter compact>
          <SecondaryButton label={t.common.close} className="flex-1" onPress={onClose} />
          <PrimaryButton
            label={slow ? t.plus.flow.checkAgain : t.common.tryAgain}
            className="flex-1"
            onPress={slow ? purchase.checkAgain : purchase.dismiss}
          />
        </SheetFooter>
      </View>
    );
  }

  const plus = entitlement?.plan === "plus";
  const dateLine = entitlement ? planDateLine(t, entitlement) : null;

  return (
    <View>
      <SheetHeader title={copy.title} onClose={onClose} />
      <View className="gap-2.5 px-4 pt-1">
        <SheetCard icon="star-four-points-outline" title={copy.currentPlan} accessory={plus ? <PlusBadge /> : undefined}>
          <Text className="text-h3 font-bold text-text-primary">
            {plus ? copy.plan(entitlement?.period === "annual") : t.plus.card.free}
          </Text>
          {dateLine ? <Text className="mt-0.5 text-body text-text-secondary">{dateLine}</Text> : null}
        </SheetCard>
        {plus ? <TipCard icon="store-outline" body={fromStore ? copy.storeNote : copy.mockNote} /> : null}
      </View>
      <SheetFooter compact>
        {!plus || entitlement?.status === "canceled" ? (
          <PrimaryButton
            label={plus ? copy.subscribeAgain : t.plus.upgrade}
            className="flex-1"
            onPress={() => {
              onClose();
              // Someone subscribing again knows what Plus adds: straight to the plans.
              openPaywall(null, { afterSheet: true, plans: plus });
            }}
          />
        ) : fromStore ? (
          <SecondaryButton label={copy.openStore(Platform.OS === "ios")} className="flex-1" onPress={() => void openStore()} />
        ) : (
          <SecondaryButton label={copy.cancel} className="flex-1" onPress={confirmCancel} />
        )}
      </SheetFooter>
    </View>
  );
}
