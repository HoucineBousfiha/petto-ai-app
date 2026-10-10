import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Pressable, View, type TextInputProps } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { FieldLabel, SheetTextField, type SheetIconName } from "@/components/sheet";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";

/** How long the owner waits before asking for another code, in seconds. */
const RESEND_AFTER = 30;
export const CODE_LENGTH = 6;

/** A labelled sheet field with its error, or its hint when there's no error, underneath. */
export function AuthField({
  label,
  error,
  hint,
  children,
  className = "",
}: {
  label: string;
  error?: string | null;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <View className={className}>
      <FieldLabel>{label}</FieldLabel>
      {children}
      {error ? <FieldError message={error} /> : hint ? <FieldHint text={hint} /> : null}
    </View>
  );
}

export function FieldError({ message, centered }: { message: string; centered?: boolean }) {
  return (
    <Text
      accessibilityLiveRegion="polite"
      className={`mt-1.5 text-[12px] leading-4 text-error ${centered ? "text-center" : ""}`}
    >
      {message}
    </Text>
  );
}

function FieldHint({ text }: { text: string }) {
  return <Text className="mt-1.5 text-[12px] leading-4 text-text-secondary">{text}</Text>;
}

/** The eye button that shows or hides a password. */
function RevealButton({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={visible ? t.emailAuth.hidePassword : t.emailAuth.showPassword}
      onPress={onToggle}
      hitSlop={8}
      className="ml-2 active:opacity-60"
    >
      <Ionicons name={visible ? "eye-off-outline" : "eye-outline"} size={20} color={colors.textMuted} />
    </Pressable>
  );
}

/** A password field for a sheet, with the eye button. */
export function PasswordField(input: TextInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <SheetTextField
      icon="lock-outline"
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      trailing={<RevealButton visible={visible} onToggle={() => setVisible((v) => !v)} />}
      {...input}
    />
  );
}

/**
 * A full-screen auth field: tall, with a leading icon, outlined in the brand
 * colour while typed in and in red when it has an error. `password` hides
 * what's typed behind the eye button.
 */
export function AuthInput({
  ref,
  icon,
  label,
  error,
  hint,
  password,
  ...input
}: TextInputProps & {
  ref?: React.Ref<TextInput>;
  icon: SheetIconName;
  /** The placeholder, and what screen readers call the field. */
  label: string;
  error?: string | null;
  hint?: string;
  password?: boolean;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const border = error ? "border-error" : focused ? "border-primary" : "border-line";

  return (
    <View>
      <View className={`h-14 flex-row items-center rounded-card border bg-field px-4 ${border}`}>
        <MaterialCommunityIcons
          name={icon}
          size={20}
          color={focused ? colors.primary : colors.textMuted}
        />
        <TextInput
          ref={ref}
          placeholder={label}
          accessibilityLabel={label}
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry={password && !visible}
          className="ml-3 flex-1 text-body text-text-primary"
          // A line height inside a fixed-height input clips the text on Android.
          style={{ lineHeight: undefined, paddingVertical: 0 }}
          {...input}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
        />
        {password && <RevealButton visible={visible} onToggle={() => setVisible((v) => !v)} />}
      </View>
      {error ? (
        <FieldError message={error} />
      ) : hint ? (
        <View className="px-1">
          <FieldHint text={hint} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * The emailed code as six boxes. One hidden input takes the typing (and the
 * code iOS offers from Mail); the boxes show it. `onComplete` fires once all
 * six digits are in.
 */
export function CodeBoxes({
  value,
  onChange,
  onComplete,
  error,
  disabled,
}: {
  value: string;
  onChange: (code: string) => void;
  onComplete: (code: string) => void;
  error?: boolean;
  disabled?: boolean;
}) {
  const t = useT();
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(true);

  const handleChange = (text: string) => {
    const digits = text.replace(/\D/g, "").slice(0, CODE_LENGTH);
    onChange(digits);
    if (digits.length === CODE_LENGTH) onComplete(digits);
  };

  return (
    <Pressable onPress={() => inputRef.current?.focus()} accessible={false}>
      {/* Codes read left to right, in Arabic too. */}
      <View className="flex-row justify-center gap-2" style={{ direction: "ltr" }}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const digit = value[i] ?? "";
          const active = focused && !disabled && i === Math.min(value.length, CODE_LENGTH - 1);
          const border = error
            ? "border-error"
            : active
              ? "border-primary"
              : digit
                ? "border-primary/40"
                : "border-line";
          return (
            <View
              key={i}
              className={`h-14 max-w-[52px] flex-1 items-center justify-center rounded-input border bg-field ${border} ${active ? "border-2" : ""}`}
            >
              <Text className="text-h2 font-bold text-text-primary">{digit}</Text>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={handleChange}
        editable={!disabled}
        autoFocus
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={CODE_LENGTH}
        accessibilityLabel={t.emailAuth.code}
        caretHidden
        // Covers the boxes, invisible, so a tap anywhere on them types into it.
        className="absolute inset-0 text-transparent"
        style={{ opacity: 0.02 }}
      />
    </Pressable>
  );
}

/**
 * "Didn't receive the code?" with a countdown, then a link that sends a new
 * one and starts the countdown again.
 */
export function ResendTimer({
  onResend,
  disabled,
}: {
  onResend: () => Promise<boolean>;
  disabled?: boolean;
}) {
  const t = useT();
  const [secondsLeft, setSecondsLeft] = useState(RESEND_AFTER);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const handlePress = async () => {
    setSending(true);
    const ok = await onResend();
    setSending(false);
    setSent(ok);
    if (ok) setSecondsLeft(RESEND_AFTER);
  };

  const time = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;

  return (
    <View className="items-center">
      <Text className="text-caption text-text-secondary">
        {sent && secondsLeft > 0 ? t.emailAuth.codeResent : t.emailAuth.didntReceive}
      </Text>
      {secondsLeft > 0 ? (
        <Text className="mt-1 text-[14px] font-semibold leading-5 text-text-muted">
          {t.emailAuth.resendIn(time)}
        </Text>
      ) : (
        <Pressable
          accessibilityRole="button"
          disabled={disabled || sending}
          onPress={() => void handlePress()}
          hitSlop={10}
          className="mt-1 active:opacity-60"
        >
          <Text className="text-[14px] font-semibold leading-5 text-primary">
            {t.emailAuth.resendCode}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
