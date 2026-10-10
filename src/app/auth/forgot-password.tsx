import { useSignIn } from "@clerk/expo";
import { useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { AuthInput, FieldError } from "@/components/auth/AuthFields";
import { AuthHeading, AuthScreen } from "@/components/auth/AuthScreen";
import { EmailCodePanel } from "@/components/auth/EmailCodePanel";
import { finishAuth, goBackOr } from "@/components/auth/finish-auth";
import { PrimaryButton } from "@/components/PrimaryButton";
import { useT } from "@/i18n";
import { FORWARD_ARROW } from "@/i18n/direction";
import { PASSWORD_MIN_LENGTH, translateAuthError } from "@/utils/auth-errors";

type Step = "identifier" | "code" | "password";
type Errors = Partial<Record<"identifier" | "password" | "confirm", string>>;

/**
 * A forgotten password: the owner's email or username, then the code Clerk
 * emails to the account, then a new password twice. Saving it signs them in
 * and signs out their other devices. `identifier` carries over what was typed
 * on sign-in.
 */
export default function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ identifier?: string }>();
  const { signIn, fetchStatus } = useSignIn();
  const t = useT();
  const confirmRef = useRef<TextInput>(null);
  const [step, setStep] = useState<Step>("identifier");
  const [identifier, setIdentifier] = useState(params.identifier ?? "");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const busy = fetchStatus === "fetching";

  const handleSendCode = async () => {
    const id = identifier.trim();
    setFormError(null);
    if (!id) {
      setErrors({ identifier: t.authErrors.identifierRequired });
      return;
    }
    setErrors({});

    const created = await signIn.create({ identifier: id });
    if (created.error) {
      const { field, message } = translateAuthError(created.error, t);
      if (field === "identifier") setErrors({ identifier: message });
      else setFormError(message);
      return;
    }
    // An account that only signs in with Google or Apple has no password to reset.
    const resetFactor = signIn.supportedFirstFactors.find(
      (f) => f.strategy === "reset_password_email_code",
    );
    if (!resetFactor) {
      setFormError(t.authErrors.useSocial);
      return;
    }
    const sent = await signIn.resetPasswordEmailCode.sendCode();
    if (sent.error) {
      setFormError(translateAuthError(sent.error, t).message);
      return;
    }
    setSentTo("safeIdentifier" in resetFactor ? resetFactor.safeIdentifier : null);
    setCode("");
    setCodeError(null);
    setStep("code");
  };

  const handleVerify = async (entered: string) => {
    setCodeError(null);
    const { error } = await signIn.resetPasswordEmailCode.verifyCode({ code: entered });
    if (!error && signIn.status === "needs_new_password") {
      setStep("password");
      return;
    }
    setCodeError(error ? translateAuthError(error, t).message : t.common.pleaseTryAgain);
    // Clears the boxes for another try.
    setCode("");
  };

  const handleResend = async () => {
    setCodeError(null);
    const { error } = await signIn.resetPasswordEmailCode.sendCode();
    if (error) setCodeError(translateAuthError(error, t).message);
    return !error;
  };

  const handleSave = async () => {
    const found: Errors = {};
    if (password.length < PASSWORD_MIN_LENGTH) {
      found.password = t.authErrors.passwordTooShort(PASSWORD_MIN_LENGTH);
    } else if (confirm !== password) {
      found.confirm = t.authErrors.passwordsDontMatch;
    }
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length) return;

    const { error } = await signIn.resetPasswordEmailCode.submitPassword({
      password,
      signOutOfOtherSessions: true,
    });
    if (error) {
      const { field, message } = translateAuthError(error, t);
      if (field === "password") setErrors({ password: message });
      else setFormError(message);
      return;
    }
    if (signIn.status === "complete") {
      const done = await finishAuth(signIn);
      if (done.error) setFormError(translateAuthError(done.error, t).message);
      return;
    }
    setFormError(t.common.pleaseTryAgain);
  };

  /** Each step goes back to the one before; the first leaves, dropping the attempt. */
  const handleBack = () => {
    setFormError(null);
    setErrors({});
    if (step === "password") {
      // The code is spent, so a new one is needed to try again.
      void signIn.reset();
      setStep("identifier");
    } else if (step === "code") {
      setStep("identifier");
    } else {
      void signIn.reset();
      goBackOr("/auth/sign-in");
    }
  };

  return (
    <AuthScreen onBack={handleBack}>
      {step === "identifier" && (
        <>
          <View className="mt-2">
            <AuthHeading
              title={t.forgotPassword.title}
              subtitle={t.forgotPassword.subtitle}
              icon="key-outline"
            />
          </View>
          <View className="mt-6">
            <AuthInput
              icon="account-outline"
              label={t.emailAuth.identifier}
              value={identifier}
              onChangeText={setIdentifier}
              error={errors.identifier}
              keyboardType="email-address"
              autoComplete="username"
              textContentType="username"
              autoFocus={!identifier}
              returnKeyType="send"
              onSubmitEditing={() => void handleSendCode()}
            />
          </View>
          {formError && <FieldError message={formError} />}
          <PrimaryButton
            label={t.forgotPassword.sendCode}
            icon={FORWARD_ARROW}
            loading={busy}
            className="mt-6"
            onPress={() => void handleSendCode()}
          />
        </>
      )}

      {step === "code" && (
        <EmailCodePanel
          to={sentTo}
          note={t.forgotPassword.codeNote}
          code={code}
          onChange={(next) => {
            setCode(next);
            if (codeError) setCodeError(null);
          }}
          onComplete={(entered) => void handleVerify(entered)}
          onResend={handleResend}
          error={codeError}
          busy={busy}
        />
      )}

      {step === "password" && (
        <>
          <View className="mt-2">
            <AuthHeading
              title={t.forgotPassword.newTitle}
              subtitle={t.forgotPassword.newSubtitle}
              icon="shield-checkmark-outline"
            />
          </View>
          <View className="mt-6 gap-3">
            <AuthInput
              icon="lock-outline"
              label={t.changePassword.new}
              hint={t.authErrors.passwordTooShort(PASSWORD_MIN_LENGTH)}
              password
              value={password}
              onChangeText={setPassword}
              error={errors.password}
              autoComplete="new-password"
              textContentType="newPassword"
              autoFocus
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => confirmRef.current?.focus()}
            />
            <AuthInput
              ref={confirmRef}
              icon="lock-check-outline"
              label={t.changePassword.confirm}
              password
              value={confirm}
              onChangeText={setConfirm}
              error={errors.confirm}
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={() => void handleSave()}
            />
          </View>
          {formError && <FieldError message={formError} />}
          <PrimaryButton
            label={t.forgotPassword.save}
            icon={FORWARD_ARROW}
            loading={busy}
            className="mt-6"
            onPress={() => void handleSave()}
          />
          <Text className="mt-4 px-2 text-center text-caption text-text-secondary">
            {t.changePassword.otherDevicesHint}
          </Text>
        </>
      )}
    </AuthScreen>
  );
}

