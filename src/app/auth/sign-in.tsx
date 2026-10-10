import { useSignIn } from "@clerk/expo";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { AppImage } from "@/components/AppImage";
import { AuthInput, FieldError } from "@/components/auth/AuthFields";
import { AuthHeading, AuthScreen, OrDivider, TermsNote } from "@/components/auth/AuthScreen";
import { finishAuth } from "@/components/auth/finish-auth";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useT } from "@/i18n";
import { FORWARD_ARROW } from "@/i18n/direction";
import { translateAuthError } from "@/utils/auth-errors";

type Errors = { identifier?: string; password?: string };

/** Signing in with an email or a username, and the password. */
export default function SignInScreen() {
  const { signIn, fetchStatus } = useSignIn();
  const t = useT();
  const passwordRef = useRef<TextInput>(null);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const busy = fetchStatus === "fetching";

  const showError = (error: unknown) => {
    const { field, message } = translateAuthError(error, t);
    if (field === "identifier" || field === "password") setErrors({ [field]: message });
    else setFormError(message);
  };

  const handleSignIn = async () => {
    const id = identifier.trim();
    const found: Errors = {};
    if (!id) found.identifier = t.authErrors.identifierRequired;
    if (!password) found.password = t.authErrors.passwordRequired;
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return;

    const { error } = await signIn.password({ identifier: id, password });
    if (error) return showError(error);

    if (signIn.status === "complete") {
      const done = await finishAuth(signIn);
      if (done.error) showError(done.error);
      return;
    }

    // A sign-in from a new device, or with two-step verification on, asks
    // for a code from the account's email.
    if (signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") {
      const emailFactor = signIn.supportedSecondFactors.find((f) => f.strategy === "email_code");
      if (emailFactor) {
        const sent = await signIn.mfa.sendEmailCode();
        if (sent.error) return showError(sent.error);
        router.push({
          pathname: "/auth/verify",
          params: {
            flow: "sign-in",
            to: "safeIdentifier" in emailFactor ? emailFactor.safeIdentifier : "",
          },
        });
        return;
      }
    }
    setFormError(t.common.pleaseTryAgain);
  };

  return (
    <AuthScreen>
      <View className="items-center">
        <AppImage
          name="app-logo-text"
          accessible
          accessibilityLabel={t.auth.logo}
          className="h-[84px] w-[84px]"
          contentFit="contain"
        />
        <Text className="mt-2 text-caption font-medium text-text-secondary">
          {t.emailAuth.brandLine}
        </Text>
      </View>

      <View className="mt-8">
        <AuthHeading
          title={t.emailAuth.signInTitle}
          subtitle={t.emailAuth.signInSubtitle}
          icon="hand-left-outline"
        />
      </View>

      <View className="mt-6 gap-3">
        <AuthInput
          icon="account-outline"
          label={t.emailAuth.identifier}
          value={identifier}
          onChangeText={setIdentifier}
          error={errors.identifier}
          keyboardType="email-address"
          autoComplete="username"
          textContentType="username"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <AuthInput
          ref={passwordRef}
          icon="lock-outline"
          label={t.emailAuth.password}
          password
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => void handleSignIn()}
        />
      </View>

      {formError && <FieldError message={formError} />}

      <Pressable
        accessibilityRole="link"
        onPress={() =>
          router.push({
            pathname: "/auth/forgot-password",
            params: { identifier: identifier.trim() },
          })
        }
        hitSlop={8}
        className="mt-3 self-end active:opacity-60"
      >
        <Text className="text-caption font-semibold text-primary">
          {t.forgotPassword.link}
        </Text>
      </Pressable>

      <PrimaryButton
        label={t.emailAuth.signIn}
        icon={FORWARD_ARROW}
        loading={busy}
        className="mt-5"
        onPress={() => void handleSignIn()}
      />

      <View className="mt-6">
        <OrDivider />
      </View>

      <View className="mt-5 flex-row flex-wrap items-center justify-center gap-1">
        <Text className="text-body text-text-secondary">{t.emailAuth.noAccount}</Text>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push("/auth/sign-up")}
          hitSlop={8}
          className="active:opacity-60"
        >
          <Text className="text-body font-semibold text-primary">{t.emailAuth.createOne}</Text>
        </Pressable>
      </View>

      <View className="flex-1" />
      <View className="mt-8">
        <TermsNote />
      </View>
    </AuthScreen>
  );
}
