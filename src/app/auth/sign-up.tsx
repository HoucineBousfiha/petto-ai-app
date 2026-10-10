import { useSignUp } from "@clerk/expo";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { AuthInput, FieldError } from "@/components/auth/AuthFields";
import { AuthHeading, AuthScreen, TermsNote } from "@/components/auth/AuthScreen";
import { goBackOr } from "@/components/auth/finish-auth";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useT } from "@/i18n";
import { FORWARD_ARROW } from "@/i18n/direction";
import { PASSWORD_MIN_LENGTH, translateAuthError } from "@/utils/auth-errors";

type Errors = Partial<Record<"email" | "username" | "password" | "confirm", string>>;

/**
 * A new account: the email, a username (shown on the profile, and usable to
 * sign in instead of the email) and the password twice. Clerk then emails a code, entered on the next screen.
 */
export default function SignUpScreen() {
  const { signUp, fetchStatus } = useSignUp();
  const t = useT();
  const usernameRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const busy = fetchStatus === "fetching";

  const showError = (error: unknown) => {
    const { field, message } = translateAuthError(error, t);
    if (field === "email" || field === "username" || field === "password") {
      setErrors({ [field]: message });
    } else {
      setFormError(message);
    }
  };

  const handleSignUp = async () => {
    const address = email.trim();
    const name = username.trim();
    const found: Errors = {};
    if (!address) found.email = t.authErrors.emailRequired;
    if (!name) found.username = t.authErrors.usernameRequired;
    if (password.length < PASSWORD_MIN_LENGTH) {
      found.password = t.authErrors.passwordTooShort(PASSWORD_MIN_LENGTH);
    } else if (confirm !== password) {
      found.confirm = t.authErrors.passwordsDontMatch;
    }
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return;

    // create() always starts a fresh attempt. password() would update one
    // already on this device (an earlier sign-up, or a Google or Apple one),
    // which Clerk refuses.
    const { error } = await signUp.create({ emailAddress: address, username: name, password });
    if (error) return showError(error);

    const sent = await signUp.verifications.sendEmailCode();
    if (sent.error) return showError(sent.error);
    router.push({ pathname: "/auth/verify", params: { flow: "sign-up", to: address } });
  };

  return (
    <AuthScreen>
      <View className="mt-2">
        <AuthHeading
          title={t.emailAuth.signUpTitle}
          subtitle={t.emailAuth.signUpSubtitle}
          icon="paw"
        />
      </View>

      <View className="mt-6 gap-3">
        <AuthInput
          icon="email-outline"
          label={t.emailAuth.email}
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => usernameRef.current?.focus()}
        />
        <AuthInput
          ref={usernameRef}
          icon="account-outline"
          label={t.emailAuth.username}
          hint={t.emailAuth.usernameHint}
          value={username}
          onChangeText={setUsername}
          error={errors.username}
          autoComplete="username-new"
          textContentType="username"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <AuthInput
          ref={passwordRef}
          icon="lock-outline"
          label={t.emailAuth.password}
          hint={t.authErrors.passwordTooShort(PASSWORD_MIN_LENGTH)}
          password
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => confirmRef.current?.focus()}
        />
        <AuthInput
          ref={confirmRef}
          icon="lock-check-outline"
          label={t.emailAuth.confirmPassword}
          password
          value={confirm}
          onChangeText={setConfirm}
          error={errors.confirm}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={() => void handleSignUp()}
        />
      </View>

      {formError && <FieldError message={formError} />}

      {/* Where Clerk's bot protection mounts its check. */}
      <View nativeID="clerk-captcha" />

      <PrimaryButton
        label={t.emailAuth.createAccount}
        icon={FORWARD_ARROW}
        loading={busy}
        className="mt-6"
        onPress={() => void handleSignUp()}
      />

      <View className="mt-5 flex-row flex-wrap items-center justify-center gap-1">
        <Text className="text-body text-text-secondary">{t.emailAuth.haveAccount}</Text>
        <Pressable
          accessibilityRole="link"
          onPress={() => goBackOr("/auth/sign-in")}
          hitSlop={8}
          className="active:opacity-60"
        >
          <Text className="text-body font-semibold text-primary">{t.emailAuth.signInInstead}</Text>
        </Pressable>
      </View>

      <View className="flex-1" />
      <View className="mt-8">
        <TermsNote />
      </View>
    </AuthScreen>
  );
}
