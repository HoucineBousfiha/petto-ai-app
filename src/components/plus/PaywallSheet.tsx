import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { BottomSheet } from "@/components/BottomSheet";
import { FormScrollView } from "@/components/FormScrollView";
import { PrimaryButton } from "@/components/PrimaryButton";
import { Text } from "@/components/Text";
import { SecondaryButton, SheetCard, SheetFooter, SheetHeader, TipCard, type SheetIconName } from "@/components/sheet";
import { useEntitlement } from "@/hooks/use-entitlement";
import { useOpenWebsitePage } from "@/hooks/use-open-website";
import { usePlusPurchase, type PurchaseState } from "@/hooks/use-plus-purchase";
import { useT, type Messages } from "@/i18n";
import { PLAN_LIMITS, TRIAL_DAYS, type BillingPeriod, type LimitName } from "@/server/plan/limits";
import type { EntitlementView } from "@/server/plan/types";
import { useTheme } from "@/theme";
import { ANNUAL_PER_MONTH, ANNUAL_SAVINGS_PERCENT, PLUS_PRICES } from "@/utils/plus-prices";
import { PlusBadge } from "./PlusBadge";
import { PlusFlowStatus } from "./PlusFlowStatus";

const FREE = PLAN_LIMITS.free;
const PLUS = PLAN_LIMITS.plus;

/**
 * The paywall: what Plus adds in plain words, Monthly or Annual, and the
 * button that buys it. Opened only from a limit the owner reached or a Plus
 * row they tapped (src/utils/paywall.ts), never at sign-up or launch.
 * MOCK: Subscribe takes no payment; the plan still changes only through
 * the server's billing pipeline.
 */
export function PaywallSheet({
  visible,
  reason,
  onClose,
}: {
  visible: boolean;
  reason: LimitName | null;
  onClose: () => void;
}) {
  return (
    <BottomSheet visible={visible} onClose={onClose} fullScreen>
      {/* Mounted only while open, so each visit starts from the plan choice. */}
      <Paywall reason={reason} onClose={onClose} />
    </BottomSheet>
  );
}

function dateOf(t: Messages, iso: string | null): string {
  return iso ? t.dates.dayMonth(new Date(iso), true) : "";
}

function Paywall({ reason, onClose }: { reason: LimitName | null; onClose: () => void }) {
  const t = useT();
  const copy = t.plus.paywall;
  const { entitlement } = useEntitlement();
  const purchase = usePlusPurchase();
  const openWebsitePage = useOpenWebsitePage();
  const [period, setPeriod] = useState<BillingPeriod>("annual");

  const trial = period === "annual" && (entitlement?.trialAvailable ?? true);
  const { state } = purchase;

  if (state.step !== "idle" && state.step !== "submitting") {
    return <PaywallOutcome state={state} onClose={onClose} onRetry={purchase.dismiss} onCheckAgain={purchase.checkAgain} />;
  }

  const price = t.plus.price;
  const renewal = trial
    ? copy.renewalTrial(TRIAL_DAYS, price(PLUS_PRICES.annual))
    : period === "annual"
      ? copy.renewalAnnual(price(PLUS_PRICES.annual))
      : copy.renewalMonthly(price(PLUS_PRICES.monthly));
  const submitting = state.step === "submitting";

  return (
    <View className="flex-1">
      <SheetHeader title={copy.title} subtitle={copy.subtitle} onClose={onClose} />
      <FormScrollView
        className="flex-1"
        contentContainerClassName="gap-2.5 px-4 pb-4 pt-1"
        showsVerticalScrollIndicator={false}
      >
        {reason ? <ReasonCard reason={reason} /> : null}

        <SheetCard icon="star-four-points-outline" title={copy.benefitsTitle} accessory={<PlusBadge />}>
          <View className="gap-3">
            <Benefit icon="paw" title={copy.benefits.pets(PLUS.pets)} detail={copy.benefits.petsDetail(FREE.pets)} />
            <Benefit
              icon="chat-processing-outline"
              title={copy.benefits.assistant(PLUS.assistantMessagesPerDay)}
              detail={copy.benefits.assistantDetail(FREE.assistantMessagesPerDay)}
            />
            <Benefit
              icon="file-document-multiple-outline"
              title={copy.benefits.documents(PLUS.documentsPerPet)}
              detail={copy.benefits.documentsDetail(PLUS.documentReadsPerDay)}
            />
            <Benefit icon="file-pdf-box" title={copy.benefits.pdf} detail={copy.benefits.pdfDetail} />
          </View>
        </SheetCard>

        <TipCard icon="heart-outline" title={copy.alwaysFreeTitle} body={copy.alwaysFreeBody} />

        <SheetCard icon="calendar-check-outline" title={copy.choosePlan}>
          <View accessibilityRole="radiogroup" className="gap-2.5">
            <PlanOption
              selected={period === "annual"}
              onPress={() => setPeriod("annual")}
              title={copy.annual}
              price={copy.perYear(price(PLUS_PRICES.annual))}
              detail={copy.perMonth(price(ANNUAL_PER_MONTH))}
              tags={[
                copy.save(ANNUAL_SAVINGS_PERCENT),
                ...((entitlement?.trialAvailable ?? true) ? [copy.freeTrial(TRIAL_DAYS)] : []),
              ]}
            />
            <PlanOption
              selected={period === "monthly"}
              onPress={() => setPeriod("monthly")}
              title={copy.monthly}
              price={copy.perMonth(price(PLUS_PRICES.monthly))}
            />
          </View>
          <Text className="mt-3 text-caption text-text-secondary">{renewal}</Text>
        </SheetCard>

        {/* Only a development build says the purchase is a test one. */}
        {__DEV__ && entitlement?.mock ? (
          <TipCard icon="flask-outline" title={copy.mockTitle} body={copy.mockBody} />
        ) : null}

        <View className="flex-row flex-wrap items-center justify-center gap-x-1">
          <LinkButton label={copy.restore} onPress={() => void purchase.restore()} />
          <Dot />
          <LinkButton label={t.about.termsOfUse} onPress={() => openWebsitePage("terms")} link />
          <Dot />
          <LinkButton label={t.about.privacyPolicy} onPress={() => openWebsitePage("privacy")} link />
        </View>
      </FormScrollView>
      <SheetFooter>
        <PrimaryButton
          label={submitting ? t.plus.flow.submitting : trial ? copy.startTrial : copy.subscribe}
          className="flex-1"
          loading={submitting}
          onPress={() => void purchase.subscribe(period)}
        />
      </SheetFooter>
    </View>
  );
}

/** Why the owner is here: the limit they reached, said calmly. */
function ReasonCard({ reason }: { reason: LimitName }) {
  const t = useT();
  const reasons = t.plus.paywall.reasons;
  const text =
    reason === "healthReportExport"
      ? reasons.healthReportExport()
      : reasons[reason](FREE[reason], PLUS[reason]);
  return <TipCard icon="information-outline" body={text} />;
}

function Benefit({ icon, title, detail }: { icon: SheetIconName; title: string; detail: string }) {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityLabel={`${title}. ${detail}`} className="flex-row items-center">
      <View className="h-10 w-10 items-center justify-center rounded-full bg-tint">
        <MaterialCommunityIcons name={icon} size={20} color={colors.primary} />
      </View>
      <View className="ml-3 flex-1">
        <Text className="text-body font-semibold text-text-primary">{title}</Text>
        <Text className="text-caption text-text-secondary">{detail}</Text>
      </View>
    </View>
  );
}

/** One plan to pick: a radio card with its price and, for Annual, what it saves. */
function PlanOption({
  selected,
  onPress,
  title,
  price,
  detail,
  tags = [],
}: {
  selected: boolean;
  onPress: () => void;
  title: string;
  price: string;
  detail?: string;
  tags?: string[];
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[title, price, detail, ...tags].filter(Boolean).join(", ")}
      onPress={onPress}
      className={`min-h-[64px] flex-row items-center rounded-2xl border-2 px-3.5 py-3 active:opacity-80 ${
        selected ? "border-primary bg-tint" : "border-line bg-field"
      }`}
    >
      <Ionicons
        name={selected ? "radio-button-on" : "radio-button-off"}
        size={22}
        color={selected ? colors.primary : colors.textMuted}
      />
      <View className="ml-3 flex-1">
        <Text className="text-body font-bold text-text-primary">{title}</Text>
        {tags.length ? (
          <View className="mt-1 flex-row flex-wrap gap-1.5">
            {tags.map((tag) => (
              <View key={tag} className="rounded-full bg-accent-tint px-2 py-0.5">
                <Text className="text-[11px] font-semibold leading-[14px] text-accent-text">{tag}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
      <View className="ml-2 items-end">
        <Text className="text-body font-bold text-text-primary">{price}</Text>
        {detail ? <Text className="text-caption text-text-secondary">{detail}</Text> : null}
      </View>
    </Pressable>
  );
}

function LinkButton({ label, onPress, link = false }: { label: string; onPress: () => void; link?: boolean }) {
  return (
    <Pressable
      accessibilityRole={link ? "link" : "button"}
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-[44px] justify-center px-1.5 active:opacity-60"
    >
      <Text className="text-caption font-semibold text-primary">{label}</Text>
    </Pressable>
  );
}

function Dot() {
  return (
    <Text importantForAccessibility="no" className="text-caption text-text-muted">
      ·
    </Text>
  );
}

/** After the button: activating, done, slow or not done, each with its way on. */
function PaywallOutcome({
  state,
  onClose,
  onRetry,
  onCheckAgain,
}: {
  state: Exclude<PurchaseState, { step: "idle" } | { step: "submitting" }>;
  onClose: () => void;
  onRetry: () => void;
  onCheckAgain: () => void;
}) {
  const t = useT();
  const flow = t.plus.flow;

  let body: React.ReactNode;
  let footer: React.ReactNode = null;
  if (state.step === "activating") {
    body = <PlusFlowStatus tone="working" title={flow.activatingTitle} body={flow.activatingBody} />;
  } else if (state.step === "done") {
    const done = doneCopy(t, state.change, state.entitlement);
    body = <PlusFlowStatus tone={done.plus ? "success" : "waiting"} title={done.title} body={done.body} />;
    footer = <PrimaryButton label={flow.continue} className="flex-1" onPress={onClose} />;
  } else if (state.step === "slow") {
    body = <PlusFlowStatus tone="waiting" title={flow.slowTitle} body={flow.slowBody} />;
    footer = (
      <>
        <SecondaryButton label={t.common.close} className="flex-1" onPress={onClose} />
        <PrimaryButton label={flow.checkAgain} className="flex-1" onPress={onCheckAgain} />
      </>
    );
  } else {
    const message =
      state.reason === "offline"
        ? flow.failedOffline
        : state.reason === "not_applied"
          ? flow.failedNotApplied
          : flow.failedUnavailable;
    body = <PlusFlowStatus tone="retry" title={flow.failedTitle} body={message} />;
    footer = (
      <>
        <SecondaryButton label={t.common.close} className="flex-1" onPress={onClose} />
        <PrimaryButton label={t.common.tryAgain} className="flex-1" onPress={onRetry} />
      </>
    );
  }

  return (
    <View className="flex-1">
      <SheetHeader title={t.plus.paywall.title} onClose={state.step === "activating" ? undefined : onClose} />
      <View className="flex-1 justify-center">{body}</View>
      {footer ? <SheetFooter>{footer}</SheetFooter> : null}
    </View>
  );
}

function doneCopy(t: Messages, change: string, view: EntitlementView): { plus: boolean; title: string; body: string } {
  const flow = t.plus.flow;
  const plus = view.plan === "plus";
  if (change === "restore") {
    return {
      plus,
      title: flow.restoreTitle,
      body: plus ? flow.restoredPlus(dateOf(t, view.accessEndsAt)) : flow.restoredNone,
    };
  }
  return {
    plus,
    title: flow.welcomeTitle,
    body:
      view.status === "trialing"
        ? flow.welcomeTrial(dateOf(t, view.trialEndsAt))
        : flow.welcome(dateOf(t, view.accessEndsAt)),
  };
}
