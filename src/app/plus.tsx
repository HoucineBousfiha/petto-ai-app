import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";
import { Confetti } from "@/components/Confetti";
import { PetTypeAvatar } from "@/components/PetPhoto";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScreenBackground } from "@/components/ScreenBackground";
import { Text } from "@/components/Text";
import { PlusBadge } from "@/components/plus/PlusBadge";
import { PlusFlowStatus } from "@/components/plus/PlusFlowStatus";
import { SecondaryButton, TipCard, type SheetIconName } from "@/components/sheet";
import { useEntitlement } from "@/hooks/use-entitlement";
import { useOpenWebsitePage } from "@/hooks/use-open-website";
import { usePlusOffer } from "@/hooks/use-plus-offer";
import { usePlusPurchase, type PurchaseState } from "@/hooks/use-plus-purchase";
import { useT, type Messages } from "@/i18n";
import { PLAN_LIMITS, type BillingPeriod, type LimitName } from "@/server/plan/limits";
import type { EntitlementView } from "@/server/plan/types";
import { useTheme } from "@/theme";
import { setPaywallOpen } from "@/utils/paywall";
import type { PlusPriceView } from "@/utils/plus-prices";

const FREE = PLAN_LIMITS.free;
const PLUS = PLAN_LIMITS.plus;
const LIMIT_NAMES: LimitName[] = ["pets", "assistantMessagesPerDay", "documentsPerPet", "documentReadsPerDay", "healthReportExport"];
const DAY_MS = 24 * 60 * 60 * 1000;

/** The pack on the hero: five pet types, for Plus's five pets. */
const PACK = ["cat", "rabbit", "dog", "bird", "hamster"] as const;

/**
 * Room for the status bar and the notch or Dynamic Island. A screen shown over
 * others can report no top inset, so it never goes below the device's own.
 */
function useTopInset(): number {
  const insets = useSafeAreaInsets();
  return Math.max(insets.top, initialWindowMetrics?.insets.top ?? 0);
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace("/(tabs)");
}

function dateOf(t: Messages, iso: string | null): string {
  return iso ? t.dates.dayMonth(new Date(iso), true) : "";
}

/**
 * PETTO Plus, full screen: what Plus adds next to Free, Annual and Monthly
 * with what each one means, how the trial and the billing go, and the button
 * that buys it. Opened only from a limit the owner reached or a Plus row they
 * tapped (src/utils/paywall.ts), never at sign-up or launch.
 * Prices and the trial are the store's (RevenueCat's offerings), or the list
 * prices when those can't load. Subscribe opens the store's sheet; the plan
 * changes only through the server's billing pipeline (docs/billing.md). MOCK
 * (development): Subscribe takes no payment.
 */
export default function PlusScreen() {
  const { reason: reasonParam } = useLocalSearchParams<{ reason?: string }>();
  const reason = LIMIT_NAMES.includes(reasonParam as LimitName) ? (reasonParam as LimitName) : null;
  const purchase = usePlusPurchase();

  // One Plus screen at a time, however many limits ask for it.
  useEffect(() => {
    setPaywallOpen(true);
    return () => setPaywallOpen(false);
  }, []);

  const { state } = purchase;
  return (
    <ScreenBackground>
      {state.step === "idle" || state.step === "submitting" ? (
        <Offer reason={reason} purchase={purchase} />
      ) : (
        <Outcome state={state} onRetry={purchase.dismiss} onCheckAgain={purchase.checkAgain} />
      )}
    </ScreenBackground>
  );
}

function Offer({ reason, purchase }: { reason: LimitName | null; purchase: ReturnType<typeof usePlusPurchase> }) {
  const t = useT();
  const copy = t.plus.paywall;
  const screen = t.plus.screen;
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const topInset = useTopInset();
  const { entitlement } = useEntitlement();
  const openWebsitePage = useOpenWebsitePage();
  const [period, setPeriod] = useState<BillingPeriod>("annual");
  const { prices } = usePlusOffer();

  // The trial the store would give (its intro offer), if the owner hasn't had one.
  const trialDays = (entitlement?.trialAvailable ?? true) ? prices.trialDays : null;
  const trial = period === "annual" && trialDays != null;
  const { annual, monthly } = prices;
  const submitting = purchase.state.step === "submitting";

  const ctaNote = trial
    ? screen.ctaNoteTrial(trialDays, annual)
    : period === "annual"
      ? screen.ctaNoteAnnual(annual)
      : screen.ctaNoteMonthly(monthly);
  const renewal = trial
    ? copy.renewalTrial(trialDays, annual)
    : period === "annual"
      ? copy.renewalAnnual(annual)
      : copy.renewalMonthly(monthly);

  return (
    <View className="flex-1" style={{ paddingTop: topInset }}>
      <View className="flex-row items-center justify-between px-4 pb-1 pt-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.close}
          onPress={close}
          className="h-11 w-11 items-center justify-center rounded-full border border-card-line bg-card active:opacity-70"
          style={shadows.card}
        >
          <Ionicons name="close" size={22} color={colors.textPrimary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.restore}
          onPress={() => void purchase.restore()}
          className="min-h-[44px] justify-center px-2 active:opacity-60"
        >
          <Text className="text-caption font-semibold text-primary">{screen.restore}</Text>
        </Pressable>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerClassName="px-5 pb-6"
        showsVerticalScrollIndicator={false}
      >
        <Hero reason={reason} />

        <SectionTitle>{screen.compareTitle}</SectionTitle>
        <Comparison />

        <SectionTitle>{copy.choosePlan}</SectionTitle>
        <View accessibilityRole="radiogroup" className="gap-3">
          <PlanCard
            selected={period === "annual"}
            onPress={() => setPeriod("annual")}
            ribbon={screen.bestValue}
            title={copy.annual}
            price={annual}
            per={screen.perYearShort}
            detail={screen.billedYearly(prices.annualPerMonth)}
            points={[
              ...(trialDays != null ? [{ icon: "gift-outline" as const, text: copy.freeTrial(trialDays), strong: true }] : []),
              ...(prices.savingsPercent > 0
                ? [{ icon: "tag-outline" as const, text: screen.saveLong(prices.savingsPercent) }]
                : []),
              { icon: "star-four-points-outline", text: screen.everythingInPlus },
            ]}
          />
          <PlanCard
            selected={period === "monthly"}
            onPress={() => setPeriod("monthly")}
            title={copy.monthly}
            price={monthly}
            per={screen.perMonthShort}
            detail={screen.billedMonthly}
            points={[
              { icon: "star-four-points-outline", text: screen.everythingInPlus },
              { icon: "calendar-refresh-outline", text: screen.noCommitment },
            ]}
          />
        </View>

        <SectionTitle>{trial ? screen.trialTitle : screen.payTitle}</SectionTitle>
        <Timeline period={period} trialDays={trial ? trialDays : null} prices={prices} />

        <View className="mt-4">
          <TipCard icon="heart-outline" title={copy.alwaysFreeTitle} body={copy.alwaysFreeBody} />
        </View>

        {/* Only a development build says the purchase is a test one. */}
        {__DEV__ && entitlement?.mock ? (
          <View className="mt-2.5">
            <TipCard icon="flask-outline" title={copy.mockTitle} body={copy.mockBody} />
          </View>
        ) : null}

        <Text className="mt-5 text-center text-[12px] leading-4 text-text-secondary">{renewal}</Text>
        <View className="mt-1 flex-row flex-wrap items-center justify-center">
          <LinkButton label={t.about.termsOfUse} onPress={() => openWebsitePage("terms")} />
          <Text importantForAccessibility="no" className="text-caption text-text-muted">
            ·
          </Text>
          <LinkButton label={t.about.privacyPolicy} onPress={() => openWebsitePage("privacy")} />
        </View>
      </ScrollView>

      {/* Always in reach: the button and what it costs. */}
      <View
        className="rounded-t-[28px] border-t border-card-line bg-card px-5 pt-4"
        style={[shadows.bottomBar, { paddingBottom: Math.max(insets.bottom, 12) + 4 }]}
      >
        <PrimaryButton
          label={submitting ? t.plus.flow.submitting : trial ? copy.startTrial : copy.subscribe}
          loading={submitting}
          onPress={() => void purchase.subscribe(period)}
        />
        <Text className="mt-2 text-center text-caption text-text-secondary">{ctaNote}</Text>
      </View>
    </View>
  );
}

/** The pack, the name, one line on what Plus is, and why the owner is here. */
function Hero({ reason }: { reason: LimitName | null }) {
  const t = useT();
  const screen = t.plus.screen;
  const { colors, shadows } = useTheme();
  const reasons = t.plus.paywall.reasons;
  const reasonText = !reason
    ? null
    : reason === "healthReportExport"
      ? reasons.healthReportExport()
      : reasons[reason](FREE[reason], PLUS[reason]);

  return (
    <View className="items-center pt-2">
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden className="flex-row items-end">
        {PACK.map((species, i) => {
          const middle = i === 2;
          const size = middle ? 84 : i === 1 || i === 3 ? 64 : 52;
          return (
            <View
              key={species}
              className="items-center justify-center rounded-full border-[3px] border-card bg-primary-wash"
              style={[shadows.card, { width: size, height: size, marginHorizontal: -7, zIndex: middle ? 3 : i === 1 || i === 3 ? 2 : 1 }]}
            >
              <PetTypeAvatar species={species} size={size - 8} />
            </View>
          );
        })}
      </View>
      <View className="mt-4 flex-row items-center gap-1.5 rounded-full bg-accent-tint px-3 py-1">
        <Ionicons name="sparkles" size={14} color={colors.accentText} />
        <Text className="text-[13px] font-bold text-accent-text">{t.plus.name}</Text>
      </View>
      <Text accessibilityRole="header" className="mt-3 text-center text-h1 font-bold text-text-primary">
        {screen.headline}
      </Text>
      <Text className="mt-2 text-center text-body text-text-secondary">{screen.intro}</Text>
      {reasonText ? (
        <View className="mt-4 w-full flex-row items-center gap-2.5 rounded-[18px] border border-tint-line bg-tint px-4 py-3">
          <MaterialCommunityIcons name="information-outline" size={20} color={colors.primary} />
          <Text className="flex-1 text-caption font-medium text-text-primary">{reasonText}</Text>
        </View>
      ) : null}
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="mb-3 mt-7 text-h3 font-bold text-text-primary">
      {children}
    </Text>
  );
}

type CompareValue = number | boolean;

/** Free and Plus, feature by feature, the Plus column lit up. */
function Comparison() {
  const t = useT();
  const screen = t.plus.screen;
  const { shadows } = useTheme();
  const rows: { icon: SheetIconName; label: string; free: CompareValue; plus: CompareValue }[] = [
    { icon: "paw", label: screen.compare.pets, free: FREE.pets, plus: PLUS.pets },
    { icon: "chat-processing-outline", label: screen.compare.assistant, free: FREE.assistantMessagesPerDay, plus: PLUS.assistantMessagesPerDay },
    { icon: "file-document-multiple-outline", label: screen.compare.documents, free: FREE.documentsPerPet, plus: PLUS.documentsPerPet },
    { icon: "text-box-search-outline", label: screen.compare.reads, free: FREE.documentReadsPerDay, plus: PLUS.documentReadsPerDay },
    { icon: "file-pdf-box", label: screen.compare.pdf, free: FREE.healthReportExport, plus: PLUS.healthReportExport },
    { icon: "bell-ring-outline", label: screen.compare.care, free: true, plus: true },
  ];
  const spoken = (v: CompareValue) => (typeof v === "number" ? String(v) : v ? screen.included : screen.notIncluded);

  return (
    <View className="overflow-hidden rounded-[22px] border border-card-line bg-card" style={shadows.card}>
      <View className="flex-row items-stretch">
        <View className="flex-1" />
        <View className="w-[64px] items-center justify-center py-3">
          <Text className="text-caption font-semibold text-text-secondary">{screen.free}</Text>
        </View>
        <View className="w-[72px] items-center justify-center bg-accent-tint py-3">
          <PlusBadge />
        </View>
      </View>
      {rows.map((row) => (
        <View
          key={row.label}
          accessible
          accessibilityLabel={screen.compareRow(row.label, spoken(row.free), spoken(row.plus))}
          className="flex-row items-stretch border-t border-card-line"
        >
          <CompareLabel icon={row.icon} label={row.label} />
          <View className="w-[64px] items-center justify-center py-3">
            <CompareCell value={row.free} />
          </View>
          <View className="w-[72px] items-center justify-center bg-accent-tint py-3">
            <CompareCell value={row.plus} plus />
          </View>
        </View>
      ))}
    </View>
  );
}

function CompareLabel({ icon, label }: { icon: SheetIconName; label: string }) {
  const { colors } = useTheme();
  return (
    <View className="flex-1 flex-row items-center py-3 pl-3.5 pr-2">
      <MaterialCommunityIcons name={icon} size={18} color={colors.primary} />
      <Text className="ml-2.5 flex-1 text-caption font-medium text-text-primary">{label}</Text>
    </View>
  );
}

function CompareCell({ value, plus = false }: { value: CompareValue; plus?: boolean }) {
  const { colors } = useTheme();
  if (typeof value === "number") {
    return (
      <Text
        className={`text-body ${plus ? "font-bold text-accent-text" : "font-semibold text-text-secondary"}`}
        style={{ direction: "ltr" }}
      >
        {value}
      </Text>
    );
  }
  return value ? (
    <Ionicons name="checkmark-circle" size={22} color={plus ? colors.accentText : colors.success} />
  ) : (
    <Ionicons name="remove" size={20} color={colors.textMuted} />
  );
}

/** One plan as a big radio card: its price, what that means, and what it includes. */
function PlanCard({
  selected,
  onPress,
  ribbon,
  title,
  price,
  per,
  detail,
  points,
}: {
  selected: boolean;
  onPress: () => void;
  ribbon?: string;
  title: string;
  price: string;
  per: string;
  detail: string;
  points: { icon: SheetIconName; text: string; strong?: boolean }[];
}) {
  const { colors, shadows } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[ribbon, title, price, per, detail, ...points.map((p) => p.text)].filter(Boolean).join(", ")}
      onPress={onPress}
      className={`overflow-hidden rounded-[22px] border-2 bg-card active:opacity-90 ${
        selected ? "border-primary" : "border-card-line"
      }`}
      style={shadows.card}
    >
      {ribbon ? (
        <View className={`flex-row items-center justify-center gap-1.5 py-1.5 ${selected ? "bg-primary" : "bg-accent-tint"}`}>
          <Ionicons name="sparkles" size={12} color={selected ? colors.onPrimary : colors.accentText} />
          <Text className={`text-[12px] font-bold uppercase tracking-wide ${selected ? "text-on-primary" : "text-accent-text"}`}>
            {ribbon}
          </Text>
        </View>
      ) : null}
      <View className="p-4">
        <View className="flex-row items-start">
          <View className="flex-1">
            <Text className="text-h3 font-bold text-text-primary">{title}</Text>
            <View className="mt-1 flex-row flex-wrap items-baseline gap-x-1.5">
              <Text className="text-[26px] font-bold leading-8 text-text-primary">{price}</Text>
              <Text className="text-caption text-text-secondary">{per}</Text>
            </View>
            <Text className="mt-0.5 text-caption text-text-secondary">{detail}</Text>
          </View>
          <Ionicons
            name={selected ? "checkmark-circle" : "ellipse-outline"}
            size={26}
            color={selected ? colors.primary : colors.textMuted}
          />
        </View>
        <View className="mt-3 gap-2 border-t border-card-line pt-3">
          {points.map((point) => (
            <View key={point.text} className="flex-row items-center gap-2.5">
              <View className="h-7 w-7 items-center justify-center rounded-full bg-tint">
                <MaterialCommunityIcons name={point.icon} size={15} color={colors.primary} />
              </View>
              <Text className={`flex-1 text-caption ${point.strong ? "font-bold text-text-primary" : "text-text-primary"}`}>
                {point.text}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </Pressable>
  );
}

/** What happens when: the trial's days, or what's paid and when it renews. */
function Timeline({
  period,
  trialDays,
  prices,
}: {
  period: BillingPeriod;
  /** The trial's length when the plan starts with one, else null. */
  trialDays: number | null;
  prices: PlusPriceView;
}) {
  const t = useT();
  const screen = t.plus.screen;
  const { shadows } = useTheme();
  const price = prices[period];
  // The day the trial would end, from when the page opens.
  const [opened] = useState(() => Date.now());
  const trialEnd = new Date(opened + (trialDays ?? 0) * DAY_MS);
  const steps: { icon: SheetIconName; when: string; title: string; body: string }[] = trialDays != null
    ? [
        { icon: "lock-open-variant-outline", when: screen.today, title: screen.trialToday, body: screen.trialTodayBody },
        {
          icon: "calendar-clock",
          when: t.dates.dayMonth(trialEnd, true),
          title: screen.trialEnds,
          body: screen.trialEndsBody(price),
        },
        { icon: "hand-wave-outline", when: screen.anytime, title: screen.cancelTitle, body: screen.cancelBody },
      ]
    : [
        { icon: "lock-open-variant-outline", when: screen.today, title: screen.payToday(price), body: screen.payTodayBody },
        {
          icon: "calendar-refresh-outline",
          when: period === "annual" ? screen.everyYear : screen.everyMonth,
          title: price,
          body: screen.renewsBody(price),
        },
        { icon: "hand-wave-outline", when: screen.anytime, title: screen.cancelTitle, body: screen.cancelBody },
      ];

  return (
    <View className="rounded-[22px] border border-card-line bg-card px-4 py-4" style={shadows.card}>
      {steps.map((step, i) => (
        <TimelineStep key={step.when + step.title} {...step} first={i === 0} last={i === steps.length - 1} />
      ))}
    </View>
  );
}

function TimelineStep({
  icon,
  when,
  title,
  body,
  first,
  last,
}: {
  icon: SheetIconName;
  when: string;
  title: string;
  body: string;
  first: boolean;
  last: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityLabel={`${when}. ${title}. ${body}`} className="flex-row">
      <View className="w-9 items-center">
        <View className={`h-9 w-9 items-center justify-center rounded-full ${first ? "bg-primary" : "bg-tint"}`}>
          <MaterialCommunityIcons name={icon} size={18} color={first ? colors.onPrimary : colors.primary} />
        </View>
        {!last && <View className="my-1 w-0.5 flex-1 rounded-full bg-tint-line" />}
      </View>
      <View className={`ml-3 flex-1 ${last ? "" : "pb-4"}`}>
        <Text className="text-[12px] font-semibold uppercase tracking-wide text-primary">{when}</Text>
        <Text className="text-body font-bold text-text-primary">{title}</Text>
        <Text className="text-caption text-text-secondary">{body}</Text>
      </View>
    </View>
  );
}

function LinkButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-[44px] justify-center px-2 active:opacity-60"
    >
      <Text className="text-caption font-semibold text-primary">{label}</Text>
    </Pressable>
  );
}

/** After the button: activating, done (with confetti), slow or not done, each with its way on. */
function Outcome({
  state,
  onRetry,
  onCheckAgain,
}: {
  state: Exclude<PurchaseState, { step: "idle" } | { step: "submitting" }>;
  onRetry: () => void;
  onCheckAgain: () => void;
}) {
  const t = useT();
  const flow = t.plus.flow;
  const insets = useSafeAreaInsets();
  const topInset = useTopInset();
  const { width } = useWindowDimensions();

  let body: React.ReactNode;
  let footer: React.ReactNode = null;
  let celebrate = false;
  if (state.step === "activating") {
    body = <PlusFlowStatus tone="working" title={flow.activatingTitle} body={flow.activatingBody} />;
  } else if (state.step === "done") {
    const done = doneCopy(t, state.change, state.entitlement);
    celebrate = done.plus && state.change === "subscribe";
    body = (
      <>
        {celebrate ? <Hero reason={null} /> : null}
        <PlusFlowStatus tone={done.plus ? "success" : "waiting"} title={done.title} body={done.body} />
      </>
    );
    footer = <PrimaryButton label={flow.continue} className="flex-1" onPress={close} />;
  } else if (state.step === "slow") {
    body = <PlusFlowStatus tone="waiting" title={flow.slowTitle} body={flow.slowBody} />;
    footer = (
      <>
        <SecondaryButton label={t.common.close} className="flex-1" onPress={close} />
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
        <SecondaryButton label={t.common.close} className="flex-1" onPress={close} />
        <PrimaryButton label={t.common.tryAgain} className="flex-1" onPress={onRetry} />
      </>
    );
  }

  return (
    <View className="flex-1" style={{ paddingTop: topInset }}>
      <View className="flex-1 justify-center px-5">{body}</View>
      {footer ? (
        <View className="flex-row gap-2.5 px-5 pt-3" style={{ paddingBottom: Math.max(insets.bottom, 12) + 4 }}>
          {footer}
        </View>
      ) : null}
      {celebrate && <Confetti originX={width / 2} originY={topInset + 160} radius={42} delay={150} />}
    </View>
  );
}

function doneCopy(t: Messages, change: string, view: EntitlementView): { plus: boolean; title: string; body: string } {
  const flow = t.plus.flow;
  const plus = view.plan === "plus";
  if (change === "restore") {
    return { plus, title: flow.restoreTitle, body: plus ? flow.restoredPlus(dateOf(t, view.accessEndsAt)) : flow.restoredNone };
  }
  return {
    plus,
    title: flow.welcomeTitle,
    body: view.status === "trialing" ? flow.welcomeTrial(dateOf(t, view.trialEndsAt)) : flow.welcome(dateOf(t, view.accessEndsAt)),
  };
}
