import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { PetTypeAvatar } from "@/components/PetPhoto";
import { ReportIssueSheet } from "@/components/ReportIssueSheet";
import { PlusAvatarBadge } from "@/components/plus/PlusAvatarBadge";
import { PlusMenuRow } from "@/components/plus/PlusMenuRow";
import { pickActivePet, useActivePet } from "@/hooks/use-active-pet";
import { useApi } from "@/hooks/use-api";
import { useOpenWebsitePage, type WebsitePage } from "@/hooks/use-open-website";
import { useUnreadNotificationCount } from "@/hooks/use-notifications";
import { usePets, type Pet } from "@/hooks/use-pets";
import { unregisterDevice } from "@/hooks/use-push-notifications";
import { getT, useT, type Messages } from "@/i18n";
import { FORWARD_CHEVRON, IS_RTL, READING_DIRECTION } from "@/i18n/direction";
import { getPetImageUrl, getUserImageUrl } from "@/utils/imagekit";
import { formatPetDetails } from "@/utils/pet-details";
import { rateApp } from "@/utils/rate-app";
import { useTheme, type ThemeColors } from "@/theme";
import { useAuth, useUser } from "@clerk/expo";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import type { Icon } from "phosphor-react-native";
// One file per icon, so the bundle carries only these and not the whole set.
import { BellIcon } from "phosphor-react-native/src/icons/Bell";
import { EnvelopeSimpleIcon } from "phosphor-react-native/src/icons/EnvelopeSimple";
import { FlagIcon } from "phosphor-react-native/src/icons/Flag";
import { GearSixIcon } from "phosphor-react-native/src/icons/GearSix";
import { HeartbeatIcon } from "phosphor-react-native/src/icons/Heartbeat";
import { InfoIcon } from "phosphor-react-native/src/icons/Info";
import { PawPrintIcon } from "phosphor-react-native/src/icons/PawPrint";
import { QuestionIcon } from "phosphor-react-native/src/icons/Question";
import { ShieldCheckIcon } from "phosphor-react-native/src/icons/ShieldCheck";
import { SignOutIcon } from "phosphor-react-native/src/icons/SignOut";
import { StarIcon } from "phosphor-react-native/src/icons/Star";
import { UserCircleIcon } from "phosphor-react-native/src/icons/UserCircle";
import { router, type Href } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Alert,
  BackHandler,
  Dimensions,
  Image,
  Pressable,
  ScrollView,
  View,
} from "react-native";
import { Text } from "@/components/Text";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { displayNameOf } from "@/utils/user-name";
import { requireOnline } from "@/offline/require-online";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const DRAWER_WIDTH = Math.min(SCREEN_WIDTH * 0.82, 340);
const ANIM_DURATION = 280;
// From app.json, so the footer can't drift from the shipped version.
const APP_VERSION = Constants.expoConfig?.version ?? "1.0.0";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type IconTone = "primary" | "success" | "accent" | "neutral";

/** An icon circle's fill and glyph colour. */
function iconToneColors(tone: IconTone, colors: ThemeColors) {
  switch (tone) {
    case "primary":
      return { bg: colors.primarySoft, fg: colors.primary };
    case "success":
      return { bg: colors.successLight, fg: colors.success };
    case "accent":
      return { bg: colors.accentTint, fg: colors.accent };
    case "neutral":
      return { bg: colors.neutralTint, fg: colors.textSecondary };
  }
}

type MenuText = Messages["menu"];
/** The menu's messages that are plain text, for a row's label and description. */
type MenuTextKey = { [K in keyof MenuText]: MenuText[K] extends string ? K : never }[keyof MenuText];

type MenuItem = {
  icon: Icon;
  label: MenuTextKey;
  /** Names what a merged entry now holds, e.g. Settings' appearance and units. */
  description?: MenuTextKey;
  tone: IconTone;
  /** Rows without one (or a sheet) are placeholders until their screen exists. */
  href?: Href;
  /** Opens a sheet over the app instead of a screen. */
  sheet?: "reportIssue";
  /** Opens a page of PETTO's website in the in-app browser. */
  website?: WebsitePage;
  /** Runs once the menu has slid away, e.g. opening the store to rate PETTO. */
  action?: () => void;
  showsUnreadCount?: boolean;
  /** Dimmed with a "Coming soon" badge, and can't be tapped. */
  comingSoon?: boolean;
};

type MenuSection = {
  title: keyof MenuText["sections"];
  items: MenuItem[];
};

const SECTIONS: MenuSection[] = [
  {
    title: "petCare",
    items: [
      {
        icon: PawPrintIcon,
        label: "myPets",
        tone: "primary",
        href: "/pets",
      },
      {
        icon: HeartbeatIcon,
        label: "healthRecords",
        description: "healthRecordsHint",
        tone: "success",
        href: "/health-records",
      },
    ],
  },
  {
    title: "app",
    items: [
      {
        icon: BellIcon,
        label: "notifications",
        tone: "accent",
        href: "/notifications",
        showsUnreadCount: true,
      },
      {
        icon: GearSixIcon,
        label: "settings",
        description: "settingsHint",
        tone: "neutral",
        href: "/settings",
      },
    ],
  },
  {
    title: "getHelp",
    items: [
      {
        icon: FlagIcon,
        label: "reportIssue",
        tone: "neutral",
        sheet: "reportIssue",
      },
      {
        icon: QuestionIcon,
        label: "helpCenter",
        tone: "neutral",
        website: "help",
      },
      {
        icon: EnvelopeSimpleIcon,
        label: "contactUs",
        tone: "neutral",
        website: "contact",
      },
      {
        icon: ShieldCheckIcon,
        label: "privacyCenter",
        tone: "neutral",
        href: "/privacy-center",
      },
      {
        icon: StarIcon,
        label: "rate",
        tone: "neutral",
        action: () => void rateApp(),
      },
      {
        icon: InfoIcon,
        label: "about",
        description: "aboutHint",
        tone: "neutral",
        href: "/about",
      },
    ],
  },
];

type MenuContextValue = {
  openMenu: () => void;
};

const MenuContext = createContext<MenuContextValue>({ openMenu: () => {} });

/** Opens the side menu from any screen inside <MenuSheet>. */
export function useMenu(): MenuContextValue {
  return useContext(MenuContext);
}

/**
 * The side menu. It wraps the whole tab layout, tab bar included, so opening it
 * pushes the app aside as one card and nothing stays on top of the menu.
 */
export function MenuSheet({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);
  // Bumped on every open so the drawer can start fresh, e.g. with the pet list collapsed.
  const [openCount, setOpenCount] = useState(0);
  const [reportIssueVisible, setReportIssueVisible] = useState(false);
  const progress = useSharedValue(0);
  const { colors } = useTheme();
  const t = useT();

  const openMenu = useCallback(() => {
    setOpenCount((c) => c + 1);
    setVisible(true);
  }, []);
  const closeMenu = useCallback(() => setVisible(false), []);
  const menu = useMemo(() => ({ openMenu }), [openMenu]);

  useEffect(() => {
    progress.value = withTiming(visible ? 1 : 0, {
      duration: ANIM_DURATION,
      easing: Easing.out(Easing.cubic),
    });
  }, [visible, progress]);

  // Android's back button closes the menu rather than leaving the screen behind it.
  useEffect(() => {
    if (!visible) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      setVisible(false);
      return true;
    });
    return () => subscription.remove();
  }, [visible]);

  // The drawer comes in from the start edge: the left, or the right in Arabic.
  const drawerStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -DRAWER_WIDTH * (1 - progress.value) * READING_DIRECTION },
    ],
  }));

  const contentStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: DRAWER_WIDTH * progress.value * READING_DIRECTION },
      { scale: 1 - 0.04 * progress.value },
    ],
    borderRadius: 24 * progress.value,
    overflow: "hidden",
  }));

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: 0.35 * progress.value,
  }));

  return (
    <MenuContext.Provider value={menu}>
      {/* Matches the drawer, so the space around the shrunken app reads as part of the menu. */}
      <View className="flex-1 bg-drawer">
        <Animated.View
          pointerEvents={visible ? "auto" : "none"}
          accessibilityElementsHidden={!visible}
          importantForAccessibility={visible ? "auto" : "no-hide-descendants"}
          style={[
            drawerStyle,
            {
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              width: DRAWER_WIDTH,
              backgroundColor: colors.drawer,
            },
          ]}
        >
          <DrawerBody
            onClose={closeMenu}
            openCount={openCount}
            onReportIssue={() => setReportIssueVisible(true)}
          />
        </Animated.View>

        <Animated.View style={[{ flex: 1 }, contentStyle]}>
          {children}
          <AnimatedPressable
            accessibilityRole="button"
            accessibilityLabel={t.menu.close}
            onPress={closeMenu}
            pointerEvents={visible ? "auto" : "none"}
            style={[
              overlayStyle,
              {
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                right: 0,
                backgroundColor: "#000000",
              },
            ]}
          />
        </Animated.View>
      </View>
      <ReportIssueSheet
        visible={reportIssueVisible}
        onClose={() => setReportIssueVisible(false)}
      />
    </MenuContext.Provider>
  );
}

function DrawerBody({
  onClose,
  openCount,
  onReportIssue,
}: {
  onClose: () => void;
  openCount: number;
  onReportIssue: () => void;
}) {
  const { user } = useUser();
  const { signOut } = useAuth();
  const { apiFetch } = useApi();
  const unreadCount = useUnreadNotificationCount();
  const { pets } = usePets();
  const { activePetId, setActivePetId } = useActivePet();
  const { colors } = useTheme();
  const t = useT();
  const openWebsitePage = useOpenWebsitePage();
  // The same pet Home shows.
  const activePet = pickActivePet(pets, activePetId);

  const handleProfilePress = () => {
    onClose();
    setTimeout(() => router.push("/profile"), ANIM_DURATION);
  };

  // Close on a switch, so the screen behind shows the pet that was picked.
  const handleSwitchPet = (petId: string) => {
    setActivePetId(petId);
    onClose();
  };

  const handleItemPress = (href: Href) => {
    onClose();
    setTimeout(() => router.push(href), ANIM_DURATION);
  };

  // The page opens once the menu has slid away, so it isn't hidden behind it.
  const handleWebsitePress = (page: WebsitePage) => {
    onClose();
    setTimeout(() => openWebsitePage(page), ANIM_DURATION);
  };

  const handleActionPress = (action: () => void) => {
    onClose();
    setTimeout(action, ANIM_DURATION);
  };

  // The sheet rises once the menu has slid away, over the screen behind it.
  const handleSheetPress = () => {
    onClose();
    setTimeout(onReportIssue, ANIM_DURATION);
  };

  const handleSignOut = useCallback(() => {
    if (!requireOnline()) return;
    const t = getT();
    Alert.alert(t.menu.signOut, t.menu.signOutConfirm, [
      { text: t.common.cancel, style: "cancel" },
      {
        text: t.menu.signOut,
        style: "destructive",
        onPress: () => {
          onClose();
          setTimeout(
            () => void unregisterDevice(apiFetch).finally(() => signOut()),
            ANIM_DURATION,
          );
        },
      },
    ]);
  }, [signOut, onClose, apiFetch]);

  const displayName =
    displayNameOf(user) ??
    user?.primaryEmailAddress?.emailAddress ??
    t.menu.yourProfile;
  const email = user?.primaryEmailAddress?.emailAddress ?? "";

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
      <View className="flex-row items-center justify-between px-5 pb-2 pt-2">
        <Text className="text-h1 font-bold text-text-primary">{t.menu.title}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.menu.close}
          onPress={onClose}
          hitSlop={10}
          className="h-9 w-9 items-center justify-center rounded-full bg-surface active:opacity-70"
        >
          <Ionicons name="close" size={20} color={colors.textPrimary} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}
      >
        {/* Who's signed in, at the top; their account's rows are grouped below like every section. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.menu.openProfile}
          onPress={handleProfilePress}
          className="mb-5 mt-2 items-center active:opacity-80"
        >
          <View className="h-[76px] w-[76px]">
            <View className="h-[76px] w-[76px] items-center justify-center overflow-hidden rounded-full border-2 border-card bg-primary-light">
              {user?.imageUrl ? (
                <Image
                  source={{
                    uri: getUserImageUrl(user.imageUrl, "small") ?? user.imageUrl,
                  }}
                  style={{ width: 76, height: 76, borderRadius: 38 }}
                />
              ) : (
                <Ionicons name="person" size={36} color={colors.primary} />
              )}
            </View>
            <PlusAvatarBadge size={76} />
          </View>
          <Text className="mt-2.5 text-center text-h3 font-semibold text-text-primary" numberOfLines={1}>
            {displayName}
          </Text>
        </Pressable>

        <View className="mb-5">
          <Text className="mb-2 px-1 text-caption font-semibold uppercase tracking-wide text-text-secondary">
            {t.menu.account}
          </Text>
          <View className="overflow-hidden rounded-card border border-card-line bg-card">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.menu.openProfile}
              onPress={handleProfilePress}
              className="flex-row items-center px-4 py-3.5 active:opacity-80"
            >
              <View className="h-9 w-9 items-center justify-center rounded-full bg-primary-soft">
                <UserCircleIcon size={20} color={colors.primary} />
              </View>
              <View className="ml-3 flex-1">
                <Text className="text-body font-medium text-text-primary">{t.menu.yourProfile}</Text>
                {email ? (
                  <Text numberOfLines={1} className="text-[12px] leading-[16px] text-text-secondary">
                    {email}
                  </Text>
                ) : null}
              </View>
              <Ionicons name={FORWARD_CHEVRON} size={18} color={colors.textMuted} />
            </Pressable>

            <View className="ml-[60px] h-px bg-card-line" />
            <PlusMenuRow onNavigate={handleActionPress} />

            {activePet ? (
              <>
                <View className="ml-[60px] h-px bg-card-line" />
                <ActivePetCard
                  key={openCount}
                  pets={pets}
                  activePet={activePet}
                  onSwitch={handleSwitchPet}
                />
              </>
            ) : null}
          </View>
        </View>

        {SECTIONS.map((section) => (
          <View key={section.title} className="mb-5">
            <Text className="mb-2 px-1 text-caption font-semibold uppercase tracking-wide text-text-secondary">
              {t.menu.sections[section.title]}
            </Text>
            <View className="overflow-hidden rounded-card border border-card-line bg-card">
              {section.items.map((item, idx) => {
                const trailing =
                  item.showsUnreadCount && unreadCount > 0
                    ? unreadCount > 99
                      ? "99+"
                      : String(unreadCount)
                    : undefined;
                const { href, sheet, website, action, comingSoon, icon: ItemIcon } = item;
                const tone = iconToneColors(item.tone, colors);
                const label = t.menu[item.label];
                return (
                  <View key={item.label}>
                    {idx > 0 && <View className="ml-[60px] h-px bg-card-line" />}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        comingSoon
                          ? t.common.withComingSoon(label)
                          : trailing
                            ? t.menu.unreadLabel(label, trailing)
                            : label
                      }
                      accessibilityState={{ disabled: !!comingSoon }}
                      disabled={comingSoon}
                      onPress={
                        href
                          ? () => handleItemPress(href)
                          : sheet
                            ? handleSheetPress
                            : website
                              ? () => handleWebsitePress(website)
                              : action
                                ? () => handleActionPress(action)
                                : undefined
                      }
                      className="flex-row items-center px-4 py-3.5 active:opacity-80"
                    >
                      <View
                        className={`h-9 w-9 items-center justify-center rounded-full ${
                          comingSoon ? "opacity-50" : ""
                        }`}
                        style={{ backgroundColor: tone.bg }}
                      >
                        <ItemIcon size={20} color={tone.fg} />
                      </View>
                      <View className={`ml-3 flex-1 ${comingSoon ? "opacity-50" : ""}`}>
                        <Text className="text-body font-medium text-text-primary">{label}</Text>
                        {item.description ? (
                          <Text
                            numberOfLines={1}
                            className="text-[12px] leading-[16px] text-text-secondary"
                          >
                            {t.menu[item.description]}
                          </Text>
                        ) : null}
                      </View>
                      {trailing ? (
                        <View className="mr-2 h-[20px] min-w-[20px] items-center justify-center rounded-full bg-error px-2">
                          <Text className="text-[11px] font-bold text-on-primary">
                            {trailing}
                          </Text>
                        </View>
                      ) : null}
                      {comingSoon ? (
                        <View className="rounded-full border border-tint-line bg-tint px-2.5 py-1">
                          <Text className="text-[11px] font-semibold leading-[14px] text-primary">
                            {t.common.comingSoon}
                          </Text>
                        </View>
                      ) : (
                        <Ionicons
                          name={FORWARD_CHEVRON}
                          size={18}
                          color={colors.textMuted}
                        />
                      )}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ))}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.menu.signOut}
          onPress={handleSignOut}
          className="mt-1 flex-row items-center justify-center rounded-card border border-card-line bg-card px-4 py-3.5 active:opacity-80"
        >
          {/* The arrow leaves along the reading direction. */}
          <SignOutIcon size={20} color={colors.danger} mirrored={IS_RTL} />
          <Text className="ml-2 text-body font-semibold text-danger">{t.menu.signOut}</Text>
        </Pressable>

        <Text className="mt-6 text-center text-caption text-text-secondary">
          Petto · v{APP_VERSION}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function PetAvatar({
  pet,
  size,
  active = false,
}: {
  pet: Pet;
  size: number;
  active?: boolean;
}) {
  return (
    <View
      className={`items-center justify-center overflow-hidden rounded-full bg-primary-light ${
        active ? "border-2 border-primary" : ""
      }`}
      style={{ width: size, height: size }}
    >
      {pet.photoUrl ? (
        <ImageWithSkeleton
          source={{ uri: getPetImageUrl(pet.photoUrl, "thumbnail")! }}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          contentFit="cover"
        />
      ) : (
        <PetTypeAvatar species={pet.species} size={size} />
      )}
    </View>
  );
}

/** The active pet; tapping it lists the other pets to switch to. */
function ActivePetCard({
  pets,
  activePet,
  onSwitch,
}: {
  pets: Pet[];
  activePet: Pet;
  onSwitch: (petId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { colors } = useTheme();
  const t = useT();
  const otherPets = pets.filter((p) => p.id !== activePet.id);
  const canSwitch = otherPets.length > 0;
  const details = formatPetDetails(activePet, t);

  return (
    <Animated.View layout={LinearTransition.duration(220)}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.menu.activePetLabel([activePet.name, details].filter(Boolean).join(", "))}
        accessibilityHint={canSwitch ? t.menu.showOtherPets : undefined}
        accessibilityState={{ expanded, disabled: !canSwitch }}
        disabled={!canSwitch}
        onPress={() => setExpanded((v) => !v)}
        className="flex-row items-center px-4 py-3.5 active:opacity-90"
      >
        <PetAvatar pet={activePet} size={32} active />
        <View className="ml-3 flex-1">
          <Text className="text-[11px] font-semibold uppercase leading-[14px] tracking-wide text-primary">
            {t.menu.activePet}
          </Text>
          <Text numberOfLines={1} className="text-body font-medium text-text-primary">
            {activePet.name}
          </Text>
          {details ? (
            <Text numberOfLines={1} className="text-[12px] leading-[16px] text-text-secondary">
              {details}
            </Text>
          ) : null}
        </View>
        {canSwitch && (
          <View className="ml-2 flex-row items-center gap-1 rounded-full bg-tint px-2.5 py-1.5">
            <Text className="text-[12px] font-semibold text-primary">{t.menu.switch}</Text>
            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              size={14}
              color={colors.primary}
            />
          </View>
        )}
      </Pressable>

      {expanded && (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
          {otherPets.map((pet) => {
            const petDetails = formatPetDetails(pet, t);
            return (
              <View key={pet.id}>
                {/* Lines up with the text, past the avatar, like the menu's other rows. */}
                <View className="ml-[60px] h-px bg-card-line" />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t.menu.switchTo(pet.name)}
                  onPress={() => onSwitch(pet.id)}
                  className="flex-row items-center px-4 py-3 active:opacity-80"
                >
                  <PetAvatar pet={pet} size={32} />
                  <View className="ml-3 flex-1">
                    <Text numberOfLines={1} className="text-body font-medium text-text-primary">
                      {pet.name}
                    </Text>
                    {petDetails ? (
                      <Text numberOfLines={1} className="text-[12px] leading-[16px] text-text-secondary">
                        {petDetails}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons name="swap-horizontal" size={18} color={colors.primary} />
                </Pressable>
              </View>
            );
          })}
        </Animated.View>
      )}
    </Animated.View>
  );
}
