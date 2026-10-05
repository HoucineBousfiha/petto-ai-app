import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { useActivePet } from "@/hooks/use-active-pet";
import { useApi } from "@/hooks/use-api";
import { useUnreadNotificationCount } from "@/hooks/use-notifications";
import { usePets, type Pet } from "@/hooks/use-pets";
import { unregisterDevice } from "@/hooks/use-push-notifications";
import { getPetImageUrl, getUserImageUrl } from "@/utils/imagekit";
import { formatPetDetails, petTypeIcon } from "@/utils/pet-details";
import { useAuth, useUser } from "@clerk/expo";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import Constants from "expo-constants";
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
  Text,
  View,
} from "react-native";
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

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const DRAWER_WIDTH = Math.min(SCREEN_WIDTH * 0.82, 340);
const DRAWER_BG = "#f8f3ec";
const ANIM_DURATION = 280;
// From app.json, so the footer can't drift from the shipped version.
const APP_VERSION = Constants.expoConfig?.version ?? "1.0.0";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type MenuItem = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  /** Names what a merged entry now holds, e.g. Settings' appearance and units. */
  description?: string;
  iconBg: string;
  iconColor: string;
  /** Rows without one are placeholders until their screen exists. */
  href?: Href;
  showsUnreadCount?: boolean;
  /** Dimmed with a "Coming soon" badge, and can't be tapped. */
  comingSoon?: boolean;
};

type MenuSection = {
  title: string;
  items: MenuItem[];
};

const SECTIONS: MenuSection[] = [
  {
    title: "Pet Care",
    items: [
      {
        icon: "heart-outline",
        label: "My Pets",
        iconBg: "#FDF0ED",
        iconColor: "#af674d",
        href: "/pets",
      },
      {
        icon: "medkit-outline",
        label: "Health Records",
        description: "Records and care history",
        iconBg: "#E6F4EA",
        iconColor: "#6B8F71",
        comingSoon: true,
      },
    ],
  },
  {
    title: "App",
    items: [
      {
        icon: "notifications-outline",
        label: "Notifications",
        iconBg: "#FEF3E7",
        iconColor: "#E8965A",
        href: "/notifications",
        showsUnreadCount: true,
      },
      {
        icon: "settings-outline",
        label: "Settings",
        description: "Appearance, units, language",
        iconBg: "#F3F4F6",
        iconColor: "#6B7280",
      },
    ],
  },
  {
    title: "Support",
    items: [
      {
        icon: "help-circle-outline",
        label: "Help & Support",
        description: "FAQ, contact and about",
        iconBg: "#F3F4F6",
        iconColor: "#6B7280",
      },
      {
        icon: "star-outline",
        label: "Rate Petto",
        iconBg: "#FEF3E7",
        iconColor: "#E8965A",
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
  const progress = useSharedValue(0);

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

  const drawerStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: -DRAWER_WIDTH * (1 - progress.value) },
    ],
  }));

  const contentStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: DRAWER_WIDTH * progress.value },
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
      <View style={{ flex: 1, backgroundColor: DRAWER_BG }}>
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
              backgroundColor: DRAWER_BG,
            },
          ]}
        >
          <DrawerBody onClose={closeMenu} openCount={openCount} />
        </Animated.View>

        <Animated.View style={[{ flex: 1 }, contentStyle]}>
          {children}
          <AnimatedPressable
            accessibilityRole="button"
            accessibilityLabel="Close menu"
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
    </MenuContext.Provider>
  );
}

function DrawerBody({
  onClose,
  openCount,
}: {
  onClose: () => void;
  openCount: number;
}) {
  const { user } = useUser();
  const { signOut } = useAuth();
  const { apiFetch } = useApi();
  const unreadCount = useUnreadNotificationCount();
  const { pets } = usePets();
  const { activePetId, setActivePetId } = useActivePet();
  // The same pet Home shows.
  const activePet =
    pets.find((p) => p.id === activePetId) ?? pets[pets.length - 1] ?? null;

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

  const handleSignOut = useCallback(() => {
    Alert.alert("Sign out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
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
    user?.fullName ??
    user?.firstName ??
    user?.primaryEmailAddress?.emailAddress ??
    "Your profile";
  const email = user?.primaryEmailAddress?.emailAddress ?? "";

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom"]}>
      <View className="flex-row items-center justify-between px-5 pb-2 pt-2">
        <Text className="text-h1 font-bold text-text-primary">Menu</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close menu"
          onPress={onClose}
          hitSlop={10}
          className="h-9 w-9 items-center justify-center rounded-full active:opacity-70"
          style={{ backgroundColor: "#F3F2EF" }}
        >
          <Ionicons name="close" size={20} color="#1F2937" />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}
      >
        <Text className="mb-2 mt-3 px-1 text-caption font-semibold uppercase tracking-wide text-text-secondary">
          Account
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open your profile"
          onPress={handleProfilePress}
          className="mb-2.5 flex-row items-center rounded-card px-4 py-4 active:opacity-90"
          style={{
            backgroundColor: "#FFFFFF",
            borderWidth: 1,
            borderColor: "#F3F2EF",
          }}
        >
          <View
            className="items-center justify-center overflow-hidden rounded-full"
            style={{
              width: 52,
              height: 52,
              backgroundColor: "#F0C9B8",
            }}
          >
            {user?.imageUrl ? (
              <Image
                source={{
                  uri: getUserImageUrl(user.imageUrl, "small") ?? user.imageUrl,
                }}
                style={{ width: 52, height: 52, borderRadius: 26 }}
              />
            ) : (
              <Ionicons name="person" size={26} color="#af674d" />
            )}
          </View>
          <View className="ml-3 flex-1">
            <Text
              className="text-h3 font-semibold text-text-primary"
              numberOfLines={1}
            >
              {displayName}
            </Text>
            {email ? (
              <Text
                className="mt-0.5 text-caption text-text-secondary"
                numberOfLines={1}
              >
                {email}
              </Text>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
        </Pressable>

        {activePet ? (
          <ActivePetCard
            key={openCount}
            pets={pets}
            activePet={activePet}
            onSwitch={handleSwitchPet}
          />
        ) : null}
        <View className="mb-6" />

        {SECTIONS.map((section) => (
          <View key={section.title} className="mb-5">
            <Text className="mb-2 px-1 text-caption font-semibold uppercase tracking-wide text-text-secondary">
              {section.title}
            </Text>
            <View
              className="overflow-hidden rounded-card"
              style={{
                backgroundColor: "#FFFFFF",
                borderWidth: 1,
                borderColor: "#F3F2EF",
              }}
            >
              {section.items.map((item, idx) => {
                const trailing =
                  item.showsUnreadCount && unreadCount > 0
                    ? unreadCount > 99
                      ? "99+"
                      : String(unreadCount)
                    : undefined;
                const { href, comingSoon } = item;
                return (
                  <View key={item.label}>
                    {idx > 0 && (
                      <View
                        style={{
                          height: 1,
                          backgroundColor: "#F3F2EF",
                          marginLeft: 60,
                        }}
                      />
                    )}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        comingSoon
                          ? `${item.label}, coming soon`
                          : trailing
                            ? `${item.label}, ${trailing} unread`
                            : item.label
                      }
                      accessibilityState={{ disabled: !!comingSoon }}
                      disabled={comingSoon}
                      onPress={href ? () => handleItemPress(href) : undefined}
                      className="flex-row items-center px-4 py-3.5 active:opacity-80"
                    >
                      <View
                        className={`h-9 w-9 items-center justify-center rounded-full ${
                          comingSoon ? "opacity-50" : ""
                        }`}
                        style={{ backgroundColor: item.iconBg }}
                      >
                        <Ionicons
                          name={item.icon}
                          size={18}
                          color={item.iconColor}
                        />
                      </View>
                      <View className={`ml-3 flex-1 ${comingSoon ? "opacity-50" : ""}`}>
                        <Text className="text-body font-medium text-text-primary">
                          {item.label}
                        </Text>
                        {item.description ? (
                          <Text
                            numberOfLines={1}
                            className="text-[12px] leading-[16px] text-text-secondary"
                          >
                            {item.description}
                          </Text>
                        ) : null}
                      </View>
                      {trailing ? (
                        <View
                          className="mr-2 items-center justify-center rounded-full px-2"
                          style={{
                            minWidth: 20,
                            height: 20,
                            backgroundColor: "#E36A5A",
                          }}
                        >
                          <Text
                            style={{
                              color: "#FFFFFF",
                              fontSize: 11,
                              fontWeight: "700",
                            }}
                          >
                            {trailing}
                          </Text>
                        </View>
                      ) : null}
                      {comingSoon ? (
                        <View className="rounded-full border border-tint-line bg-tint px-2.5 py-1">
                          <Text className="text-[11px] font-semibold leading-[14px] text-primary">
                            Coming soon
                          </Text>
                        </View>
                      ) : (
                        <Ionicons
                          name="chevron-forward"
                          size={18}
                          color="#9CA3AF"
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
          accessibilityLabel="Sign out"
          onPress={handleSignOut}
          className="mt-1 flex-row items-center justify-center rounded-card px-4 py-3.5 active:opacity-80"
          style={{
            backgroundColor: "#FFFFFF",
            borderWidth: 1,
            borderColor: "#F3F2EF",
          }}
        >
          <Ionicons name="log-out-outline" size={20} color="#C0392B" />
          <Text
            className="ml-2 text-body font-semibold"
            style={{ color: "#C0392B" }}
          >
            Sign out
          </Text>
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
        <MaterialCommunityIcons
          name={petTypeIcon(pet.species)}
          size={Math.round(size / 2)}
          color="#af674d"
        />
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
  const otherPets = pets.filter((p) => p.id !== activePet.id);
  const canSwitch = otherPets.length > 0;
  const details = formatPetDetails(activePet);

  return (
    <Animated.View
      layout={LinearTransition.duration(220)}
      className="overflow-hidden rounded-card border border-primary-light bg-[#FDF0ED]"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Active pet, ${[activePet.name, details].filter(Boolean).join(", ")}`}
        accessibilityHint={canSwitch ? "Shows your other pets to switch to" : undefined}
        accessibilityState={{ expanded, disabled: !canSwitch }}
        disabled={!canSwitch}
        onPress={() => setExpanded((v) => !v)}
        className="flex-row items-center px-4 py-3.5 active:opacity-90"
      >
        <PetAvatar pet={activePet} size={48} active />
        <View className="ml-3 flex-1">
          <Text className="text-[11px] font-semibold uppercase tracking-wide text-primary">
            Active pet
          </Text>
          <Text numberOfLines={1} className="text-h3 font-semibold text-text-primary">
            {activePet.name}
          </Text>
          {details ? (
            <Text numberOfLines={1} className="text-caption text-text-secondary">
              {details}
            </Text>
          ) : null}
        </View>
        {canSwitch && (
          <View className="ml-2 flex-row items-center gap-1 rounded-full bg-white px-2.5 py-1.5">
            <Text className="text-[12px] font-semibold text-primary">Switch</Text>
            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              size={14}
              color="#af674d"
            />
          </View>
        )}
      </Pressable>

      {expanded && (
        <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(120)}>
          {otherPets.map((pet) => {
            const petDetails = formatPetDetails(pet);
            return (
              <Pressable
                key={pet.id}
                accessibilityRole="button"
                accessibilityLabel={`Switch to ${pet.name}`}
                onPress={() => onSwitch(pet.id)}
                className="flex-row items-center border-t border-primary-light px-4 py-3 active:opacity-80"
              >
                <PetAvatar pet={pet} size={36} />
                <View className="ml-3 flex-1">
                  <Text numberOfLines={1} className="text-body font-medium text-text-primary">
                    {pet.name}
                  </Text>
                  {petDetails ? (
                    <Text numberOfLines={1} className="text-caption text-text-secondary">
                      {petDetails}
                    </Text>
                  ) : null}
                </View>
                <Ionicons name="swap-horizontal" size={18} color="#af674d" />
              </Pressable>
            );
          })}
        </Animated.View>
      )}
    </Animated.View>
  );
}
