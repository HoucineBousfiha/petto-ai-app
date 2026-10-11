import { useAuth } from "@clerk/expo";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { SparkleIcon } from "phosphor-react-native/src/icons/Sparkle";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import { useEntitlement } from "@/hooks/use-entitlement";
import { useT } from "@/i18n";
import { FORWARD_CHEVRON } from "@/i18n/direction";
import { userKey } from "@/offline/user-storage";
import { useTheme } from "@/theme";
import { openManageSubscription, openPaywall } from "@/utils/paywall";
import { planDateLine } from "./ManageSubscriptionSheet";

/**
 * PETTO Plus in the side menu, under the profile: what Plus adds (on Free) or
 * the plan's date (on Plus), with a "New" badge until the owner has opened
 * it once. `onNavigate` closes the menu, then runs what it's given.
 */
export function PlusMenuRow({ onNavigate }: { onNavigate: (open: () => void) => void }) {
  const t = useT();
  const { colors } = useTheme();
  const { userId } = useAuth();
  const { entitlement, plan } = useEntitlement();
  const plus = plan === "plus";
  // Shown until the owner opens it; remembered per owner and cleared on sign-out.
  const [isNew, setIsNew] = useState(false);
  const key = userId ? userKey(userId, "plus-menu-seen") : null;

  useEffect(() => {
    if (!key) return;
    let alive = true;
    AsyncStorage.getItem(key)
      .then((seen) => alive && setIsNew(!seen))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);

  const detail = (plus && entitlement ? planDateLine(t, entitlement) : null) ?? (plus ? t.plus.active : t.menu.plusHint);
  const label = t.menu.plus;

  const onPress = () => {
    if (key && isNew) {
      setIsNew(false);
      void AsyncStorage.setItem(key, "1").catch(() => {});
    }
    onNavigate(plus ? openManageSubscription : () => openPaywall());
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${isNew ? t.menu.withNew(label) : label}, ${detail}`}
      onPress={onPress}
      className="mb-2.5 flex-row items-center overflow-hidden rounded-card border border-card-line bg-card px-4 py-3.5 active:opacity-80"
    >
      <View className="h-9 w-9 items-center justify-center rounded-full bg-accent-tint">
        <SparkleIcon size={20} color={colors.accentText} weight="fill" />
      </View>
      <View className="ml-3 flex-1">
        <Text className="text-body font-medium text-text-primary">{label}</Text>
        <Text numberOfLines={1} className="text-[12px] leading-[16px] text-text-secondary">
          {detail}
        </Text>
      </View>
      {isNew ? (
        <View className="mr-2 rounded-full bg-primary px-2.5 py-1">
          <Text className="text-[11px] font-bold leading-[14px] text-on-primary">{t.menu.newBadge}</Text>
        </View>
      ) : null}
      <Ionicons name={FORWARD_CHEVRON} size={18} color={colors.textMuted} />
    </Pressable>
  );
}
