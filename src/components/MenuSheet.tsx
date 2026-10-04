import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { useApi } from "@/hooks/use-api";
import { unregisterDevice } from "@/hooks/use-push-notifications";
import { getPetImageUrl, getUserImageUrl } from "@/utils/imagekit";
import { useAuth, useUser } from "@clerk/expo";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect } from "react";
import {
  Alert,
  Dimensions,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const DRAWER_WIDTH = Math.min(SCREEN_WIDTH * 0.82, 340);
const ANIM_DURATION = 280;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type MenuItem = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  iconBg: string;
  iconColor: string;
  trailing?: string;
};

type MenuSection = {
  title: string;
  items: MenuItem[];
};

const SECTIONS: MenuSection[] = [
  {
    title: "Care",
    items: [
      {
        icon: "paw-outline",
        label: "My Pets",
        iconBg: "#FDF0ED",
        iconColor: "#af674d",
      },
      {
        icon: "time-outline",
        label: "Care History",
        iconBg: "#FDF0ED",
        iconColor: "#af674d",
      },
      {
        icon: "medkit-outline",
        label: "Health Records",
        iconBg: "#E6F4EA",
        iconColor: "#6B8F71",
      },
      {
        icon: "stats-chart-outline",
        label: "Insights",
        iconBg: "#FEF3E7",
        iconColor: "#E8965A",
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
        trailing: "2",
      },
      {
        icon: "color-palette-outline",
        label: "Appearance",
        iconBg: "#EEF2FF",
        iconColor: "#6366F1",
      },
      {
        icon: "settings-outline",
        label: "Settings",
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
        iconBg: "#F3F4F6",
        iconColor: "#6B7280",
      },
      {
        icon: "information-circle-outline",
        label: "About",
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

type ActivePet = {
  id: string;
  name: string;
  species?: string | null;
  breed?: string | null;
  photoUrl?: string | null;
};

type MenuSheetProps = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  activePet?: ActivePet | null;
};

export function MenuSheet({
  visible,
  onClose,
  children,
  activePet,
}: MenuSheetProps) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(visible ? 1 : 0, {
      duration: ANIM_DURATION,
      easing: Easing.out(Easing.cubic),
    });
  }, [visible, progress]);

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
    <View style={{ flex: 1 }}>
      <Animated.View
        pointerEvents={visible ? "auto" : "none"}
        style={[
          drawerStyle,
          {
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            width: DRAWER_WIDTH,
            backgroundColor: "#f8f3ec",
          },
        ]}
      >
        <DrawerBody onClose={onClose} activePet={activePet} />
      </Animated.View>

      <Animated.View style={[{ flex: 1 }, contentStyle]}>
        {children}
        <AnimatedPressable
          accessibilityRole="button"
          accessibilityLabel="Close menu"
          onPress={onClose}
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
  );
}

function DrawerBody({
  onClose,
  activePet,
}: {
  onClose: () => void;
  activePet?: ActivePet | null;
}) {
  const { user } = useUser();
  const { signOut } = useAuth();
  const { apiFetch } = useApi();

  const handleProfilePress = () => {
    onClose();
    setTimeout(() => router.push("/profile"), ANIM_DURATION);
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open your profile"
          onPress={handleProfilePress}
          className="mb-6 mt-3 flex-row items-center rounded-card px-4 py-4 active:opacity-90"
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
          <View className="mb-6">
            <Text className="mb-2 px-1 text-caption font-semibold uppercase tracking-wide text-text-secondary">
              Active pet
            </Text>
            <View
              className="flex-row items-center rounded-card px-4 py-4"
              style={{
                backgroundColor: "#FDF0ED",
                borderWidth: 1,
                borderColor: "#F0C9B8",
              }}
            >
              <View
                className="items-center justify-center overflow-hidden rounded-full"
                style={{
                  width: 52,
                  height: 52,
                  backgroundColor: "#F0C9B8",
                  borderWidth: 2,
                  borderColor: "#af674d",
                }}
              >
                {activePet.photoUrl ? (
                  <ImageWithSkeleton
                    source={{
                      uri: getPetImageUrl(activePet.photoUrl, "thumbnail")!,
                    }}
                    style={{ width: 52, height: 52, borderRadius: 26 }}
                    contentFit="cover"
                  />
                ) : (
                  <Ionicons name="paw" size={26} color="#af674d" />
                )}
              </View>
              <View className="ml-3 flex-1">
                <Text
                  className="text-h3 font-semibold text-text-primary"
                  numberOfLines={1}
                >
                  {activePet.name}
                </Text>
                {[activePet.species, activePet.breed].filter(Boolean).length >
                0 ? (
                  <Text
                    className="mt-0.5 text-caption text-text-secondary"
                    numberOfLines={1}
                  >
                    {[activePet.species, activePet.breed]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>
        ) : null}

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
              {section.items.map((item, idx) => (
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
                    accessibilityLabel={item.label}
                    className="flex-row items-center px-4 py-3.5 active:opacity-80"
                  >
                    <View
                      className="h-9 w-9 items-center justify-center rounded-full"
                      style={{ backgroundColor: item.iconBg }}
                    >
                      <Ionicons
                        name={item.icon}
                        size={18}
                        color={item.iconColor}
                      />
                    </View>
                    <Text className="ml-3 flex-1 text-body font-medium text-text-primary">
                      {item.label}
                    </Text>
                    {item.trailing ? (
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
                          {item.trailing}
                        </Text>
                      </View>
                    ) : null}
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color="#9CA3AF"
                    />
                  </Pressable>
                </View>
              ))}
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
          Petto · v1.0.0
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
