import { View } from "react-native";
import { AppImage } from "@/components/AppImage";
import { useEntitlement } from "@/hooks/use-entitlement";
import { useT } from "@/i18n";

/**
 * Where the ribbon sits in its picture (user-plus-badge, in its own pixels):
 * its curve follows a circle of this radius around this centre, so it can be
 * laid on any round avatar's edge.
 */
const BADGE = { width: 760, height: 735, centreX: 221, centreY: 511, radius: 496 };

/**
 * The "Plus+" ribbon across the top-right edge of a Plus owner's round avatar,
 * on Profile and at the top of the menu. Nothing on Free. Put it inside a box
 * the avatar's size, after the avatar; the box mustn't clip it.
 */
export function PlusAvatarBadge({ size }: { size: number }) {
  const t = useT();
  const { plan } = useEntitlement();
  if (plan !== "plus") return null;
  const scale = size / 2 / BADGE.radius;
  return (
    // Laid out left to right whatever the language, so the ribbon stays on the
    // top-right edge in Arabic too: its word reads that way.
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, direction: "ltr" }}>
      <View
        accessible
        accessibilityLabel={t.plus.name}
        style={{
          position: "absolute",
          width: BADGE.width * scale,
          height: BADGE.height * scale,
          left: size / 2 - BADGE.centreX * scale,
          top: size / 2 - BADGE.centreY * scale,
        }}
      >
        <AppImage name="user-plus-badge" className="h-full w-full" contentFit="contain" />
      </View>
    </View>
  );
}
