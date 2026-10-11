import { useClerk, useUser } from "@clerk/expo";
import { useCallback, useState } from "react";
import { Alert } from "react-native";
import { getT } from "@/i18n";
import { requireOnline } from "@/offline/require-online";

/**
 * Deletes the signed-in account after asking twice. Account and the Privacy
 * Center both offer it; `deleting` is true while it runs, so the screen can
 * show a spinner instead of an account that's going away.
 */
export function useDeleteAccount(): { deleteAccount: () => void; deleting: boolean } {
  const { user } = useUser();
  const { setActive } = useClerk();
  const [deleting, setDeleting] = useState(false);

  const deleteAccount = useCallback(() => {
    if (!requireOnline()) return;
    const t = getT();
    Alert.alert(
      t.profile.deleteTitle,
      // A subscription bought in a store isn't cancelled with the account: say where to cancel it.
      `${t.profile.deleteBody}\n\n${t.plus.deleteNote}`,
      [
        { text: t.common.cancel, style: "cancel" },
        {
          text: t.profile.deleteConfirm,
          style: "destructive",
          onPress: () => {
            Alert.alert(
              t.profile.sureTitle,
              t.profile.sureBody,
              [
                { text: t.common.cancel, style: "cancel" },
                {
                  text: t.profile.sureConfirm,
                  style: "destructive",
                  onPress: async () => {
                    setDeleting(true);
                    try {
                      await user?.delete();
                    } catch (err) {
                      Alert.alert(t.common.error, t.common.pleaseTryAgain);
                      console.warn("[account] Deleting the account failed:", (err as Error).message);
                      setDeleting(false);
                      return;
                    }
                    try {
                      await setActive({ session: null });
                    } catch {
                      // Session may already be invalid after user deletion
                    }
                  },
                },
              ],
            );
          },
        },
      ],
    );
  }, [user, setActive]);

  return { deleteAccount, deleting };
}
