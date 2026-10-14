import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { Text } from "@/components/Text";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  SlideInDown,
  SlideOutDown,
} from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { CareActivitySkeleton } from "@/components/CareActivitySkeleton";
import { CareTypeTile } from "@/components/CareTypeTile";
import { ScreenBackground } from "@/components/ScreenBackground";
import { SwipeableRow, type SwipeAction } from "@/components/SwipeableRow";
import { useActivePet } from "@/hooks/use-active-pet";
import { requestCareFocus } from "@/hooks/use-care-focus";
import { useNotifications, type AppNotification } from "@/hooks/use-notifications";
import { getT, useT, type Messages } from "@/i18n";
import { BACK_CHEVRON } from "@/i18n/direction";
import { parseCareReminderPayload } from "@/server/notifications/care-reminder-payload";
import { useTheme } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";
import { requireOnline } from "@/offline/require-online";

/** The action bar rises this far over the list, so its rounded corners show the list beneath. */
const ACTION_BAR_RADIUS = 24;

function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDayHeader(d: Date, t: Messages): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((today.getTime() - day.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return t.dates.today;
  if (diffDays === 1) return t.dates.yesterday;
  if (diffDays < 7) return t.dates.weekdaysLong[d.getDay()];
  return t.dates.dayMonth(d, d.getFullYear() !== now.getFullYear());
}

function formatTime(d: Date, t: Messages): string {
  return t.dates.time(d.getHours(), d.getMinutes());
}

/** Newest first, so each day's group comes out in order too. */
function groupByDay(items: AppNotification[], t: Messages) {
  const groups = new Map<string, { label: string; items: AppNotification[] }>();
  for (const item of items) {
    const created = new Date(item.createdAt);
    const key = toDateStr(created);
    const group = groups.get(key);
    if (group) group.items.push(item);
    else groups.set(key, { label: formatDayHeader(created, t), items: [item] });
  }
  return Array.from(groups, ([key, group]) => ({ key, ...group }));
}

/** The care type whose illustration a notification shows, and the one badged on its bell; null for a bell alone. */
function getIcons(notification: AppNotification): { careType: string | null; badge: string | null } {
  const careType = (notification.data?.careType as string | undefined) ?? null;
  // A heads-up shows a bell, so it never reads as the activity itself being due;
  // a badge with the activity's own illustration says what it's for.
  return parseCareReminderPayload(notification.data)?.kind === "heads-up"
    ? { careType: null, badge: careType }
    : { careType, badge: null };
}

export default function NotificationsScreen() {
  const {
    notifications,
    loading,
    error,
    unreadCount,
    refetch,
    setRead,
    remove,
    readAll,
    clearAll,
  } = useNotifications();
  const { setActivePetId } = useActivePet();
  const insets = useSafeAreaInsets();
  const { colors, shadows } = useTheme();
  const t = useT();
  const [refreshing, setRefreshing] = useState(false);

  const sections = useMemo(() => groupByDay(notifications, t), [notifications, t]);
  const hasNotifications = notifications.length > 0;

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const handleOpen = useCallback(
    (notification: AppNotification) => {
      // A failed mark-as-read reloads the history; not worth stopping the user for.
      if (!notification.readAt) void setRead(notification.id, true).catch(() => {});

      const reminder = parseCareReminderPayload(notification.data);
      if (!reminder) return;
      if (reminder.occurrenceDate >= toDateStr(new Date())) {
        requestCareFocus({
          petId: reminder.petId,
          planId: reminder.planId,
          occurrenceDate: reminder.occurrenceDate,
          occurrenceTime: reminder.occurrenceTime,
        });
      } else {
        // Home only shows today onward, so a past day's activity can't be opened;
        // show its pet instead.
        setActivePetId(reminder.petId);
      }
      router.dismissTo("/(tabs)");
    },
    [setRead, setActivePetId],
  );

  const handleToggleRead = useCallback(
    (notification: AppNotification) => {
      if (!requireOnline()) return;
      setRead(notification.id, !notification.readAt).catch(() => {
        const t = getT();
        Alert.alert(t.common.error, t.notifications.updateFailed);
      });
    },
    [setRead],
  );

  const handleClear = useCallback(
    (notification: AppNotification) => {
      if (!requireOnline()) return;
      remove(notification.id).catch(() => {
        const t = getT();
        Alert.alert(t.common.error, t.notifications.clearFailed);
      });
    },
    [remove],
  );

  const handleReadAll = useCallback(() => {
    if (!requireOnline()) return;
    readAll().catch(() => {
      const t = getT();
      Alert.alert(t.common.error, t.notifications.readAllFailed);
    });
  }, [readAll]);

  const handleClearAll = useCallback(() => {
    if (!requireOnline()) return;
    const t = getT();
    Alert.alert(t.notifications.clearAllTitle, t.notifications.clearAllBody, [
      { text: t.common.cancel, style: "cancel" },
      {
        text: t.notifications.clearAll,
        style: "destructive",
        onPress: () => {
          clearAll().catch(() => Alert.alert(t.common.error, t.notifications.clearAllFailed));
        },
      },
    ]);
  }, [clearAll]);

  return (
    <ScreenBackground fullWidth>
      <SafeAreaView className="flex-1" edges={["top"]}>
        {/* Header */}
        <View className={`flex-row items-center justify-between px-5 pb-3 pt-3 ${CONTENT_COLUMN}`}>
          <Pressable
            hitSlop={5}
            accessibilityRole="button"
            accessibilityLabel={t.common.goBack}
            onPress={() => router.back()}
            className="h-10 w-10 items-center justify-center active:opacity-70"
          >
            <Ionicons name={BACK_CHEVRON} size={24} color={colors.textPrimary} />
          </Pressable>
          <View className="items-center">
            <Text accessibilityRole="header" className="text-h1 font-bold text-text-primary">{t.notifications.title}</Text>
            {hasNotifications && (
              <Text className="text-caption text-text-secondary">
                {unreadCount > 0 ? t.notifications.unreadCount(unreadCount) : t.notifications.allRead}
              </Text>
            )}
          </View>
          <View className="h-10 w-10" />
        </View>

        {loading ? (
          <View className={`px-5 pt-2 ${CONTENT_COLUMN}`}>
            <CareActivitySkeleton count={5} variant="home" />
          </View>
        ) : error ? (
          <View className={`flex-1 items-center justify-center px-8 ${CONTENT_COLUMN}`}>
            <Ionicons name="alert-circle-outline" size={48} color={colors.error} />
            <Text className="mt-4 text-h2 font-semibold text-text-primary">
              {t.common.somethingWentWrong}
            </Text>
            <Text className="mt-2 text-center text-body text-text-secondary">
              {t.common.checkConnection}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void refetch()}
              className="mt-6 rounded-full bg-primary px-8 py-3 active:opacity-80"
            >
              <Text className="text-button font-semibold text-white">{t.common.tryAgain}</Text>
            </Pressable>
          </View>
        ) : (
          <ScrollView
            className="flex-1"
            contentContainerClassName={CONTENT_COLUMN}
            contentContainerStyle={{
              paddingBottom: hasNotifications ? ACTION_BAR_RADIUS + 16 : 48,
              flexGrow: 1,
            }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
          >
            {!hasNotifications ? (
              <Animated.View
                entering={FadeIn.duration(300)}
                className="flex-1 items-center justify-center px-8 pb-24"
              >
                <View className="h-20 w-20 items-center justify-center rounded-full bg-primary-light">
                  <Ionicons name="notifications-outline" size={40} color={colors.primary} />
                </View>
                <Text className="mt-5 text-h2 font-semibold text-text-primary">
                  {t.notifications.caughtUp}
                </Text>
                <Text className="mt-2 text-center text-body text-text-secondary">
                  {t.notifications.caughtUpBody}
                </Text>
              </Animated.View>
            ) : (
              sections.map((section) => (
                <Animated.View
                  key={section.key}
                  exiting={FadeOut.duration(200)}
                  layout={LinearTransition.duration(250)}
                  className="px-5 pt-3"
                >
                  <Text className="mb-2 px-1 text-caption font-semibold uppercase tracking-wide text-text-secondary">
                    {section.label}
                  </Text>
                  {section.items.map((notification) => (
                    <Animated.View
                      key={notification.id}
                      exiting={FadeOut.duration(200)}
                      layout={LinearTransition.duration(250)}
                      needsOffscreenAlphaCompositing
                    >
                      <NotificationRow
                        notification={notification}
                        onOpen={handleOpen}
                        onToggleRead={handleToggleRead}
                        onClear={handleClear}
                      />
                    </Animated.View>
                  ))}
                </Animated.View>
              ))
            )}
          </ScrollView>
        )}

        {/* Pinned under the list so both stay in reach however far it scrolls. */}
        {hasNotifications && (
          <Animated.View
            entering={SlideInDown.duration(250)}
            exiting={SlideOutDown.duration(200)}
            className="bg-card"
            style={{
              marginTop: -ACTION_BAR_RADIUS,
              paddingTop: 14,
              paddingBottom: insets.bottom + 12,
              borderTopLeftRadius: ACTION_BAR_RADIUS,
              borderTopRightRadius: ACTION_BAR_RADIUS,
              // Same upward shadow as the Android tab bar.
              ...shadows.bottomBar,
            }}
          >
            {/* The bar spans the screen; its buttons keep to the column. */}
            <View className={`flex-row px-5 ${CONTENT_COLUMN}`} style={{ gap: 12 }}>
              <BulkActionButton
                label={t.notifications.clearAll}
                icon="trash-outline"
                variant="destructive"
                onPress={handleClearAll}
              />
              <BulkActionButton
                label={t.notifications.readAll}
                icon="checkmark-done"
                variant="primary"
                disabled={unreadCount === 0}
                onPress={handleReadAll}
              />
            </View>
          </Animated.View>
        )}
      </SafeAreaView>
    </ScreenBackground>
  );
}

function BulkActionButton({
  label,
  icon,
  variant,
  disabled,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  variant: "primary" | "destructive";
  disabled?: boolean;
  onPress: () => void;
}) {
  const isPrimary = variant === "primary";
  const { colors } = useTheme();
  const color = isPrimary ? colors.onPrimary : colors.error;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="flex-1 flex-row items-center justify-center gap-2 rounded-full active:opacity-80"
      style={{
        height: 48,
        backgroundColor: isPrimary ? colors.primary : colors.card,
        borderWidth: isPrimary ? 0 : 1.5,
        borderColor: colors.border,
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <Ionicons name={icon} size={18} color={color} />
      {/* Explicit text style, as on Home's add button: Android can clip a label
          sized by Tailwind classes inside a fixed-height button. */}
      <Text
        numberOfLines={1}
        style={{ fontSize: 16, lineHeight: 20, fontWeight: "600", color }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function NotificationRow({
  notification,
  onOpen,
  onToggleRead,
  onClear,
}: {
  notification: AppNotification;
  onOpen: (notification: AppNotification) => void;
  onToggleRead: (notification: AppNotification) => void;
  onClear: (notification: AppNotification) => void;
}) {
  const isUnread = !notification.readAt;
  const { colors } = useTheme();
  const t = useT();
  const { careType, badge } = getIcons(notification);
  // Read ones sink back: unread sit on a card, read ones on the recessed tone.
  const rowBg = isUnread ? colors.card : colors.well;

  const actions: SwipeAction[] = [
    isUnread
      ? {
          key: "read",
          label: t.notifications.read,
          icon: "checkmark-done-circle",
          color: colors.success,
          onPress: () => onToggleRead(notification),
        }
      : {
          key: "unread",
          label: t.notifications.unread,
          icon: "mail-unread",
          color: colors.accent,
          onPress: () => onToggleRead(notification),
        },
    {
      key: "clear",
      label: t.notifications.clear,
      icon: "trash",
      color: colors.error,
      onPress: () => onClear(notification),
    },
  ];

  return (
    <SwipeableRow
      actions={actions}
      onPress={() => onOpen(notification)}
      accessibilityLabel={t.notifications.rowLabel(
        isUnread,
        !!badge,
        notification.title,
        notification.body,
      )}
      cardStyle={{
        backgroundColor: rowBg,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: isUnread ? 0.04 : 0,
        shadowRadius: 3,
        elevation: isUnread ? 1 : 0,
      }}
    >
      <View className="flex-row items-center px-4 py-3.5">
        <View className="mr-3" style={{ opacity: isUnread ? 1 : 0.7 }}>
          {careType ? (
            <CareTypeTile type={careType} size={40} shape="circle" />
          ) : (
            <View
              className="h-10 w-10 items-center justify-center rounded-full"
              style={{ backgroundColor: badge ? colors.primaryLight : colors.primarySoft }}
            >
              <Ionicons name="notifications" size={20} color={colors.primary} />
            </View>
          )}
          {badge && (
            <View
              className="absolute overflow-hidden rounded-full"
              style={{ right: -4, bottom: -4, backgroundColor: rowBg, borderWidth: 2, borderColor: rowBg }}
            >
              <CareTypeTile type={badge} size={22} shape="circle" />
            </View>
          )}
        </View>
        <View className="flex-1">
          <View className="flex-row items-center">
            <Text
              className={`flex-1 text-body ${isUnread ? "font-semibold text-text-primary" : "font-medium text-text-secondary"}`}
              numberOfLines={1}
            >
              {notification.title}
            </Text>
            <Text className="ml-2 text-caption text-text-secondary">
              {formatTime(new Date(notification.createdAt), t)}
            </Text>
          </View>
          <View className="mt-0.5 flex-row items-center">
            <Text className="flex-1 text-caption text-text-secondary" numberOfLines={2}>
              {notification.body}
            </Text>
            {isUnread && (
              <View
                accessibilityElementsHidden
                importantForAccessibility="no"
                className="ml-2 h-[8px] w-[8px] rounded-full bg-error"
              />
            )}
          </View>
        </View>
      </View>
    </SwipeableRow>
  );
}
