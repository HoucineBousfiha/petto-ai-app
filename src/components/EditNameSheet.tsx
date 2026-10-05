import { useUser } from "@clerk/expo";
import { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, View } from "react-native";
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

  const handleSave = async () => {
    const first = firstName.trim();
    if (!first) {
      Alert.alert("Name required", "Enter at least your first name.");
      return;
    }
    setSaving(true);
    try {
      await user?.update({ firstName: first, lastName: lastName.trim() });
      onClose();
    } catch {
      Alert.alert("Couldn't save", "Something went wrong. Please try again.");
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <SheetHeader title="Edit name" subtitle="How Petto greets you" onClose={onClose} />
      <View className="px-4 pt-1">
        <SheetCard icon="account-outline" title="Your name" subtitle="Shown on your account">
          <FieldLabel>First name</FieldLabel>
          <SheetTextField
            value={firstName}
            onChangeText={setFirstName}
            placeholder="First name"
            autoCapitalize="words"
            autoComplete="name-given"
            textContentType="givenName"
          />
          <View className="mt-3">
            <FieldLabel>Last name</FieldLabel>
            <SheetTextField
              value={lastName}
              onChangeText={setLastName}
              placeholder="Last name (optional)"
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
        <SecondaryButton label="Cancel" onPress={onClose} />
        <PrimaryButton
          label="Save"
          icon="checkmark"
          loading={saving}
          className="flex-1"
          onPress={() => void handleSave()}
        />
      </SheetFooter>
    </KeyboardAvoidingView>
  );
}
