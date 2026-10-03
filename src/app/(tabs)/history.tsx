import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { useMemo } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { TabTransitionView } from "@/components/TabTransitionView";
import { usePets } from "@/hooks/use-pets";
import { useActivePet } from "@/hooks/use-active-pet";
import { useCareLogs, type CareLogData } from "@/hooks/use-care";
import { CARE_TYPE_ICONS } from "@/server/care/types";
import type { CareType } from "@/server/care/types";

function getIconConfig(type: string) {
  return CARE_TYPE_ICONS[type as CareType] ?? CARE_TYPE_ICONS.custom;
}

function formatTime(dateStr: string): string {
  const d = new Date(dateStr);
  const h = d.getHours();
  const m = d.getMinutes();
  const period = h >= 12 ? "PM" : "AM";
  const displayH = h % 12 || 12;
  return `${displayH}:${String(m).padStart(2, "0")} ${period}`;
}

function formatDateHeader(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  const diffMs = today.getTime() - target.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";

  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  if (diffDays < 7) return days[date.getDay()];
  return `${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

function groupByDate(logs: CareLogData[]): { date: string; label: string; logs: CareLogData[] }[] {
  const groups = new Map<string, CareLogData[]>();

  for (const log of logs) {
    const d = new Date(log.scheduledAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const existing = groups.get(key);
    if (existing) {
      existing.push(log);
    } else {
      groups.set(key, [log]);
    }
  }

  return Array.from(groups.entries()).map(([date, items]) => ({
    date,
    label: formatDateHeader(items[0].scheduledAt),
    logs: items,
  }));
}

export default function HistoryScreen() {
  const { pets } = usePets();
  const { activePetId } = useActivePet();

  const currentPet =
    pets.find((p) => p.id === activePetId) ?? pets[pets.length - 1] ?? null;

  const { logs, loading, error, refetch } = useCareLogs(currentPet?.id ?? null);

  const grouped = useMemo(() => groupByDate(logs), [logs]);

  const hasLogs = logs.length > 0;

  return (
    <ScreenBackground>
      <TabTransitionView tabName="history">
        <StatusBar style="dark" />
        <SafeAreaView className="flex-1" edges={["top"]}>
          {/* Header */}
          <View className="flex-row items-center justify-between px-5 pb-4 pt-3">
            <Text className="text-h1 font-bold text-text-primary">History</Text>
            {pets.length > 1 && currentPet && (
              <View className="flex-row items-center gap-1.5 rounded-full px-3 py-1.5"
                style={{ backgroundColor: "#FDF0ED" }}
              >
                <Ionicons name="paw" size={14} color="#af674d" />
                <Text className="text-caption font-semibold" style={{ color: "#af674d" }}>
                  {currentPet.name}
                </Text>
              </View>
            )}
          </View>


          <Animated.View key={currentPet?.id ?? "none"} entering={FadeIn.duration(200)} className="flex-1">
          {loading ? (
            <View className="flex-1 items-center justify-center">
              <ActivityIndicator size="large" color="#af674d" />
            </View>
          ) : error ? (
            <View className="flex-1 items-center justify-center px-8">
              <Ionicons name="alert-circle-outline" size={48} color="#E36A5A" />
              <Text className="mt-4 text-h2 font-semibold text-text-primary">
                Something went wrong
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={refetch}
                className="mt-4 rounded-full bg-primary px-6 py-2.5"
              >
                <Text className="text-button font-medium text-white">Retry</Text>
              </Pressable>
            </View>
          ) : !hasLogs ? (
            <View className="flex-1 items-center justify-center px-8">
              <View
                className="h-20 w-20 items-center justify-center rounded-full"
                style={{ backgroundColor: "#F0C9B8" }}
              >
                <Ionicons name="time-outline" size={40} color="#af674d" />
              </View>
              <Text className="mt-5 text-h2 font-semibold text-text-primary">
                No history yet
              </Text>
              <Text className="mt-2 text-center text-body text-text-secondary">
                {"Completed and skipped care activities\nwill appear here."}
              </Text>
            </View>
          ) : (
            <ScrollView
              className="flex-1"
              contentContainerStyle={{ paddingBottom: 100 }}
              showsVerticalScrollIndicator={false}
            >
              {grouped.map((group) => (
                <View key={group.date} className="px-5">
                  <Text className="mb-2 mt-5 text-caption font-semibold uppercase text-text-secondary">
                    {group.label}
                  </Text>
                  {group.logs.map((log) => {
                    const iconConfig = getIconConfig(log.type);
                    const isCompleted = log.status === "completed";

                    return (
                      <View
                        key={log.id}
                        className="mb-2 flex-row items-center rounded-card bg-white px-4 py-3.5"
                        style={{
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
                            {log.title}
                          </Text>
                          <Text className="text-caption text-text-secondary">
                            {formatTime(log.scheduledAt)}
                            {log.notes ? ` · ${log.notes}` : ""}
                          </Text>
                        </View>
                        <View
                          className="h-7 w-7 items-center justify-center rounded-full"
                          style={{
                            backgroundColor: isCompleted ? "#6B8F71" : "#F6F4EE",
                          }}
                        >
                          <Ionicons
                            name={isCompleted ? "checkmark" : "close"}
                            size={14}
                            color={isCompleted ? "#FFFFFF" : "#6B7280"}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
          )}
          </Animated.View>
        </SafeAreaView>
      </TabTransitionView>
    </ScreenBackground>
  );
}
