import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { BackHandler, Pressable, ScrollView, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { initialWindowMetrics, useSafeAreaInsets } from "react-native-safe-area-context";
import { AppImage } from "@/components/AppImage";
import { Confetti } from "@/components/Confetti";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ScreenBackground } from "@/components/ScreenBackground";
import { Text } from "@/components/Text";
import { PlusFlowStatus } from "@/components/plus/PlusFlowStatus";
import { SecondaryButton, type SheetIconName } from "@/components/sheet";
import { useEntitlement } from "@/hooks/use-entitlement";
import { useOpenWebsitePage } from "@/hooks/use-open-website";
import { usePlusOffer } from "@/hooks/use-plus-offer";
import { usePlusPurchase, type PurchaseState } from "@/hooks/use-plus-purchase";
import { useT, type Messages } from "@/i18n";
import { BACK_CHEVRON } from "@/i18n/direction";
import { PLAN_LIMITS, type BillingPeriod, type LimitName } from "@/server/plan/limits";
import type { EntitlementView } from "@/server/plan/types";
import { ON_PHOTO, useTheme, withAlpha } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";
import type { AppImageName } from "@/utils/app-images";
import { setPaywallOpen } from "@/utils/paywall";
import type { PlusPriceView } from "@/utils/plus-prices";

const FREE = PLAN_LIMITS.free;
const PLUS = PLAN_LIMITS.plus;
const LIMIT_NAMES: LimitName[] = ["pets", "assistantMessagesPerDay", "documentsPerPet", "documentReadsPerDay", "healthReportExport"];
const DAY_MS = 24 * 60 * 60 * 1000;

/** How far the photo runs under the page before it has faded into it. */
const FEATHER = 96;
/** The photo never gets smaller than this, however tall the page is. */
const MIN_PHOTO = 120;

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
 * PETTO Plus, in two screens that each fit without scrolling: why Plus (what
 * it adds, the trial), then the plan and how paying works, with the button
 * that buys it. Opened only from a limit the owner reached or a Plus row they
 * tapped (src/utils/paywall.ts), never at sign-up or launch.
 * Prices and the trial are the store's (RevenueCat's offerings), or the list
 * prices when those can't load. Subscribe opens the store's sheet; the plan
 * changes only through the server's billing pipeline (docs/billing.md). MOCK
 * (development): Subscribe takes no payment.
 */
export default function PlusScreen() {
  const { reason: reasonParam, step: stepParam } = useLocalSearchParams<{ reason?: string; step?: string }>();
  const reason = LIMIT_NAMES.includes(reasonParam as LimitName) ? (reasonParam as LimitName) : null;
  const purchase = usePlusPurchase();

  // One Plus screen at a time, however many limits ask for it.
  useEffect(() => {
    setPaywallOpen(true);
    return () => setPaywallOpen(false);
  }, []);

  const { state } = purchase;
  return (
    // The photos span the window; the offer keeps to the column.
    <ScreenBackground fullWidth>
      {state.step === "idle" || state.step === "submitting" ? (
        // A new link to this page (e.g. ?step=plans) starts it again on that screen.
        <Offer key={stepParam ?? "why"} reason={reason} purchase={purchase} initialStep={stepParam === "plans" ? "plans" : "why"} />
      ) : (
        <Outcome state={state} onRetry={purchase.dismiss} onCheckAgain={purchase.checkAgain} />
      )}
    </ScreenBackground>
  );
}

type OfferStep = "why" | "plans";

function Offer({
  reason,
  purchase,
  initialStep,
}: {
  reason: LimitName | null;
  purchase: ReturnType<typeof usePlusPurchase>;
  /** "plans" skips the first screen, e.g. for an owner subscribing again. */
  initialStep: OfferStep;
}) {
  const [step, setStep] = useState<OfferStep>(initialStep);
  const [period, setPeriod] = useState<BillingPeriod>("annual");
  const { entitlement } = useEntitlement();
  const { prices } = usePlusOffer();
  // The trial the store would give (its intro offer), if the owner hasn't had one.
  const trialDays = (entitlement?.trialAvailable ?? true) ? prices.trialDays : null;

  // Android's back button goes back to the first screen before it closes Plus.
  useEffect(() => {
    if (step !== "plans") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setStep("why");
      return true;
    });
    return () => sub.remove();
  }, [step]);

  return step === "why" ? (
    <WhyPlus key="why" reason={reason} trialDays={trialDays} onContinue={() => setStep("plans")} onRestore={purchase.restore} />
  ) : (
    <ChoosePlan
      key="plans"
      purchase={purchase}
      prices={prices}
      period={period}
      onPeriod={setPeriod}
      trialDays={trialDays}
      onBack={() => setStep("why")}
    />
  );
}

/**
 * One screen of the offer: a photo across the top that fades into the page,
 * buttons floating on it, and the content below. The photo takes whatever
 * room the content leaves, so the page doesn't scroll; on a very small phone
 * it can, rather than cut anything off.
 */
function PhotoPage({
  image,
  focus,
  topLeft,
  topRight,
  children,
}: {
  image: AppImageName;
  /** Where the photo's subject sits, from its top: what stays in view as it's cropped. */
  focus: `${number}%`;
  topLeft: ReactNode;
  topRight?: ReactNode;
  children: ReactNode;
}) {
  const { colors, isDark } = useTheme();
  const topInset = useTopInset();
  const insets = useSafeAreaInsets();
  const bg = colors.backgroundWarm;

  return (
    <Animated.View entering={FadeIn.duration(220)} className="flex-1">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1 }}
        bounces={false}
        alwaysBounceVertical={false}
        showsVerticalScrollIndicator={false}
      >
        <View className="flex-1" style={{ minHeight: MIN_PHOTO + topInset }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <AppImage
            name={image}
            contentFit="cover"
            contentPosition={{ top: focus, left: "50%" }}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: -FEATHER }}
          />
          {/* The status bar stays readable over the photo; dark mode also dims the photo. */}
          <View
            pointerEvents="none"
            className="absolute inset-0"
            style={{
              bottom: -FEATHER,
              experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(bg, isDark ? 0.75 : 0.45)} 0%, ${withAlpha(bg, 0)} ${topInset + 70}px${isDark ? `, ${withAlpha(bg, 0.25)} 100%` : ""})`,
            }}
          />
        </View>

        <View className="bg-background-warm px-5" style={{ paddingBottom: Math.max(insets.bottom, 12) + 4 }}>
          {/* Where the photo melts into the page. */}
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: -FEATHER,
              left: 0,
              right: 0,
              height: FEATHER,
              experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(bg, 0)} 0%, ${withAlpha(bg, 0.85)} 65%, ${bg} 100%)`,
            }}
          />
          <View className={CONTENT_COLUMN}>{children}</View>
        </View>
      </ScrollView>

      <View className="absolute left-0 right-0 flex-row items-center justify-between px-4" style={{ top: topInset + 6 }}>
        {topLeft}
        {topRight ?? <View />}
      </View>
    </Animated.View>
  );
}

/** A round button floating on the photo: the same in both schemes, like the photo. */
function PhotoButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="h-11 w-11 items-center justify-center rounded-full active:opacity-70"
      style={{ backgroundColor: ON_PHOTO.glass }}
    >
      <Ionicons name={icon} size={22} color={ON_PHOTO.text} />
    </Pressable>
  );
}

function PhotoTextButton({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      className="min-h-[44px] justify-center rounded-full px-4 active:opacity-70"
      style={{ backgroundColor: ON_PHOTO.glass }}
    >
      <Text className="text-caption font-semibold" style={{ color: ON_PHOTO.text }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Two dots: which of the offer's two screens this is. */
function StepDots({ current }: { current: 1 | 2 }) {
  const t = useT();
  return (
    <View accessible accessibilityLabel={t.plus.screen.stepOf(current, 2)} className="flex-row items-center justify-center gap-1.5">
      {[1, 2].map((n) => (
        <View key={n} className={`h-1.5 rounded-full ${n === current ? "w-5 bg-primary" : "w-1.5 bg-tint-line"}`} />
      ))}
    </View>
  );
}

/** The first screen: the pack, the logo, what Plus adds and why the owner is here. */
function WhyPlus({
  reason,
  trialDays,
  onContinue,
  onRestore,
}: {
  reason: LimitName | null;
  trialDays: number | null;
  onContinue: () => void;
  onRestore: () => void;
}) {
  const t = useT();
  const copy = t.plus.paywall;
  const screen = t.plus.screen;
  const { colors, shadows } = useTheme();
  const reasonText = !reason
    ? null
    : reason === "healthReportExport"
      ? copy.reasons.healthReportExport()
      : copy.reasons[reason](FREE[reason], PLUS[reason]);

  return (
    <PhotoPage
      image="petto-plus-main-bg-img"
      focus="52%"
      topLeft={<PhotoButton icon="close" label={copy.close} onPress={close} />}
      topRight={<PhotoTextButton label={screen.restore} accessibilityLabel={copy.restore} onPress={onRestore} />}
    >
      <View className="items-center" style={{ marginTop: -84 }}>
        <View className="rounded-[22px]" style={shadows.hero}>
          <AppImage name="logo-petto-plus" accessible accessibilityLabel={t.plus.name} className="h-[76px] w-[76px]" contentFit="contain" />
        </View>
        {trialDays != null ? (
          <View className="mt-2.5 flex-row items-center gap-1.5 rounded-full bg-accent-tint px-3 py-1">
            <Ionicons name="gift-outline" size={13} color={colors.accentText} />
            <Text className="text-[12px] font-bold uppercase tracking-wide text-accent-text">{copy.freeTrial(trialDays)}</Text>
          </View>
        ) : null}
        <Text accessibilityRole="header" className="mt-2 text-center text-h1 font-bold text-text-primary" maxFontSizeMultiplier={1.2}>
          {screen.headline}
        </Text>
      </View>

      {reasonText ? (
        <View className="mt-3 flex-row items-center gap-2.5 rounded-[16px] border border-tint-line bg-tint px-3.5 py-2.5">
          <MaterialCommunityIcons name="information-outline" size={18} color={colors.primary} />
          <Text className="flex-1 text-caption font-medium text-text-primary">{reasonText}</Text>
        </View>
      ) : null}

      <CompareTable />

      <View className="mt-3">
        <StepDots current={1} />
      </View>
      <PrimaryButton label={t.plus.flow.continue} className="mt-2.5" onPress={onContinue} />
    </PhotoPage>
  );
}

/** How wide each plan's column is in the comparison. */
const PLAN_COLUMN = "w-[64px]";

/**
 * Free and Plus side by side: a short label per row, then a number or a tick
 * in each plan's column. The Plus column is tinted so it reads as the one to have.
 */
function CompareTable() {
  const t = useT();
  const screen = t.plus.screen;
  const { colors, shadows } = useTheme();
  const rows: { icon: SheetIconName; label: string; free: number | boolean; plus: number | boolean }[] = [
    { icon: "paw", label: screen.compare.pets, free: FREE.pets, plus: PLUS.pets },
    { icon: "chat-processing-outline", label: screen.compare.assistant, free: FREE.assistantMessagesPerDay, plus: PLUS.assistantMessagesPerDay },
    { icon: "file-document-multiple-outline", label: screen.compare.documents, free: FREE.documentsPerPet, plus: PLUS.documentsPerPet },
    { icon: "file-pdf-box", label: screen.compare.pdf, free: FREE.healthReportExport, plus: PLUS.healthReportExport },
    // Never limited: here so the owner sees the free plan keeps caring for their pet.
    { icon: "bell-ring-outline", label: screen.compare.care, free: true, plus: true },
  ];
  const spoken = (value: number | boolean) =>
    typeof value === "number" ? String(value) : value ? screen.included : screen.notIncluded;

  const cell = (value: number | boolean, plus: boolean) => (
    <View className={`${PLAN_COLUMN} items-center`}>
      {typeof value === "number" ? (
        <Text className={`text-[17px] font-bold ${plus ? "text-primary" : "text-text-secondary"}`} maxFontSizeMultiplier={1.2}>
          {value}
        </Text>
      ) : value ? (
        <Ionicons name="checkmark-circle" size={20} color={plus ? colors.primary : colors.success} />
      ) : (
        <Ionicons name="close" size={18} color={colors.textMuted} />
      )}
    </View>
  );

  return (
    <View className="mt-3 overflow-hidden rounded-[22px] border border-card-line bg-card pl-4" style={shadows.card}>
      {/* The Plus column's tint, behind its header and every row. */}
      <View pointerEvents="none" className={`absolute bottom-0 right-0 top-0 bg-tint ${PLAN_COLUMN}`} />

      <View className="flex-row items-center py-2" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View className="flex-1" />
        <Text className={`${PLAN_COLUMN} text-center text-caption font-semibold text-text-secondary`}>{screen.free}</Text>
        <View className={`${PLAN_COLUMN} flex-row items-center justify-center gap-1`}>
          <Ionicons name="sparkles" size={12} color={colors.primary} />
          <Text className="text-caption font-bold text-primary">{screen.plus}</Text>
        </View>
      </View>

      {rows.map((row) => (
        <View
          key={row.label}
          accessible
          accessibilityLabel={screen.compareRow(row.label, spoken(row.free), spoken(row.plus))}
          className="min-h-[40px] flex-row items-center border-t border-card-line"
        >
          <MaterialCommunityIcons name={row.icon} size={18} color={colors.accentText} />
          <Text numberOfLines={1} className="ms-2.5 flex-1 text-body font-medium text-text-primary" maxFontSizeMultiplier={1.2}>
            {row.label}
          </Text>
          {cell(row.free, false)}
          {cell(row.plus, true)}
        </View>
      ))}
    </View>
  );
}

/** The second screen: how the trial (or paying) goes, the two plans, and the button that buys. */
function ChoosePlan({
  purchase,
  prices,
  period,
  onPeriod,
  trialDays,
  onBack,
}: {
  purchase: ReturnType<typeof usePlusPurchase>;
  prices: PlusPriceView;
  period: BillingPeriod;
  onPeriod: (period: BillingPeriod) => void;
  trialDays: number | null;
  onBack: () => void;
}) {
  const t = useT();
  const copy = t.plus.paywall;
  const screen = t.plus.screen;
  const { entitlement } = useEntitlement();
  const openWebsitePage = useOpenWebsitePage();
  const trial = period === "annual" && trialDays != null;
  const { annual, monthly } = prices;
  const submitting = purchase.state.step === "submitting";
  const PERIODS: BillingPeriod[] = ["annual", "monthly"];
  const active = PERIODS.indexOf(period);

  // Each plan's wording, so both can be laid out and the page keeps one size.
  const trialFor = (p: BillingPeriod) => (p === "annual" ? trialDays : null);
  const renewalFor = (p: BillingPeriod) => {
    const days = trialFor(p);
    return days != null ? copy.renewalTrial(days, annual) : p === "annual" ? copy.renewalAnnual(annual) : copy.renewalMonthly(monthly);
  };

  return (
    <PhotoPage
      image="petto-plus-bg-img"
      focus="62%"
      topLeft={<PhotoButton icon={BACK_CHEVRON} label={t.common.back} onPress={onBack} />}
      topRight={<PhotoButton icon="close" label={copy.close} onPress={close} />}
    >
      <SameHeight
        active={active}
        variants={PERIODS.map((p) => (
          <View key={p}>
            <Text accessibilityRole="header" className="text-h2 font-bold text-text-primary" maxFontSizeMultiplier={1.2}>
              {trialFor(p) != null ? screen.trialTitle : screen.payTitle}
            </Text>
            <Timeline period={p} trialDays={trialFor(p)} prices={prices} />
          </View>
        ))}
      />

      <View accessibilityRole="radiogroup" className="mt-5 gap-3.5">
        <PlanOption
          selected={period === "annual"}
          onPress={() => onPeriod("annual")}
          badge={trialDays != null ? copy.freeTrial(trialDays) : screen.bestValue}
          title={copy.annual}
          detail={copy.perMonth(prices.annualPerMonth)}
          save={prices.savingsPercent > 0 ? copy.save(prices.savingsPercent) : null}
          price={annual}
          per={screen.perYearShort}
        />
        <PlanOption
          selected={period === "monthly"}
          onPress={() => onPeriod("monthly")}
          title={copy.monthly}
          detail={screen.billedMonthly}
          price={monthly}
          per={screen.perMonthShort}
        />
      </View>

      {/* Only a development build says the purchase is a test one. */}
      {__DEV__ && entitlement?.mock ? (
        <Text className="mt-3 text-center text-[12px] text-text-secondary">{copy.mockBody}</Text>
      ) : null}

      <View className="mt-4">
        <StepDots current={2} />
      </View>
      <PrimaryButton
        label={submitting ? t.plus.flow.submitting : trial ? copy.startTrial : copy.subscribe}
        loading={submitting}
        className="mt-3"
        onPress={() => void purchase.subscribe(period)}
      />
      <SameHeight
        active={active}
        variants={PERIODS.map((p) => (
          <Text key={p} className="mt-2 text-center text-[12px] leading-4 text-text-secondary">
            {renewalFor(p)}
          </Text>
        ))}
      />
      <View className="flex-row flex-wrap items-center justify-center">
        <LinkButton label={t.about.termsOfUse} onPress={() => openWebsitePage("terms")} />
        <Dot />
        <LinkButton label={t.about.privacyPolicy} onPress={() => openWebsitePage("privacy")} />
        <Dot />
        <LinkButton label={screen.restore} accessibilityLabel={copy.restore} onPress={() => void purchase.restore()} />
      </View>
    </PhotoPage>
  );
}

/**
 * Shows one of its variants, sized to the tallest of them: the others are laid
 * out unseen, so switching between them never changes the page's size.
 */
function SameHeight({ active, variants }: { active: number; variants: ReactNode[] }) {
  const [heights, setHeights] = useState<number[]>([]);
  return (
    <View style={{ minHeight: Math.max(0, ...heights.filter(Boolean)) }}>
      {variants.map((variant, i) => {
        const shown = i === active;
        return (
          <View
            key={i}
            onLayout={(e) => {
              const h = e.nativeEvent.layout.height;
              setHeights((prev) => (prev[i] === h ? prev : Object.assign([...prev], { [i]: h })));
            }}
            pointerEvents={shown ? "auto" : "none"}
            accessibilityElementsHidden={!shown}
            importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
            style={shown ? undefined : { position: "absolute", top: 0, left: 0, right: 0, opacity: 0 }}
          >
            {variant}
          </View>
        );
      })}
    </View>
  );
}

function Dot() {
  return (
    <Text importantForAccessibility="no" className="text-caption text-text-muted">
      ·
    </Text>
  );
}

/** One plan as a compact radio row: its name, what it works out to, its price. */
function PlanOption({
  selected,
  onPress,
  badge,
  title,
  detail,
  save,
  price,
  per,
}: {
  selected: boolean;
  onPress: () => void;
  badge?: string;
  title: string;
  detail: string;
  save?: string | null;
  price: string;
  per: string;
}) {
  const { colors, shadows } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[badge, title, price, per, detail, save].filter(Boolean).join(", ")}
      onPress={onPress}
      className={`rounded-[20px] border-2 bg-card px-4 py-3 active:opacity-90 ${selected ? "border-primary" : "border-card-line"}`}
      style={shadows.card}
    >
      {badge ? (
        <View className={`absolute -top-3 right-4 flex-row items-center gap-1 rounded-full px-2.5 py-0.5 ${selected ? "bg-primary" : "bg-accent-tint"}`}>
          <Ionicons name="sparkles" size={10} color={selected ? colors.onPrimary : colors.accentText} />
          <Text className={`text-[11px] font-bold ${selected ? "text-on-primary" : "text-accent-text"}`}>{badge}</Text>
        </View>
      ) : null}
      <View className="flex-row items-center">
        <Ionicons name={selected ? "checkmark-circle" : "ellipse-outline"} size={24} color={selected ? colors.primary : colors.textMuted} />
        <View className="ml-3 flex-1">
          <Text className="text-body font-bold text-text-primary">{title}</Text>
          <View className="mt-0.5 flex-row flex-wrap items-center gap-x-2 gap-y-1">
            <Text className="text-[12px] leading-[16px] text-text-secondary">{detail}</Text>
            {save ? (
              <View className="rounded-full bg-success-light px-2 py-0.5">
                <Text className="text-[11px] font-bold text-success">{save}</Text>
              </View>
            ) : null}
          </View>
        </View>
        <View className="ml-2 items-end">
          <Text className="text-[18px] font-bold leading-6 text-text-primary">{price}</Text>
          <Text className="text-[12px] leading-[16px] text-text-secondary">{per}</Text>
        </View>
      </View>
    </Pressable>
  );
}

/** What happens when, in three short steps: the trial's days, or what's paid and when it renews. */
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
  const price = prices[period];
  // The day the trial would end, from when the page opens.
  const [opened] = useState(() => Date.now());
  const trialEnd = new Date(opened + (trialDays ?? 0) * DAY_MS);
  const steps: { icon: SheetIconName; when: string; title: string; body: string }[] =
    trialDays != null
      ? [
          { icon: "lock-open-variant-outline", when: screen.today, title: screen.trialToday, body: screen.trialTodayBody },
          { icon: "calendar-clock", when: t.dates.dayMonth(trialEnd, true), title: screen.trialEnds, body: screen.trialEndsBody(price) },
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
    <View className="mt-3">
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
      <View className="w-8 items-center">
        <View className={`h-8 w-8 items-center justify-center rounded-full ${first ? "bg-primary" : "border border-tint-line bg-card"}`}>
          <MaterialCommunityIcons name={icon} size={16} color={first ? colors.onPrimary : colors.primary} />
        </View>
        {!last && <View className="my-0.5 w-0.5 flex-1 rounded-full bg-tint-line" />}
      </View>
      <View className={`ml-3 flex-1 ${last ? "" : "pb-2.5"}`}>
        <Text className="text-body font-bold text-text-primary">
          {title}
          <Text className="text-[12px] font-semibold text-primary">{`  ${when}`}</Text>
        </Text>
        <Text numberOfLines={2} className="text-[12px] leading-[16px] text-text-secondary">
          {body}
        </Text>
      </View>
    </View>
  );
}

function LinkButton({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel?: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      className="min-h-[44px] justify-center px-2 active:opacity-60"
    >
      <Text className="text-caption font-semibold text-primary">{label}</Text>
    </Pressable>
  );
}

/** After the button: activating, done (Plus starting gets its own welcome), slow or not done, each with its way on. */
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

  if (state.step === "done" && state.change === "subscribe" && state.entitlement.plan === "plus") {
    return <WelcomeToPlus view={state.entitlement} />;
  }

  let body: ReactNode;
  let footer: ReactNode = null;
  if (state.step === "activating") {
    body = <PlusFlowStatus tone="working" title={flow.activatingTitle} body={flow.activatingBody} />;
  } else if (state.step === "done") {
    const done = doneCopy(t, state.change, state.entitlement);
    body = <PlusFlowStatus tone={done.plus ? "success" : "waiting"} title={done.title} body={done.body} />;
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
      <View className={`flex-1 justify-center px-5 ${CONTENT_COLUMN}`}>{body}</View>
      {footer ? (
        <View className={`flex-row gap-2.5 px-5 pt-3 ${CONTENT_COLUMN}`} style={{ paddingBottom: Math.max(insets.bottom, 12) + 4 }}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}

/** Where the welcome photo's empty glowing tile is, in its own pixels: the logo lands on it. */
const WELCOME_PHOTO = { width: 852, height: 1846, tile: { x: 316, y: 749, size: 225 } };

/**
 * Plus has just started: the PETTO Plus logo lands on the glowing tile at the
 * heart of the welcome photo, ringed by the care icons, with confetti; below,
 * the welcome and the trial or renewal date.
 */
function WelcomeToPlus({ view }: { view: EntitlementView }) {
  const t = useT();
  const flow = t.plus.flow;
  const { colors, isDark, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const done = doneCopy(t, "subscribe", view);
  const bg = colors.backgroundWarm;

  // The photo covers the screen from its centre, so the tile's place follows from the scale.
  const tile = box
    ? (() => {
        const scale = Math.max(box.width / WELCOME_PHOTO.width, box.height / WELCOME_PHOTO.height);
        const left = (box.width - WELCOME_PHOTO.width * scale) / 2 + WELCOME_PHOTO.tile.x * scale;
        const top = (box.height - WELCOME_PHOTO.height * scale) / 2 + WELCOME_PHOTO.tile.y * scale;
        // A little smaller than the tile, centred on it, so the tile's glow shows around it.
        const full = WELCOME_PHOTO.tile.size * scale;
        const size = full * 0.84;
        return { left: left + (full - size) / 2, top: top + (full - size) / 2, size };
      })()
    : null;

  return (
    <View className="flex-1" onLayout={(e) => setBox(e.nativeEvent.layout)}>
      <AppImage
        name="wlc-pluse-bg-img"
        contentFit="cover"
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      />
      {/* The status bar stays readable; the lower part fades into the page for the text. */}
      <View
        pointerEvents="none"
        className="absolute inset-0"
        style={{
          experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(bg, isDark ? 0.7 : 0.35)} 0%, ${withAlpha(bg, isDark ? 0.2 : 0)} 12%, ${withAlpha(bg, isDark ? 0.2 : 0)} 52%, ${withAlpha(bg, 0.92)} 68%, ${bg} 80%)`,
        }}
      />

      {tile ? (
        <View
          className="rounded-[32px]"
          style={[shadows.hero, { position: "absolute", left: tile.left, top: tile.top, width: tile.size, height: tile.size }]}
        >
          <AppImage name="logo-petto-plus" accessible accessibilityLabel={t.plus.name} className="h-full w-full" contentFit="contain" />
        </View>
      ) : null}

      <View className="flex-1" />
      <View className={`px-6 ${CONTENT_COLUMN}`} style={{ paddingBottom: Math.max(insets.bottom, 12) + 4 }}>
        <Text accessibilityRole="header" className="text-center text-h1 font-bold text-text-primary" maxFontSizeMultiplier={1.2}>
          {done.title}
        </Text>
        <Text className="mt-2 text-center text-body text-text-secondary" maxFontSizeMultiplier={1.3}>
          {done.body}
        </Text>
        <PrimaryButton label={flow.continue} className="mt-6" onPress={close} />
      </View>

      {tile && box ? (
        <Confetti originX={tile.left + tile.size / 2} originY={tile.top + tile.size / 2} radius={tile.size / 2} delay={450} />
      ) : null}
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
