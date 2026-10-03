import { Ionicons } from "@expo/vector-icons";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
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
import { CARE_TYPE_ICONS } from "@/server/care/types";
import type { CareType } from "@/server/care/types";

export default function RoutineSetupScreen() {
  const { petId, name, photoUrl } = useLocalSearchParams<{
    petId: string;
    name: string;
    photoUrl?: string;
  }>();
  const petName = name || "your pet";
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

  const getIcon = (type: string) => {
    const config = CARE_TYPE_ICONS[type as CareType];
    return config ?? CARE_TYPE_ICONS.custom;
  };

  if (loading && suggestions.length === 0) {
    return (
      <ScreenBackground>
        <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
        <StatusBar style="dark" />
        <SafeAreaView className="flex-1 items-center justify-center" edges={["top", "bottom"]}>
          <ActivityIndicator size="large" color="#af674d" />
          <Text className="mt-4 text-body text-text-secondary">
            Preparing suggestions for {petName}...
          </Text>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  if (error && suggestions.length === 0) {
    return (
      <ScreenBackground>
        <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
        <StatusBar style="dark" />
        <SafeAreaView className="flex-1 items-center justify-center px-8" edges={["top", "bottom"]}>
          <Ionicons name="alert-circle-outline" size={48} color="#E36A5A" />
          <Text className="mt-4 text-h2 font-semibold text-text-primary">
            Something went wrong
          </Text>
          <Text className="mt-2 text-center text-body text-text-secondary">
            {error}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={handleSkip}
            className="mt-6 rounded-full bg-primary px-8 py-3"
          >
            <Text className="text-button font-medium text-white">
              Skip for now
            </Text>
          </Pressable>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View className="px-5 pb-2 pt-6">
            <Text className="text-h1 font-bold text-text-primary">
              Let{"'"}s set up {petName}{"'"}s routine
            </Text>
            <Text className="mt-2 text-body text-text-secondary">
              We suggest these care activities based on {petName}{"'"}s profile.
              Select what works for you.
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
                  accessibilityLabel={`${suggestion.title} at ${formatTime(suggestion.suggestedTime)}`}
                  onPress={() => toggleSelection(suggestion.id)}
                  className="mb-3 flex-row items-center rounded-card bg-white px-4 py-4"
                  style={{
                    borderWidth: isSelected ? 2 : 1,
                    borderColor: isSelected ? "#af674d" : "#F0EDE8",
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
                      {formatTime(suggestion.suggestedTime)} · {formatRepeat(suggestion.repeatRule)}
                    </Text>
                  </View>
                  <View
                    className="h-6 w-6 items-center justify-center rounded-full"
                    style={
                      isSelected
                        ? { backgroundColor: "#af674d" }
                        : { borderWidth: 2, borderColor: "#D1D5DB" }
                    }
                  >
                    {isSelected && (
                      <Ionicons name="checkmark" size={14} color="#FFFFFF" />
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
            label={`Add selected (${selected.size})`}
            onPress={handleAddSelected}
            loading={saving}
            disabled={selected.size === 0}
            icon="arrow-forward"
          />
          <Pressable
            accessibilityRole="button"
            onPress={handleSkip}
            className="mt-3 items-center py-3"
          >
            <Text className="text-button font-medium text-text-secondary">
              Skip for now
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function formatTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const displayH = h % 12 || 12;
  return `${displayH}:${String(m).padStart(2, "0")} ${period}`;
}

function formatRepeat(rule: { type: string; weekdays?: number[] }): string {
  switch (rule.type) {
    case "daily":
      return "Daily";
    case "once":
      return "Once";
    case "weekdays": {
      const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      return rule.weekdays?.map((d) => days[d]).join(", ") ?? "Weekly";
    }
    case "interval":
      return "Repeating";
    default:
      return "";
  }
}
