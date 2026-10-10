import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Pressable, View, type TextInputProps } from "react-native";
import { Text, TextInput } from "@/components/Text";
import type { SheetIconName } from "./SheetLayout";
import { useT } from "@/i18n";
import { BACK_CHEVRON, FORWARD_CHEVRON } from "@/i18n/direction";
import { useTheme } from "@/theme";

/** A choice shown as an icon over its label, in an even grid (activity types, pet types). */
export function ChoiceTile({
  icon,
  media,
  tall,
  wash,
  label,
  selected,
  onPress,
  accessibilityLabel,
}: {
  icon?: SheetIconName;
  /** Shown instead of the icon, about 30 wide: e.g. a pet type's avatar. */
  media?: ReactNode;
  /** Room for media about 40 wide, like a care type's illustration. */
  tall?: boolean;
  /**
   * Fills the tile with this colour, e.g. a care type's wash. Being selected
   * then shows as a primary border and a check, so the fill stays.
   */
  wash?: string;
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const onPrimary = selected && !wash;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`${tall ? "h-[74px]" : "h-16"} flex-1 items-center justify-center rounded-2xl px-1 ${
        wash
          ? "border-2"
          : selected
            ? "border border-primary bg-primary"
            : "border border-line bg-field"
      }`}
      // A wash tile keeps its fill when selected; its border shows instead.
      style={wash ? { backgroundColor: wash, borderColor: selected ? colors.primary : wash } : undefined}
    >
      {media ??
        (icon && (
          <MaterialCommunityIcons
            name={icon}
            size={24}
            color={onPrimary ? colors.onPrimary : colors.textPrimary}
          />
        ))}
      <Text
        numberOfLines={1}
        className={`mt-1 text-[12px] leading-4 ${
          onPrimary
            ? "font-medium text-white"
            : `text-text-primary ${selected ? "font-semibold" : "font-medium"}`
        }`}
      >
        {label}
      </Text>
      {wash && selected && (
        <View className="absolute right-1.5 top-1.5 h-[18px] w-[18px] items-center justify-center rounded-full bg-primary">
          <Ionicons name="checkmark" size={12} color={colors.onPrimary} />
        </View>
      )}
    </Pressable>
  );
}

/** One of a row of equal-width options (repeat, sex, meals per day). */
export function ChoicePill({
  label,
  selected,
  onPress,
  icon,
  suggested,
  tall,
  detail,
  accessibilityLabel,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: SheetIconName;
  /** Marks the option the app recommends with a sparkle. */
  suggested?: boolean;
  /** Room for a detail line; give every pill in the row it, so they line up. */
  tall?: boolean;
  /** A smaller line under the label, e.g. the clock time a heads-up goes out. Needs `tall`. */
  detail?: string;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      // A short pill is 31.5pt tall; this makes its touch area 44pt.
      hitSlop={tall ? undefined : { top: 7, bottom: 7 }}
      className={`${tall ? "h-[50px] rounded-2xl" : "h-9 rounded-full"} flex-1 items-center justify-center border px-2 ${
        selected ? "border-primary bg-primary" : "border-line bg-field"
      }`}
    >
      <View className="flex-row items-center gap-1">
        {suggested && (
          <Ionicons
            name="sparkles"
            size={12}
            color={selected ? colors.onPrimary : colors.accent}
          />
        )}
        {icon && (
          <MaterialCommunityIcons
            name={icon}
            size={15}
            color={selected ? colors.onPrimary : colors.textSecondary}
          />
        )}
        <Text
          numberOfLines={1}
          className={`text-caption font-semibold ${selected ? "text-white" : "text-text-primary"}`}
        >
          {label}
        </Text>
      </View>
      {detail ? (
        <Text
          numberOfLines={1}
          className={`text-[12px] font-medium leading-4 ${
            selected ? "text-on-primary/80" : "text-text-secondary"
          }`}
        >
          {detail}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** Lays out choices in rows of `perRow`, keeping a short last row the same width as the rest. */
export function ChoiceGrid<T>({
  items,
  perRow,
  renderItem,
  gap = "gap-2",
}: {
  items: T[];
  perRow: number;
  renderItem: (item: T) => ReactNode;
  gap?: "gap-2" | "gap-2.5";
}) {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += perRow) rows.push(items.slice(i, i + perRow));
  return (
    <View className={gap}>
      {rows.map((row, i) => (
        <View key={i} className={`flex-row ${gap}`}>
          {/* Each in an unpadded slot: a padded choice would otherwise grow wider than the filler slots. */}
          {row.map((item, k) => (
            <View key={k} className="flex-1 flex-row">
              {renderItem(item)}
            </View>
          ))}
          {Array.from({ length: perRow - row.length }, (_, k) => (
            <View key={`gap-${k}`} className="flex-1" />
          ))}
        </View>
      ))}
    </View>
  );
}

/** The label over a field inside a card. */
export function FieldLabel({ children }: { children: string }) {
  return (
    <Text className="mb-1.5 text-[13px] font-semibold leading-[18px] text-text-primary">
      {children}
    </Text>
  );
}

/** A text input with a leading icon; `multiline` makes it a notes box. */
export function SheetTextField({
  icon,
  trailing,
  multiline,
  style,
  ...input
}: TextInputProps & { icon?: SheetIconName; trailing?: ReactNode }) {
  const { colors } = useTheme();
  if (multiline) {
    return (
      <View className="rounded-input border border-line bg-field px-3.5">
        <TextInput
          multiline
          textAlignVertical="top"
          placeholderTextColor={colors.textMuted}
          className="min-h-[110px] py-3 text-body text-text-primary"
          style={style}
          {...input}
        />
      </View>
    );
  }
  return (
    <View className="h-11 flex-row items-center rounded-input border border-line bg-field px-3.5">
      {icon && <MaterialCommunityIcons name={icon} size={20} color={colors.textMuted} />}
      <TextInput
        placeholderTextColor={colors.textMuted}
        className={`flex-1 text-body text-text-primary ${icon ? "ml-2.5" : ""}`}
        // A line height inside a fixed-height input clips the text on Android.
        style={[{ lineHeight: undefined, paddingVertical: 0 }, style]}
        {...input}
      />
      {trailing}
    </View>
  );
}

/** A field that opens a picker: shows the value, or the placeholder until there is one. */
export function SheetSelectField({
  icon,
  value,
  placeholder,
  onPress,
  accessibilityLabel,
}: {
  icon: SheetIconName;
  value: string;
  placeholder: string;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      hitSlop={3}
      accessibilityRole="button"
      accessibilityLabel={value ? `${accessibilityLabel}: ${value}` : accessibilityLabel}
      onPress={onPress}
      className="h-11 flex-row items-center rounded-input border border-line bg-field px-3.5 active:opacity-80"
    >
      <MaterialCommunityIcons name={icon} size={20} color={colors.textMuted} />
      <Text
        numberOfLines={1}
        className={`ml-2.5 flex-1 text-body ${value ? "text-text-primary" : "text-text-muted"}`}
      >
        {value || placeholder}
      </Text>
      <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

/** A highlighted row showing a current choice; tapping it reveals the choices. */
export function SelectRow({
  icon,
  label,
  badge,
  expanded,
  onPress,
  accessibilityLabel,
  accessibilityHint,
}: {
  icon: SheetIconName;
  label: string;
  badge?: ReactNode;
  expanded?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ expanded }}
      onPress={onPress}
      className="flex-row items-center rounded-2xl border border-tint-line bg-tint px-4 py-3 active:opacity-80"
    >
      <MaterialCommunityIcons name={icon} size={20} color={colors.textPrimary} />
      <Text className="ml-3 flex-1 text-body font-medium text-text-primary">{label}</Text>
      {badge}
      <Ionicons
        name={expanded ? "chevron-down" : FORWARD_CHEVRON}
        size={18}
        color={colors.textSecondary}
      />
    </Pressable>
  );
}

/** "✨ Suggested", for the option the app recommends. */
export function SuggestedBadge() {
  const { colors } = useTheme();
  const t = useT();
  return (
    <View className="mr-2 flex-row items-center gap-1 rounded-full bg-card px-2 py-0.5">
      <Ionicons name="sparkles" size={10} color={colors.accent} />
      <Text className="text-[11px] font-semibold text-accent-text">{t.care.suggested}</Text>
    </View>
  );
}

/** A soft card with a lightbulb: what a choice means, or a hint about the form. */
export function TipCard({
  title,
  body,
  icon = "lightbulb-outline",
}: {
  title?: string;
  body: string;
  icon?: SheetIconName;
}) {
  const { colors } = useTheme();
  return (
    <View className="flex-row rounded-[18px] bg-tip px-4 py-3">
      <MaterialCommunityIcons name={icon} size={22} color={colors.tipIcon} />
      <View className="ml-3 flex-1 justify-center">
        {title ? (
          <Text className="text-caption font-semibold text-text-primary">{title}</Text>
        ) : null}
        <Text className={`text-caption text-text-secondary ${title ? "mt-1" : ""}`}>{body}</Text>
      </View>
    </View>
  );
}

/**
 * A tappable row in a sheet's list: something to do (take a photo, complete
 * an activity) or something to pick (a pet, a pet type).
 */
export function ActionRow({
  title,
  description,
  icon,
  iconColor,
  iconBg,
  leading,
  selected,
  dashed,
  compact,
  trailing = "chevron",
  onPress,
  accessibilityLabel,
}: {
  title: string;
  description?: string;
  icon?: SheetIconName;
  iconColor?: string;
  iconBg?: string;
  /** Replaces the icon, e.g. with a pet's photo. */
  leading?: ReactNode;
  selected?: boolean;
  /** For "add another" rows. */
  dashed?: boolean;
  /** Tighter rows for long lists. */
  compact?: boolean;
  trailing?: "chevron" | "check" | "none";
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const { colors, shadows } = useTheme();
  const border = selected
    ? "border-primary bg-tint"
    : dashed
      ? "border-dashed border-primary-light bg-field"
      : "border-card-line bg-card";
  const circle = compact ? "h-9 w-9" : "h-10 w-10";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      className={`flex-row items-center rounded-2xl border px-3.5 active:opacity-80 ${border} ${
        compact ? "py-2" : "py-3"
      }`}
      style={selected || dashed ? undefined : shadows.card}
    >
      {leading ??
        (icon && (
          <View
            className={`${circle} items-center justify-center rounded-full`}
            style={{ backgroundColor: iconBg ?? colors.tint }}
          >
            <MaterialCommunityIcons name={icon} size={compact ? 18 : 20} color={iconColor ?? colors.primary} />
          </View>
        ))}
      <View className="ml-3 flex-1">
        <Text
          numberOfLines={1}
          className={`font-semibold ${compact ? "text-caption" : "text-body"} ${
            dashed ? "text-primary" : "text-text-primary"
          }`}
        >
          {title}
        </Text>
        {description ? (
          <Text numberOfLines={1} className="text-[12px] leading-4 text-text-secondary">
            {description}
          </Text>
        ) : null}
      </View>
      {trailing === "check" && selected && (
        <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
      )}
      {trailing === "chevron" && (
        <Ionicons
          name={FORWARD_CHEVRON}
          size={18}
          color={dashed ? colors.primary : colors.textMuted}
        />
      )}
    </Pressable>
  );
}

/** A small round button on a card, like the time stepper's arrows. */
export function CircleIconButton({
  icon,
  label,
  onPress,
  size = "md",
  disabled,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  size?: "sm" | "md";
  disabled?: boolean;
}) {
  const { colors, shadows } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={size === "sm" ? 6 : 0}
      className={`${size === "sm" ? "h-8 w-8" : "h-10 w-10"} items-center justify-center rounded-full border border-card-line bg-card active:opacity-70 ${disabled ? "opacity-40" : ""}`}
      style={shadows.raised}
    >
      <Ionicons name={icon} size={size === "sm" ? 16 : 20} color={colors.textPrimary} />
    </Pressable>
  );
}

/**
 * A value on an inset track between two round arrows, like the time on the
 * New Activity sheet: the arrows nudge it, and tapping it picks it exactly.
 */
export function Stepper({
  children,
  previousLabel,
  nextLabel,
  onPrevious,
  onNext,
  previousDisabled,
  nextDisabled,
  onPress,
  accessibilityLabel,
  accessibilityHint,
}: {
  children: ReactNode;
  previousLabel: string;
  nextLabel: string;
  onPrevious: () => void;
  onNext: () => void;
  previousDisabled?: boolean;
  nextDisabled?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
}) {
  return (
    <View className="flex-row items-center rounded-full border border-card-line bg-well p-1">
      <CircleIconButton
        icon={BACK_CHEVRON}
        label={previousLabel}
        onPress={onPrevious}
        disabled={previousDisabled}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        className="flex-1 flex-row items-center justify-center active:opacity-70"
      >
        {children}
      </Pressable>
      <CircleIconButton
        icon={FORWARD_CHEVRON}
        label={nextLabel}
        onPress={onNext}
        disabled={nextDisabled}
      />
    </View>
  );
}

/** The outlined partner to PrimaryButton, for Back, Clear and Cancel; `danger` for Delete. */
export function SecondaryButton({
  label,
  onPress,
  icon,
  tone = "default",
  accessibilityLabel,
  className = "",
}: {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: "default" | "danger";
  accessibilityLabel?: string;
  className?: string;
}) {
  const { colors } = useTheme();
  const danger = tone === "danger";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      className={`h-14 flex-row items-center justify-center gap-1.5 rounded-full border bg-card px-6 active:opacity-80 ${
        danger ? "border-danger-line" : "border-line"
      } ${className}`}
    >
      {icon && (
        <Ionicons name={icon} size={18} color={danger ? colors.error : colors.textPrimary} />
      )}
      <Text className={`text-button font-semibold ${danger ? "text-error" : "text-text-primary"}`}>
        {label}
      </Text>
    </Pressable>
  );
}
