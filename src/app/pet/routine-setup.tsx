import { Ionicons } from "@expo/vector-icons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useCareSuggestions, useCareActions } from "@/hooks/use-care";
import { useCareTypeIcons } from "@/theme/care-types";
import { useT, type Messages } from "@/i18n";
import { FORWARD_ARROW } from "@/i18n/direction";
import type { CareType } from "@/server/care/types";
import { useTheme } from "@/theme";

export default function RoutineSetupScreen() {
  const { colors } = useTheme();
  const t = useT();
  const careTypeIcons = useCareTypeIcons();
  const { petId, name, photoUrl } = useLocalSearchParams<{
    petId: string;
    name: string;
    photoUrl?: string;
  }>();
  const petName = name || t.common.yourPet;
  const { suggestions, loading, error, refetch } = useCareSuggestions(petId ?? null);
  const { acceptSuggestions, dismissSuggestions } = useCareActions();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const initialized = useRef(false);
  const pollCount = useRef(0);

  useEffect(() => {
    if (suggestions.length > 0 && !initialized.current) {
      initialized.current = true;
      const preselected = new Set(
        suggestions.filter((s) => s.isPreselected).map((s) => s.id),
      );
      setSelected(preselected);
    }
  }, [suggestions]);

  useEffect(() => {
    if (loading || suggestions.length > 0 || pollCount.current >= 15) return;
    const delay = pollCount.current < 3 ? 800 : pollCount.current < 7 ? 1500 : 3000;
    const timer = setTimeout(() => {
      pollCount.current++;
      void refetch();
    }, delay);
    return () => clearTimeout(timer);
  }, [loading, suggestions.length, refetch]);

  const toggleSelection = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleAddSelected = useCallback(async () => {
    if (!petId || selected.size === 0) return;
    setSaving(true);
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      await acceptSuggestions(petId, Array.from(selected), tz);
      router.replace({
        pathname: "/pet/done",
        params: {
          petId,
          name: petName,
          ...(photoUrl ? { photoUrl } : {}),
        },
      });
    } catch {
      setSaving(false);
    }
  }, [petId, selected, petName, photoUrl, acceptSuggestions]);

  const handleSkip = useCallback(async () => {
    if (petId) {
      await dismissSuggestions(petId).catch(() => {});
    }
    router.dismissAll();
    router.replace("/(tabs)");
  }, [petId, dismissSuggestions]);

  const getIcon = (type: string) => careTypeIcons[type as CareType] ?? careTypeIcons.custom;

  if (loading && suggestions.length === 0) {
    return (
      <ScreenBackground>
        <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
        <SafeAreaView className="flex-1 items-center justify-center" edges={["top", "bottom"]}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text className="mt-4 text-body text-text-secondary">
            {t.routineSetup.preparing(petName)}
          </Text>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  if (error && suggestions.length === 0) {
    return (
      <ScreenBackground>
        <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
        <SafeAreaView className="flex-1 items-center justify-center px-8" edges={["top", "bottom"]}>
          <Ionicons name="alert-circle-outline" size={48} color={colors.error} />
          <Text className="mt-4 text-h2 font-semibold text-text-primary">
            {t.common.somethingWentWrong}
          </Text>
          <Text className="mt-2 text-center text-body text-text-secondary">
            {t.common.checkConnection}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={handleSkip}
            className="mt-6 rounded-full bg-primary px-8 py-3"
          >
            <Text className="text-button font-medium text-white">
              {t.common.skipForNow}
            </Text>
          </Pressable>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View className="px-5 pb-2 pt-6">
            <Text className="text-h1 font-bold text-text-primary">
              {t.routineSetup.title(petName)}
            </Text>
            <Text className="mt-2 text-body text-text-secondary">
              {t.routineSetup.subtitle(petName)}
            </Text>
          </View>

          {/* Suggestion list */}
          <View className="mt-4 px-5">
            {suggestions.map((suggestion) => {
              const isSelected = selected.has(suggestion.id);
              const iconConfig = getIcon(suggestion.type);

              return (
                <Pressable
                  key={suggestion.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isSelected }}
                  accessibilityLabel={t.routineSetup.itemLabel(
                    suggestion.title,
                    formatTime(suggestion.suggestedTime, t),
                  )}
                  onPress={() => toggleSelection(suggestion.id)}
                  className="mb-3 flex-row items-center rounded-card bg-card px-4 py-4"
                  style={{
                    borderWidth: isSelected ? 2 : 1,
                    borderColor: isSelected ? colors.primary : colors.cardLine,
                    shadowColor: "#000",
                    shadowOffset: { width: 0, height: 1 },
                    shadowOpacity: 0.04,
                    shadowRadius: 3,
                    elevation: 1,
                  }}
                >
                  <View
                    className="mr-3 h-10 w-10 items-center justify-center rounded-full"
                    style={{ backgroundColor: iconConfig.iconBg }}
                  >
                    <Ionicons
                      name={iconConfig.icon as keyof typeof Ionicons.glyphMap}
                      size={20}
                      color={iconConfig.iconColor}
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="text-body font-medium text-text-primary">
                      {suggestion.title}
                    </Text>
                    <Text className="text-caption text-text-secondary">
                      {formatTime(suggestion.suggestedTime, t)} · {formatRepeat(suggestion.repeatRule, t)}
                    </Text>
                  </View>
                  <View
                    className="h-6 w-6 items-center justify-center rounded-full"
                    style={
                      isSelected
                        ? { backgroundColor: colors.primary }
                        : { borderWidth: 2, borderColor: colors.outline }
                    }
                  >
                    {isSelected && (
                      <Ionicons name="checkmark" size={14} color={colors.onPrimary} />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        {/* Bottom actions */}
        <View className="px-5 pb-6">
          <PrimaryButton
            label={t.routineSetup.addSelected(selected.size)}
            onPress={handleAddSelected}
            loading={saving}
            disabled={selected.size === 0}
            icon={FORWARD_ARROW}
          />
          <Pressable
            accessibilityRole="button"
            onPress={handleSkip}
            className="mt-3 items-center py-3"
          >
            <Text className="text-button font-medium text-text-secondary">
              {t.common.skipForNow}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function formatTime(time: string, t: Messages): string {
  const [h, m] = time.split(":").map(Number);
  return t.dates.time(h, m);
}

function formatRepeat(rule: { type: string; weekdays?: number[] }, t: Messages): string {
  switch (rule.type) {
    case "daily":
      return t.routineSetup.repeat.daily;
    case "once":
      return t.routineSetup.repeat.once;
    case "weekdays":
      return rule.weekdays ? t.dates.weekdayList(rule.weekdays) : t.routineSetup.repeat.weekly;
    case "interval":
      return t.routineSetup.repeat.repeating;
    default:
      return "";
  }
}
