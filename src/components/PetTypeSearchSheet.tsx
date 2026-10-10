import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { BottomSheet } from "./BottomSheet";
import { PetTypeAvatar } from "./PetPhoto";
import { useT, type Messages } from "@/i18n";
import { useTheme, withAlpha } from "@/theme";
import { ALL_PET_TYPES, translateValue } from "@/utils/pet-details";

/** Pet types whose name, in the app's language or in English, contains `query`. */
function findPetTypes(query: string, t: Messages) {
  const q = query.trim().toLowerCase();
  return ALL_PET_TYPES.filter(
    ({ value }) =>
      value.toLowerCase().includes(q) ||
      translateValue(t.petFacts.species, value).toLowerCase().includes(q),
  );
}

/**
 * Every pet type the app knows, each with its avatar, searchable in the
 * app's language or in English. A type that isn't listed can still be used
 * as the owner typed it.
 */
export function PetTypeSearchSheet({
  visible,
  onClose,
  selected,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  selected: string;
  onSelect: (type: string) => void;
}) {
  const { colors } = useTheme();
  const t = useT();
  const [query, setQuery] = useState("");
  const matches = findPetTypes(query, t);
  const typed = query.trim();
  const exact = matches.some(
    ({ value }) =>
      value.toLowerCase() === typed.toLowerCase() ||
      translateValue(t.petFacts.species, value).toLowerCase() === typed.toLowerCase(),
  );

  const close = () => {
    setQuery("");
    onClose();
  };
  const pick = (type: string) => {
    onSelect(type);
    close();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      expandable
      header={
        <View className="px-5 pb-2">
          <Text className="text-center text-[16px] font-semibold text-text-primary">
            {t.addPet.choosePetType}
          </Text>
          <View className="mt-3 h-[44px] flex-row items-center rounded-full border border-line bg-field px-3.5">
            <Ionicons name="search" size={17} color={colors.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t.addPet.searchPetType}
              placeholderTextColor={colors.textMuted}
              accessibilityLabel={t.addPet.searchPetType}
              autoCorrect={false}
              returnKeyType="search"
              className="mx-2.5 flex-1 text-body text-text-primary"
              style={{ lineHeight: undefined, paddingVertical: 0 }}
            />
            {query.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.addPet.clearSearch}
                onPress={() => setQuery("")}
                hitSlop={8}
                className="h-5 w-5 items-center justify-center rounded-full bg-outline"
              >
                <Ionicons name="close" size={12} color={colors.textSecondary} />
              </Pressable>
            )}
          </View>
        </View>
      }
    >
      {/* Fills the sheet below the search and scrolls; drag the header to go full screen. */}
      <ScrollView
        className="flex-1 px-4"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {matches.map(({ value }) => {
          const isSelected = selected.trim().toLowerCase() === value.toLowerCase();
          const label = translateValue(t.petFacts.species, value);
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: isSelected }}
              onPress={() => pick(value)}
              className="flex-row items-center rounded-input px-2.5 py-2 active:opacity-70"
              style={isSelected ? { backgroundColor: withAlpha(colors.primary, 0.08) } : undefined}
            >
              <PetTypeAvatar species={value} size={42} />
              <Text
                className={`ml-3 flex-1 text-[15px] font-medium ${isSelected ? "text-primary" : "text-text-primary"}`}
              >
                {label}
              </Text>
              {isSelected && <Ionicons name="checkmark-circle" size={20} color={colors.primary} />}
            </Pressable>
          );
        })}

        {/* Not in the list: use it as typed. */}
        {typed.length > 0 && !exact && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.addPet.useCustomType(typed)}
            onPress={() => pick(typed)}
            className="flex-row items-center rounded-input px-2.5 py-2 active:opacity-70"
          >
            <View className="h-[42px] w-[42px] items-center justify-center rounded-full bg-primary/10">
              <Ionicons name="add" size={20} color={colors.primary} />
            </View>
            <Text className="ml-3 flex-1 text-[15px] font-medium text-primary">
              {t.addPet.useCustomType(typed)}
            </Text>
          </Pressable>
        )}
        <View className="h-6" />
      </ScrollView>
    </BottomSheet>
  );
}
