import { useAuth, useClerk, useUser } from "@clerk/expo";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { StatusBar } from "expo-status-bar";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { EditNameSheet } from "@/components/EditNameSheet";
import { ScreenBackground } from "@/components/ScreenBackground";
import {
  CARD_SHADOW,
  SHEET_COLORS,
  SecondaryButton,
  SheetCard,
  type SheetIconName,
} from "@/components/sheet";
import { useApi } from "@/hooks/use-api";
import { unregisterDevice } from "@/hooks/use-push-notifications";
import { getUserImageUrl } from "@/utils/imagekit";

// Static for now: there's no assistant usage or billing backend yet.
const DAILY_MESSAGE_LIMIT = 25;
const MESSAGES_USED_TODAY = 0;

const MONTH_LABELS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const AVATAR_SIZE = 84;

// The providers the welcome screen offers.
const SIGN_IN_METHODS: Partial<Record<string, { label: string; icon: SheetIconName }>> = {
  google: { label: "Google", icon: "google" },
  apple: { label: "Apple", icon: "apple" },
};

export default function ProfileScreen() {
  const { user } = useUser();
  const { signOut } = useAuth();
  const { setActive } = useClerk();
  const { apiFetch } = useApi();
  const insets = useSafeAreaInsets();
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [editNameVisible, setEditNameVisible] = useState(false);

  const handleSignOut = useCallback(() => {
    Alert.alert("Sign out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: () => void unregisterDevice(apiFetch).finally(() => signOut()),
      },
    ]);
  }, [signOut, apiFetch]);

  const handleDeleteAccount = useCallback(() => {
    Alert.alert(
      "Delete account?",
      "This will permanently delete your account, all your pets, and all associated data. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete my account",
          style: "destructive",
          onPress: () => {
            Alert.alert(
              "Are you absolutely sure?",
              "This action is permanent and cannot be reversed.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Yes, delete everything",
                  style: "destructive",
                  onPress: async () => {
                    setDeletingAccount(true);
                    try {
                      await user?.delete();
                    } catch (err) {
                      Alert.alert("Error", (err as Error).message);
                      setDeletingAccount(false);
                      return;
                    }
                    try {
                      await setActive({ session: null });
                    } catch {
                      // Session may already be invalid after user deletion
                    }
                  },
                },
              ],
            );
          },
        },
      ],
    );
  }, [user, setActive]);

  if (deletingAccount) {
    return (
      <ScreenBackground className="items-center justify-center">
        <ActivityIndicator size="large" color={SHEET_COLORS.primary} />
      </ScreenBackground>
    );
  }

  const fullName = user?.fullName ?? "";
  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const signInAccount = user?.externalAccounts[0];
  const signInMethod = signInAccount
    ? (SIGN_IN_METHODS[signInAccount.provider] ?? {
        label: signInAccount.providerTitle(),
        icon: "account-key-outline" as const,
      })
    : { label: "Email", icon: "email-outline" as const };
  const memberSince = user?.createdAt
    ? `${MONTH_LABELS[user.createdAt.getMonth()]} ${user.createdAt.getFullYear()}`
    : null;

  return (
    <ScreenBackground>
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Header */}
        <View className="flex-row items-center justify-between px-5 pb-3 pt-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            className="h-10 w-10 items-center justify-center active:opacity-70"
          >
            <Ionicons name="chevron-back" size={24} color={SHEET_COLORS.ink} />
          </Pressable>
          <Text accessibilityRole="header" className="text-h1 font-bold text-text-primary">
            Account
          </Text>
          <View className="h-10 w-10" />
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName="px-5 pt-1"
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Who's signed in */}
          <View
            className="items-center rounded-[24px] border border-card-line bg-white px-5 pb-5 pt-6"
            style={CARD_SHADOW}
          >
            <View
              className="items-center justify-center overflow-hidden rounded-full border-2 border-primary-light bg-primary-light"
              style={{ width: AVATAR_SIZE, height: AVATAR_SIZE }}
            >
              {user?.imageUrl ? (
                <ImageWithSkeleton
                  source={{ uri: getUserImageUrl(user.imageUrl, "small") ?? user.imageUrl }}
                  style={{
                    width: AVATAR_SIZE - 4,
                    height: AVATAR_SIZE - 4,
                    borderRadius: (AVATAR_SIZE - 4) / 2,
                  }}
                  contentFit="cover"
                />
              ) : (
                <Ionicons name="person" size={38} color={SHEET_COLORS.primary} />
              )}
            </View>
            <Text numberOfLines={1} className="mt-3 text-h2 font-bold text-text-primary">
              {fullName || "Pet Parent"}
            </Text>
            {email ? (
              <Text numberOfLines={1} className="mt-0.5 text-caption text-text-secondary">
                {email}
              </Text>
            ) : null}
            <View className="mt-3 flex-row items-center gap-1.5 rounded-full border border-tint-line bg-tint px-3 py-1.5">
              <MaterialCommunityIcons name="gift-outline" size={14} color={SHEET_COLORS.primary} />
              <Text className="text-[12px] font-semibold leading-4 text-primary">Free plan</Text>
            </View>
          </View>

          <SectionLabel>Today</SectionLabel>
          <MessageUsageCard used={MESSAGES_USED_TODAY} limit={DAILY_MESSAGE_LIMIT} />

          <SectionLabel>Subscription & billing</SectionLabel>
          <View
            className="rounded-[20px] border border-card-line bg-white px-3.5 py-1"
            style={CARD_SHADOW}
          >
            <DetailRow icon="gift-outline" label="Subscription" value="Free" />
            <RowDivider />
            <DetailRow icon="receipt-text-outline" label="Billing history" value="No payments yet" />
          </View>

          <SectionLabel>Account</SectionLabel>
          <View
            className="rounded-[20px] border border-card-line bg-white px-3.5 py-1"
            style={CARD_SHADOW}
          >
            <DetailRow
              icon="account-outline"
              label="Name"
              value={fullName || "Add your name"}
              onPress={() => setEditNameVisible(true)}
            />
            <RowDivider />
            <DetailRow
              icon={signInMethod.icon}
              label="Signed in with"
              value={signInMethod.label}
            />
            {memberSince ? (
              <>
                <RowDivider />
                <DetailRow icon="calendar-heart" label="Member since" value={memberSince} />
              </>
            ) : null}
          </View>

          <View className="mt-8 gap-3">
            <SecondaryButton label="Sign out" icon="log-out-outline" onPress={handleSignOut} />
            <SecondaryButton
              label="Delete account"
              icon="trash-outline"
              tone="danger"
              onPress={handleDeleteAccount}
            />
          </View>
        </ScrollView>
      </SafeAreaView>

      <EditNameSheet visible={editNameVisible} onClose={() => setEditNameVisible(false)} />
    </ScreenBackground>
  );
}

function SectionLabel({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      className="mb-2 mt-6 px-1 text-caption font-semibold uppercase tracking-wide text-text-secondary"
    >
      {children}
    </Text>
  );
}

/** Today's assistant messages against the daily limit. */
function MessageUsageCard({ used, limit }: { used: number; limit: number }) {
  const left = Math.max(0, limit - used);
  const percent = Math.min(100, (used / limit) * 100);
  return (
    <SheetCard
      icon="chat-processing-outline"
      title="Assistant messages"
      subtitle="Your daily allowance resets every day"
      accessory={
        <Text className="text-caption text-text-secondary">
          <Text className="text-h3 font-bold text-text-primary">{used}</Text> / {limit}
        </Text>
      }
    >
      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Assistant messages used today"
        accessibilityValue={{ min: 0, max: limit, now: used }}
        className="h-2.5 overflow-hidden rounded-full bg-tint-line"
      >
        <View className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
      </View>
      <View className="mt-3 flex-row items-center justify-between">
        <Text className="text-caption text-text-secondary">
          {left === 1 ? "1 message left today" : `${left} messages left today`}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open the assistant"
          onPress={() => router.push("/(tabs)/assistant" as never)}
          hitSlop={8}
          className="flex-row items-center gap-0.5 active:opacity-70"
        >
          <Text className="text-caption font-semibold text-primary">Ask the assistant</Text>
          <Ionicons name="chevron-forward" size={14} color={SHEET_COLORS.primary} />
        </Pressable>
      </View>
    </SheetCard>
  );
}

/** A label and its value; with `onPress` it gets a chevron and can be tapped to change it. */
function DetailRow({
  icon,
  label,
  value,
  onPress,
}: {
  icon: SheetIconName;
  label: string;
  value: string;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={`${label}, ${value}`}
      disabled={!onPress}
      onPress={onPress}
      className="flex-row items-center py-3 active:opacity-80"
    >
      <View className="h-9 w-9 items-center justify-center rounded-full bg-tint">
        <MaterialCommunityIcons name={icon} size={18} color={SHEET_COLORS.primary} />
      </View>
      <Text className="ml-3 text-body font-medium text-text-primary">{label}</Text>
      <Text numberOfLines={1} className="ml-3 flex-1 text-right text-body text-text-secondary">
        {value}
      </Text>
      {onPress && (
        <Ionicons
          name="chevron-forward"
          size={18}
          color={SHEET_COLORS.faint}
          style={{ marginLeft: 4 }}
        />
      )}
    </Pressable>
  );
}

/** Lines up with the text, past the row's icon. */
function RowDivider() {
  return <View className="ml-12 h-px bg-card-line" />;
}
