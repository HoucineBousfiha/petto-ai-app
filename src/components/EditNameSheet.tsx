import { useUser } from "@clerk/expo";
import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, View } from "react-native";
import { getT, useT } from "@/i18n";
import { BottomSheet } from "./BottomSheet";
import { PrimaryButton } from "./PrimaryButton";
import {
  FieldLabel,
  SecondaryButton,
  SheetCard,
  SheetFooter,
  SheetHeader,
  SheetTextField,
} from "./sheet";

type EditNameSheetProps = {
  visible: boolean;
  onClose: () => void;
};

/** The account owner's first and last name, saved to Clerk. */
export function EditNameSheet({ visible, onClose }: EditNameSheetProps) {
  return (
    <BottomSheet visible={visible} onClose={onClose} surface="cream">
      {/* Mounted only while open, so each open starts from the saved name. */}
      <NameForm onClose={onClose} />
    </BottomSheet>
  );
}

function NameForm({ onClose }: { onClose: () => void }) {
  const { user } = useUser();
  const [firstName, setFirstName] = useState(user?.firstName ?? "");
  const [lastName, setLastName] = useState(user?.lastName ?? "");
  const [saving, setSaving] = useState(false);
  const t = useT();

  const handleSave = async () => {
    const first = firstName.trim();
    if (!first) {
      const t = getT();
      Alert.alert(t.common.nameRequired, t.editName.firstNameRequired);
      return;
    }
    setSaving(true);
    try {
      await user?.update({ firstName: first, lastName: lastName.trim() });
      onClose();
    } catch {
      const t = getT();
      Alert.alert(t.common.couldntSave, t.common.pleaseTryAgain);
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <SheetHeader title={t.editName.title} subtitle={t.editName.subtitle} onClose={onClose} />
      <View className="px-4 pt-1">
        <SheetCard
          icon="account-outline"
          title={t.editName.yourName}
          subtitle={t.editName.shownOnAccount}
        >
          <FieldLabel>{t.editName.firstName}</FieldLabel>
          <SheetTextField
            value={firstName}
            onChangeText={setFirstName}
            placeholder={t.editName.firstName}
            autoCapitalize="words"
            autoComplete="name-given"
            textContentType="givenName"
          />
          <View className="mt-3">
            <FieldLabel>{t.editName.lastName}</FieldLabel>
            <SheetTextField
              value={lastName}
              onChangeText={setLastName}
              placeholder={t.editName.lastNamePlaceholder}
              autoCapitalize="words"
              autoComplete="name-family"
              textContentType="familyName"
              returnKeyType="done"
              onSubmitEditing={() => void handleSave()}
            />
          </View>
        </SheetCard>
      </View>
      <SheetFooter compact>
        <SecondaryButton label={t.common.cancel} onPress={onClose} />
        <PrimaryButton
          label={t.common.save}
          icon="checkmark"
          loading={saving}
          className="flex-1"
          onPress={() => void handleSave()}
        />
      </SheetFooter>
    </KeyboardAvoidingView>
  );
}
