import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { CARD_SHADOW, SHEET_COLORS } from "./tokens";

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
  return (
    <View className="flex-row items-center px-3 pb-2">
      <View className="w-10">
        {onBack && <HeaderIconButton icon="chevron-back" label="Back" onPress={onBack} />}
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
        {right ?? (onClose && <HeaderIconButton icon="close" label="Close" onPress={onClose} />)}
      </View>
    </View>
  );
}

export function HeaderIconButton({
  icon,
  label,
  onPress,
  color = SHEET_COLORS.ink,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  color?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      className="h-10 w-10 items-center justify-center rounded-full active:opacity-60"
    >
      <Ionicons name={icon} size={24} color={color} />
    </Pressable>
  );
}

/**
 * A white card on the sheet. With a title it gets the section header: an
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
  return (
    <View
      className={`rounded-[20px] border border-card-line bg-white p-3.5 ${className}`}
      style={CARD_SHADOW}
    >
      {title ? (
        <View className="mb-3 flex-row items-start">
          {icon && (
            <MaterialCommunityIcons
              name={icon}
              size={20}
              color={SHEET_COLORS.primary}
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
  return (
    <View className={`flex-row gap-2.5 px-4 pt-3 ${compact ? "pb-1" : "pb-6"}`}>{children}</View>
  );
}
