import { useSession, useUser } from "@clerk/expo";
import { useState } from "react";
import { Alert, View } from "react-native";
import { BottomSheet } from "@/components/BottomSheet";
import { FormScrollView } from "@/components/FormScrollView";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SheetCard, SheetFooter, SheetHeader, TipCard } from "@/components/sheet";
import { getT, useT } from "@/i18n";
import { PASSWORD_MIN_LENGTH, translateAuthError } from "@/utils/auth-errors";
import { AuthField, CODE_LENGTH, FieldError, PasswordField } from "./AuthFields";
import { EmailCodePanel } from "./EmailCodePanel";

type Errors = Partial<Record<"current" | "next" | "confirm" | "code", string>>;

/**
 * Changes the owner's password: the current one and the new one twice, then a
 * code sent to their email confirms it's them before anything is saved.
 * Other devices are signed out once it's changed.
 */
export function ChangePasswordSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose} fullScreen>
      {/* Mounted only while open, so each open starts from an empty form. */}
      <ChangePasswordForm onClose={onClose} />
    </BottomSheet>
  );
}

function ChangePasswordForm({ onClose }: { onClose: () => void }) {
  const { user } = useUser();
  const { session } = useSession();
  const t = useT();

  const [step, setStep] = useState<"form" | "code">("form");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  // Once the email is confirmed, fixing a mistyped current password doesn't
  // need another code: Clerk trusts the session for a few minutes.
  const [emailConfirmed, setEmailConfirmed] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const email = user?.primaryEmailAddress;

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setFormError(null);
    try {
      await task();
    } finally {
      setBusy(false);
    }
  };

  const sendCode = async () => {
    if (!session || !email) throw new Error("No session or email to verify");
    await session.startVerification({ level: "first_factor" });
    await session.prepareFirstFactorVerification({
      strategy: "email_code",
      emailAddressId: email.id,
    });
  };

  const savePassword = async () => {
    try {
      await user?.updatePassword({
        currentPassword: current,
        newPassword: next,
        signOutOfOtherSessions: true,
      });
    } catch (error) {
      const { code, field, message } = translateAuthError(error, getT());
      // A wrong current password, or a new one Clerk turns down, goes back to the form.
      if (code === "form_password_incorrect" || code === "form_password_validation_failed") {
        setErrors({ current: message });
        setStep("form");
      } else if (field === "password") {
        setErrors({ next: message });
        setStep("form");
      } else {
        setFormError(message);
      }
      return;
    }
    onClose();
    const t = getT();
    Alert.alert(t.changePassword.changedTitle, t.changePassword.changedBody);
  };

  const handleContinue = () => {
    const found: Errors = {};
    if (!current) found.current = t.authErrors.passwordRequired;
    if (next.length < PASSWORD_MIN_LENGTH) {
      found.next = t.authErrors.passwordTooShort(PASSWORD_MIN_LENGTH);
    } else if (next === current) {
      found.next = t.changePassword.sameAsCurrent;
    } else if (confirm !== next) {
      found.confirm = t.authErrors.passwordsDontMatch;
    }
    setErrors(found);
    if (Object.keys(found).length) return;

    void run(async () => {
      if (emailConfirmed) return savePassword();
      try {
        await sendCode();
        setCode("");
        setStep("code");
      } catch (error) {
        setFormError(translateAuthError(error, getT()).message);
      }
    });
  };

  const handleConfirm = (entered = code) => {
    if (entered.length < CODE_LENGTH) {
      setErrors({ code: t.authErrors.codeRequired });
      return;
    }
    setErrors({});
    void run(async () => {
      try {
        const verification = await session!.attemptFirstFactorVerification({
          strategy: "email_code",
          code: entered,
        });
        if (verification.status !== "complete") {
          setFormError(getT().common.pleaseTryAgain);
          return;
        }
      } catch (error) {
        const { field, message } = translateAuthError(error, getT());
        if (field === "code") setErrors({ code: message });
        else setFormError(message);
        // Clears the boxes for another try.
        setCode("");
        return;
      }
      setEmailConfirmed(true);
      await savePassword();
    });
  };

  const handleResend = async () => {
    setFormError(null);
    try {
      await sendCode();
      return true;
    } catch (error) {
      setFormError(translateAuthError(error, getT()).message);
      return false;
    }
  };

  const backToForm = () => {
    setStep("form");
    setErrors({});
    setFormError(null);
  };

  return (
    <View className="flex-1">
      <SheetHeader
        title={t.changePassword.title}
        subtitle={step === "form" ? t.changePassword.subtitle : undefined}
        onBack={step === "code" ? backToForm : undefined}
        onClose={onClose}
      />

      <FormScrollView
        className="flex-1"
        contentContainerClassName="gap-2.5 px-4 pb-4 pt-1"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {step === "form" ? (
          <>
            <SheetCard icon="lock-outline" title={t.changePassword.currentTitle}>
              <AuthField label={t.changePassword.current} error={errors.current}>
                <PasswordField
                  value={current}
                  onChangeText={setCurrent}
                  placeholder={t.changePassword.currentPlaceholder}
                  autoComplete="current-password"
                  textContentType="password"
                  returnKeyType="next"
                />
              </AuthField>
            </SheetCard>
            <SheetCard icon="lock-reset" title={t.changePassword.newTitle}>
              <AuthField
                label={t.changePassword.new}
                error={errors.next}
                hint={t.authErrors.passwordTooShort(PASSWORD_MIN_LENGTH)}
              >
                <PasswordField
                  value={next}
                  onChangeText={setNext}
                  placeholder={t.emailAuth.newPasswordPlaceholder(PASSWORD_MIN_LENGTH)}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="next"
                />
              </AuthField>
              <AuthField label={t.changePassword.confirm} error={errors.confirm} className="mt-3">
                <PasswordField
                  value={confirm}
                  onChangeText={setConfirm}
                  placeholder={t.changePassword.confirmPlaceholder}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="done"
                  onSubmitEditing={handleContinue}
                />
              </AuthField>
            </SheetCard>
            <TipCard icon="shield-lock-outline" body={t.changePassword.otherDevicesHint} />
          </>
        ) : (
          <EmailCodePanel
            to={email?.emailAddress}
            note={t.changePassword.confirmNote}
            code={code}
            onChange={(entered) => {
              setCode(entered);
              setErrors({});
              setFormError(null);
            }}
            onComplete={handleConfirm}
            onResend={handleResend}
            error={errors.code ?? formError}
            busy={busy}
          />
        )}

        {step === "form" && formError && (
          <View className="px-1">
            <FieldError message={formError} />
          </View>
        )}
      </FormScrollView>

      <SheetFooter>
        <PrimaryButton
          label={step === "form" ? t.common.continue : t.changePassword.save}
          icon={step === "code" ? "checkmark" : undefined}
          loading={busy}
          className="flex-1"
          onPress={step === "form" ? handleContinue : () => handleConfirm()}
        />
      </SheetFooter>
    </View>
  );
}
