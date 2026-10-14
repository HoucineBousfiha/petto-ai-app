import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import { useT } from "@/i18n";
import { BACK_CHEVRON } from "@/i18n/direction";
import { useTheme } from "@/theme";
import { CONTENT_COLUMN } from "@/theme/layout";

export type SheetIconName = keyof typeof MaterialCommunityIcons.glyphMap;

/**
 * The top of every sheet: a centered title, a back chevron on the left when
 * there's somewhere to go back to, and a close button on the right (or
 * another action in its place).
 */
export function SheetHeader({
  title,
  subtitle,
  onBack,
  onClose,
  right,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  onClose?: () => void;
  /** Replaces the close button, e.g. an edit toggle. */
  right?: ReactNode;
}) {
  const t = useT();
  return (
    // Kept to the content column, like SheetFooter, for a sheet's layout used as a screen.
    <View className={`flex-row items-center px-3 pb-2 ${CONTENT_COLUMN}`}>
      <View className="w-10">
        {onBack && <HeaderIconButton icon={BACK_CHEVRON} label={t.common.back} onPress={onBack} />}
      </View>
      <View className="flex-1 items-center px-2">
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          className="text-[18px] font-bold leading-6 text-text-primary"
        >
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} className="text-[12px] leading-4 text-text-secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View className="w-10 items-end">
        {right ?? (onClose && <HeaderIconButton icon="close" label={t.common.close} onPress={onClose} />)}
      </View>
    </View>
  );
}

export function HeaderIconButton({
  icon,
  label,
  onPress,
  color,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  color?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      className="h-10 w-10 items-center justify-center rounded-full active:opacity-60"
    >
      <Ionicons name={icon} size={24} color={color ?? colors.textPrimary} />
    </Pressable>
  );
}

/**
 * A card on the sheet. With a title it gets the section header: an
 * icon, the title, a one-line subtitle, and an optional accessory on the right.
 */
export function SheetCard({
  icon,
  title,
  subtitle,
  accessory,
  children,
  className = "",
}: {
  icon?: SheetIconName;
  title?: string;
  subtitle?: string;
  accessory?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const { colors, shadows } = useTheme();
  return (
    <View
      className={`rounded-[20px] border border-card-line bg-card p-3.5 ${className}`}
      style={shadows.card}
    >
      {title ? (
        <View className="mb-3 flex-row items-start">
          {icon && (
            <MaterialCommunityIcons
              name={icon}
              size={20}
              color={colors.primary}
              style={{ marginTop: 1, marginRight: 10 }}
            />
          )}
          <View className="flex-1">
            <Text
              accessibilityRole="header"
              className="text-[16px] font-bold leading-[21px] text-text-primary"
            >
              {title}
            </Text>
            {subtitle ? (
              <Text className="text-[12px] leading-4 text-text-secondary">{subtitle}</Text>
            ) : null}
          </View>
          {accessory}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/**
 * The bottom of a sheet, holding its main button(s). `compact` is for the
 * shorter sheets, which already pad their own bottom edge.
 */
export function SheetFooter({ children, compact }: { children: ReactNode; compact?: boolean }) {
  // Kept to the content column, so on a screen (not a sheet) an iPad doesn't stretch its buttons.
  return (
    <View className={`flex-row gap-2.5 px-4 pt-3 ${compact ? "pb-1" : "pb-6"} ${CONTENT_COLUMN}`}>{children}</View>
  );
}
