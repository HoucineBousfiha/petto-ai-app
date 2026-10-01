import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { ImageWithSkeleton } from "@/components/ImageWithSkeleton";
import { router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenBackground } from "@/components/ScreenBackground";
import { useApi } from "@/hooks/use-api";
import { useImagePicker } from "@/hooks/use-image-picker";
import type { Pet } from "@/hooks/use-pets";
import { ImageSourceSheet } from "@/components/ImageSourceSheet";
import { UploadProgressOverlay } from "@/components/UploadProgressOverlay";
import { getPetImageUrl, getBlurPlaceholder } from "@/utils/imagekit";

type EditableField = {
  key: keyof Pet;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  placeholder: string;
  multiline?: boolean;
  keyboardType?: "default" | "decimal-pad";
};

const EDITABLE_FIELDS: EditableField[] = [
  { key: "name", label: "Name", icon: "paw-outline", placeholder: "Pet's name" },
  { key: "species", label: "Species", icon: "happy-outline", placeholder: "e.g. Dog, Cat" },
  { key: "breed", label: "Breed", icon: "bonfire-outline", placeholder: "e.g. Golden Retriever" },
  { key: "birthdate", label: "Birthdate", icon: "calendar-outline", placeholder: "e.g. 2020-06" },
  { key: "sex", label: "Sex", icon: "male-female-outline", placeholder: "Male or Female" },
  {
    key: "weightKg",
    label: "Weight (kg)",
    icon: "scale-outline",
    placeholder: "e.g. 12.5",
    keyboardType: "decimal-pad",
  },
  { key: "activityLevel", label: "Activity Level", icon: "flash-outline", placeholder: "Low, Moderate, or High" },
  { key: "diet", label: "Diet", icon: "restaurant-outline", placeholder: "e.g. Dry food twice a day" },
  { key: "allergies", label: "Allergies", icon: "warning-outline", placeholder: "e.g. Chicken, pollen" },
  {
    key: "notes",
    label: "Notes",
    icon: "document-text-outline",
    placeholder: "Special habits, medical history...",
    multiline: true,
  },
];

export default function EditPetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { apiFetch } = useApi();
  const imagePicker = useImagePicker();
  const [pet, setPet] = useState<Pet | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imageDeleted, setImageDeleted] = useState(false);
  const didFetch = useRef(false);

  useEffect(() => {
    if (didFetch.current) return;
    didFetch.current = true;

    void (async () => {
      try {
        setLoading(true);
        const data = await apiFetch("/api/pets");
        const found = data.pets.find((p: Pet) => p.id === id);
        if (found) {
          setPet(found);
          const initial: Record<string, string> = {};
          for (const f of EDITABLE_FIELDS) {
            initial[f.key] = (found[f.key] as string) ?? "";
          }
          setValues(initial);
        } else {
          setError("Pet not found");
        }
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    })();
  }, [id, apiFetch]);

  const handleSave = useCallback(async () => {
    if (!pet) return;
    if (!values.name?.trim()) {
      Alert.alert("Name required", "Your pet needs a name.");
      return;
    }

    setSaving(true);
    try {
      const body: Record<string, unknown> = {};
      for (const f of EDITABLE_FIELDS) {
        const val = values[f.key]?.trim() ?? "";
        if (f.key === "weightKg") {
          body[f.key] = val ? Number(val) || null : null;
        } else {
          body[f.key] = val || null;
        }
      }
      body.name = values.name.trim();

      if (imagePicker.uploadResult) {
        await apiFetch(`/api/pets/${pet.id}/image`, {
          method: "POST",
          body: JSON.stringify({
            fileId: imagePicker.uploadResult.fileId,
            url: imagePicker.uploadResult.url,
          }),
        });
      } else if (imageDeleted && pet.photoFileId) {
        await apiFetch(`/api/pets/${pet.id}/image`, {
          method: "DELETE",
        });
      }

      await apiFetch(`/api/pets/${pet.id}`, {
        method: "PUT",
        body: JSON.stringify(body),
      });

      router.back();
    } catch (err) {
      Alert.alert("Error", (err as Error).message);
    } finally {
      setSaving(false);
    }
  }, [pet, values, apiFetch, imagePicker.uploadResult, imageDeleted]);

  if (loading) {
    return (
      <ScreenBackground className="items-center justify-center">
        <ActivityIndicator size="large" color="#af674d" />
      </ScreenBackground>
    );
  }

  if (error || !pet) {
    return (
      <ScreenBackground className="items-center justify-center px-8">
        <Ionicons name="alert-circle-outline" size={48} color="#E36A5A" />
        <Text className="mt-4 text-h2 font-semibold text-text-primary">
          {error || "Pet not found"}
        </Text>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <StatusBar style="dark" />
      <SafeAreaView className="flex-1" edges={["top"]}>
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {/* Header */}
          <View className="flex-row items-center px-5 pb-4 pt-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => (router.canGoBack() ? router.back() : null)}
              className="h-10 w-10 items-center justify-center"
            >
              <Ionicons name="chevron-back" size={24} color="#1F2937" />
            </Pressable>
            <Text className="flex-1 text-center text-h2 font-bold text-text-primary">
              Edit {pet.name}
            </Text>
            <View className="h-10 w-10" />
          </View>

          <ScrollView
            className="flex-1 px-5"
            contentContainerStyle={{ paddingBottom: 24 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Photo section */}
            <View className="mb-5 items-center">
              {imagePicker.uri || (!imageDeleted && pet.photoUrl) ? (
                <Animated.View
                  key={imagePicker.uri ?? pet.photoUrl}
                  entering={FadeIn.duration(250)}
                  exiting={FadeOut.duration(200)}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Change photo"
                    onPress={() => {
                      imagePicker.showImageSourcePicker(async (source) => {
                        setImageDeleted(false);
                        await imagePicker.pickAndUpload(source, "/pets");
                      });
                    }}
                    disabled={imagePicker.uploading}
                    className="items-center justify-center overflow-hidden rounded-full"
                    style={{
                      width: 120,
                      height: 120,
                      backgroundColor: "rgba(175,103,77,0.08)",
                      borderWidth: 2,
                      borderColor: "#F0C9B8",
                      borderStyle: "solid",
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 4 },
                      shadowOpacity: 0.12,
                      shadowRadius: 12,
                      elevation: 6,
                    }}
                  >
                    {imagePicker.uri ? (
                      <>
                        <Image
                          source={{ uri: imagePicker.uri }}
                          style={{ width: 116, height: 116, borderRadius: 58 }}
                          contentFit="cover"
                          transition={300}
                        />
                        <UploadProgressOverlay stage={imagePicker.uploadStage} size={116} />
                      </>
                    ) : (
                      <ImageWithSkeleton
                        source={{ uri: getPetImageUrl(pet.photoUrl, "avatar")! }}
                        placeholder={getBlurPlaceholder(pet.photoUrl)}
                        style={{ width: 116, height: 116, borderRadius: 58 }}
                        contentFit="cover"
                      />
                    )}
                  </Pressable>

                  {/* Floating action buttons */}
                  {!imagePicker.uploading && (
                    <>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Change photo"
                        onPress={() => {
                          imagePicker.showImageSourcePicker(async (source) => {
                            setImageDeleted(false);
                            await imagePicker.pickAndUpload(source, "/pets");
                          });
                        }}
                        className="absolute items-center justify-center"
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 16,
                          backgroundColor: "#FFFFFF",
                          bottom: 2,
                          right: 2,
                          shadowColor: "#000",
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 0.15,
                          shadowRadius: 4,
                          elevation: 4,
                          borderWidth: 1.5,
                          borderColor: "#F0C9B8",
                        }}
                      >
                        <Ionicons name="camera-outline" size={16} color="#af674d" />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Remove photo"
                        onPress={() => {
                          imagePicker.reset();
                          setImageDeleted(true);
                        }}
                        className="absolute items-center justify-center"
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 16,
                          backgroundColor: "#FCEAE7",
                          top: 2,
                          right: 2,
                          shadowColor: "#000",
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 0.1,
                          shadowRadius: 4,
                          elevation: 3,
                          borderWidth: 1.5,
                          borderColor: "#E36A5A",
                        }}
                      >
                        <Ionicons name="trash-outline" size={14} color="#E36A5A" />
                      </Pressable>
                    </>
                  )}
                </Animated.View>
              ) : (
                <Animated.View entering={FadeIn.duration(200)}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add a photo"
                    onPress={() => {
                      imagePicker.showImageSourcePicker(async (source) => {
                        setImageDeleted(false);
                        await imagePicker.pickAndUpload(source, "/pets");
                      });
                    }}
                    className="items-center justify-center overflow-hidden rounded-full"
                    style={{
                      width: 120,
                      height: 120,
                      backgroundColor: "rgba(175,103,77,0.08)",
                      borderWidth: 2,
                      borderColor: "#F0C9B8",
                      borderStyle: "dashed",
                    }}
                  >
                    <Ionicons name="camera-outline" size={36} color="#af674d" />
                    <Text className="mt-1" style={{ fontSize: 12, color: "#af674d" }}>
                      Add photo
                    </Text>
                  </Pressable>
                </Animated.View>
              )}
            </View>

            <View
              className="rounded-card bg-white p-5"
              style={{
                borderWidth: 1,
                borderColor: "#F0EDE8",
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.04,
                shadowRadius: 8,
                elevation: 2,
              }}
            >
              {EDITABLE_FIELDS.map((field) => (
                <View key={field.key} className="mb-4">
                  <Text
                    className="mb-2 font-semibold text-text-primary"
                    style={{ fontSize: 14 }}
                  >
                    {field.label}
                  </Text>
                  <View
                    className={`flex-row items-${field.multiline ? "start" : "center"} rounded-input bg-white px-4`}
                    style={{
                      borderWidth: 1,
                      borderColor: "#E5E7EB",
                      minHeight: field.multiline ? 100 : 48,
                    }}
                  >
                    <Ionicons
                      name={field.icon}
                      size={18}
                      color="#9CA3AF"
                      style={field.multiline ? { marginTop: 14 } : undefined}
                    />
                    <TextInput
                      value={values[field.key] ?? ""}
                      onChangeText={(v) =>
                        setValues((prev) => ({ ...prev, [field.key]: v }))
                      }
                      placeholder={field.placeholder}
                      placeholderTextColor="#C0C4CC"
                      multiline={field.multiline}
                      textAlignVertical={field.multiline ? "top" : "center"}
                      keyboardType={field.keyboardType ?? "default"}
                      className="ml-3 flex-1 text-body text-text-primary"
                      style={{
                        lineHeight: undefined,
                        paddingVertical: field.multiline ? 14 : 0,
                      }}
                    />
                  </View>
                </View>
              ))}
            </View>
          </ScrollView>

          {/* Save button */}
          <View className="px-5 pb-10">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Save changes"
              onPress={handleSave}
              disabled={saving}
              className="h-14 flex-row items-center justify-center gap-2 rounded-full bg-primary active:opacity-80"
              style={saving ? { opacity: 0.6 } : undefined}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                  <Text className="text-button font-semibold text-white">
                    Save changes
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <ImageSourceSheet
        visible={imagePicker.sourcePickerVisible}
        onClose={imagePicker.hideSourcePicker}
        onSelect={imagePicker.handleSourceSelected}
      />
    </ScreenBackground>
  );
}
