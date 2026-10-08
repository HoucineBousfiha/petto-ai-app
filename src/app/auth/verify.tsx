import { useSignIn, useSignUp } from "@clerk/expo";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { EmailCodePanel } from "@/components/auth/EmailCodePanel";
import { finishAuth } from "@/components/auth/finish-auth";
import { SecondaryButton } from "@/components/sheet";
import { useT } from "@/i18n";
import { translateAuthError } from "@/utils/auth-errors";

/**
 * The code Clerk emails: to confirm a new account's address (`flow=sign-up`),
 * or a sign-in from a new device (`flow=sign-in`). `to` is the address it went
 * to, masked by Clerk for a sign-in.
 */
export default function VerifyEmailScreen() {
  const { flow, to } = useLocalSearchParams<{ flow: "sign-up" | "sign-in"; to?: string }>();
  const { signIn, fetchStatus: signInStatus } = useSignIn();
  const { signUp, fetchStatus: signUpStatus } = useSignUp();
  const t = useT();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const busy = signInStatus === "fetching" || signUpStatus === "fetching";
  const isSignUp = flow === "sign-up";

  const handleVerify = async (entered: string) => {
    setError(null);
    const { error: verifyError } = isSignUp
      ? await signUp.verifications.verifyEmailCode({ code: entered })
      : await signIn.mfa.verifyEmailCode({ code: entered });
    const resource = isSignUp ? signUp : signIn;
    if (!verifyError && resource.status === "complete") {
      const done = await finishAuth(resource);
      if (!done.error) return;
      setError(translateAuthError(done.error, t).message);
    } else {
      setError(verifyError ? translateAuthError(verifyError, t).message : t.common.pleaseTryAgain);
    }
    // Clears the boxes for another try.
    setCode("");
  };

  const handleResend = async () => {
    setError(null);
    const { error: sendError } = isSignUp
      ? await signUp.verifications.sendEmailCode()
      : await signIn.mfa.sendEmailCode();
    if (sendError) setError(translateAuthError(sendError, t).message);
    return !sendError;
  };

  /** Starts over from the sign-in screen, dropping this attempt. */
  const backToSignIn = () => {
    void (isSignUp ? signUp.reset() : signIn.reset());
    router.dismissTo("/auth/sign-in");
  };

  return (
    <AuthScreen>
      <EmailCodePanel
        to={to}
        note={isSignUp ? undefined : t.emailAuth.newDeviceHint}
        code={code}
        onChange={(next) => {
          setCode(next);
          if (error) setError(null);
        }}
        onComplete={(entered) => void handleVerify(entered)}
        onResend={handleResend}
        error={error}
        busy={busy}
      />

      <View className="min-h-[32px] flex-1" />

      <SecondaryButton label={t.emailAuth.backToSignIn} onPress={backToSignIn} />
    </AuthScreen>
  );
}
