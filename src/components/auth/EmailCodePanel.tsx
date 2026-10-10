import { ActivityIndicator, View } from "react-native";
import { Text } from "@/components/Text";
import { AppImage } from "@/components/AppImage";
import { useT } from "@/i18n";
import { useTheme } from "@/theme";
import { CodeBoxes, CODE_LENGTH, FieldError, ResendTimer } from "./AuthFields";

/**
 * "Check your email": the envelope, where the code went, six boxes for it and
 * the resend countdown. Shared by the sign-up and sign-in code screen and by
 * Change password's confirmation.
 */
export function EmailCodePanel({
  to,
  note,
  code,
  onChange,
  onComplete,
  onResend,
  error,
  busy,
}: {
  /** The address the code went to; without it, "your email". */
  to?: string | null;
  /** A line under the address saying why a code is needed. */
  note?: string;
  code: string;
  onChange: (code: string) => void;
  onComplete: (code: string) => void;
  onResend: () => Promise<boolean>;
  error?: string | null;
  busy?: boolean;
}) {
  const { colors } = useTheme();
  const t = useT();
  return (
    <View>
      <View className="items-center pt-4">
        <AppImage
          name="verify-email-illustration"
          className="h-[118px] w-[220px]"
          contentFit="contain"
        />
        <Text
          accessibilityRole="header"
          className="mt-6 text-center text-h1 font-bold text-text-primary"
        >
          {t.emailAuth.checkEmailTitle}
        </Text>
        <Text className="mt-3 text-center text-body text-text-secondary">
          {to ? t.emailAuth.codeSentToLabel : t.emailAuth.codeSentToYourEmail}
        </Text>
        {to ? (
          <Text className="mt-0.5 text-center text-body font-semibold text-text-primary">{to}</Text>
        ) : null}
        {note ? (
          <Text className="mt-3 text-center text-caption text-text-secondary">{note}</Text>
        ) : null}
      </View>

      <View className="mt-8">
        <CodeBoxes
          value={code}
          onChange={onChange}
          onComplete={onComplete}
          error={!!error}
          disabled={busy}
        />
        <View className="mt-3 min-h-[20px] items-center">
          {busy && code.length === CODE_LENGTH ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : error ? (
            <FieldError message={error} centered />
          ) : null}
        </View>
      </View>

      <View className="mt-6">
        <ResendTimer onResend={onResend} disabled={busy} />
      </View>
    </View>
  );
}
