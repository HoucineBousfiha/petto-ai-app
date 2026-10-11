import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Text } from "@/components/Text";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { AppImage } from "../AppImage";
import { ImageSourceSheet } from "../ImageSourceSheet";
import { ActionRow } from "../sheet";
import type { DocumentSource, PetDocuments, PetDocumentUpload } from "@/hooks/use-pet-documents";
import { useT } from "@/i18n";
import { useTheme, withAlpha } from "@/theme";
import { MAX_DOCUMENT_BYTES } from "@/utils/document-limits";
import { openPaywall } from "@/utils/paywall";
import { PLAN_LIMITS } from "@/server/plan/limits";

/**
 * "Vet papers (optional)": the documents the owner adds in Add a pet, on the
 * Describe tab under the description and on the Form's Health Records step.
 * A card, never a circle, so it can't be mistaken for the pet's photo.
 */
export function DocumentUploadArea({
  documents,
  translucent = false,
}: {
  documents: PetDocuments;
  /** Lets what's behind show through a little, as on the Describe tab. */
  translucent?: boolean;
}) {
  const { colors, shadows } = useTheme();
  const t = useT();
  const copy = t.healthRecords.upload;
  const [sourceOpen, setSourceOpen] = useState(false);
  // The picker opens once the sheet has gone, or iOS won't show it.
  const pending = useRef<DocumentSource | null>(null);
  const { items, limit } = documents;
  // A pet's documents so far, with the ones it already holds, against the owner's plan.
  const count = documents.alreadyHeld + items.length;
  const full = count >= limit;

  const choose = (source: DocumentSource) => {
    pending.current = source;
    setSourceOpen(false);
  };

  return (
    <View
      className="rounded-[20px] border border-card-line p-3.5"
      style={[shadows.card, { backgroundColor: translucent ? withAlpha(colors.card, 0.86) : colors.card }]}
    >
      <View className="flex-row items-center">
        <View className="h-[56px] w-[56px] items-center justify-center rounded-2xl bg-tint">
          <AppImage name="vet-papers" contentFit="contain" style={{ width: 46, height: 46 }} />
        </View>
        <View className="ml-3.5 flex-1">
          <Text accessibilityRole="header" className="text-[15px] font-bold leading-5 text-text-primary">
            {copy.title}
          </Text>
          <Text className="text-[12px] leading-4 text-text-secondary">{copy.hint}</Text>
        </View>
        {count > 0 && (
          <Text
            accessibilityLabel={copy.countLabel(count, limit)}
            className="text-[12px] font-semibold text-text-secondary"
            style={{ direction: "ltr" }}
          >
            {count}/{limit}
          </Text>
        )}
      </View>

      {items.length > 0 && (
        <View className="mt-3 gap-2">
          {items.map((item) => (
            <Animated.View
              key={item.localId}
              entering={FadeIn.duration(200)}
              exiting={FadeOut.duration(150)}
              layout={LinearTransition.duration(200)}
            >
              <DocumentTile
                item={item}
                onRetry={() => documents.retry(item.localId)}
                onRemove={() => documents.remove(item.localId)}
              />
            </Animated.View>
          ))}
        </View>
      )}

      {!full && (
        <View className="mt-3">
          <ActionRow
            dashed
            compact
            icon="plus"
            title={items.length ? copy.addMore : copy.add}
            description={copy.limits(limit, MAX_DOCUMENT_BYTES / 1024 / 1024)}
            onPress={() => setSourceOpen(true)}
          />
        </View>
      )}
      {/* Free's documents are all used: Plus holds more. A calm offer, not an error. */}
      {full && documents.plan === "free" && (
        <View className="mt-3">
          <ActionRow
            compact
            icon="star-four-points-outline"
            iconColor={colors.accentText}
            iconBg={colors.accentTint}
            title={t.plus.documentsWithPlus(PLAN_LIMITS.plus.documentsPerPet)}
            description={t.plus.documentsFreeNote(limit)}
            onPress={() => openPaywall("documentsPerPet")}
          />
        </View>
      )}

      <View className="mt-3 flex-row items-start gap-1.5">
        <Ionicons name="lock-closed-outline" size={13} color={colors.textSecondary} style={{ marginTop: 1 }} />
        <Text className="flex-1 text-[12px] leading-4 text-text-secondary">{copy.privacy}</Text>
      </View>

      <ImageSourceSheet
        visible={sourceOpen}
        onClose={() => {
          setSourceOpen(false);
          const source = pending.current;
          pending.current = null;
          if (source) setTimeout(() => void documents.pick(source), 100);
        }}
        onSelect={choose}
        // Offered only where the app has the file picker (a build made after it was added).
        onSelectFiles={documents.canPickFiles ? () => choose("files") : undefined}
        title={copy.sourceTitle}
        subtitle={copy.sourceSubtitle}
        labels={copy.sources}
      />
    </View>
  );
}

function DocumentTile({
  item,
  onRetry,
  onRemove,
}: {
  item: PetDocumentUpload;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const { colors } = useTheme();
  const t = useT();
  const copy = t.healthRecords.upload;
  const failed = item.status === "failed";
  const canRetry = failed && (item.error === "offline" || item.error === "failed");
  const statusText =
    item.status === "preparing"
      ? copy.status.preparing
      : item.status === "uploading"
        ? copy.status.uploading(Math.round(item.progress * 100))
        : item.status === "done"
          ? copy.status.done
          : item.error === "too_large"
            ? copy.errors.too_large(MAX_DOCUMENT_BYTES / 1024 / 1024)
            : item.error
              ? typeof copy.errors[item.error] === "string"
                ? (copy.errors[item.error] as string)
                : copy.errors.failed
              : copy.errors.failed;

  return (
    <View
      accessible
      accessibilityLabel={t.common.labelValue(item.name, statusText)}
      className={`flex-row items-center rounded-2xl border px-2.5 py-2 ${
        failed ? "border-danger-line bg-danger-surface" : "border-line bg-field"
      }`}
    >
      <View className="h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-tint">
        {item.kind === "image" ? (
          <Image source={{ uri: item.uri }} style={{ width: 48, height: 48 }} contentFit="cover" />
        ) : (
          <MaterialCommunityIcons name="file-pdf-box" size={28} color={colors.primary} />
        )}
      </View>
      <View className="ml-3 flex-1">
        <Text numberOfLines={1} className="text-[14px] font-semibold text-text-primary">
          {item.name}
        </Text>
        <Text
          numberOfLines={2}
          className={`text-[12px] leading-4 ${failed ? "text-error" : item.status === "done" ? "text-success-text" : "text-text-secondary"}`}
        >
          {statusText}
        </Text>
        {item.status === "uploading" || item.status === "preparing" ? (
          <View className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-track">
            <View
              className="h-full rounded-full bg-primary"
              style={{ width: `${Math.max(4, Math.round(item.progress * 100))}%` }}
            />
          </View>
        ) : null}
      </View>
      {canRetry && (
        <Pressable
          hitSlop={3}
          accessibilityRole="button"
          accessibilityLabel={copy.retryLabel(item.name)}
          onPress={onRetry}
          className="ml-1 h-11 flex-row items-center gap-1 rounded-full px-3 active:opacity-70"
        >
          <Ionicons name="refresh" size={16} color={colors.primary} />
          <Text className="text-[13px] font-semibold text-primary">{copy.retry}</Text>
        </Pressable>
      )}
      {item.status === "done" && (
        <Ionicons name="checkmark-circle" size={20} color={colors.success} style={{ marginHorizontal: 4 }} />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.removeLabel(item.name)}
        onPress={onRemove}
        hitSlop={4}
        className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
      >
        <Ionicons name="close" size={20} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}
