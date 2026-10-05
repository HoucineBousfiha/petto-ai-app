import { View } from "react-native";
import { CareIllustration } from "./AppImage";
import { toCareType, useCareTypeWash } from "@/theme/care-types";

/**
 * A care type's illustration on its wash, `size` wide: a rounded square on
 * activity cards, a circle in lists. An unknown type shows as "custom".
 */
export function CareTypeTile({
  type,
  size,
  shape = "rounded",
  className = "",
}: {
  type: string | null | undefined;
  size: number;
  shape?: "rounded" | "circle";
  className?: string;
}) {
  const careType = toCareType(type);
  const wash = useCareTypeWash(careType);
  // A circle has less room in its corners than a rounded square.
  const art = Math.round(size * (shape === "circle" ? 0.68 : 0.8));
  return (
    <View
      className={`items-center justify-center ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: shape === "circle" ? size / 2 : Math.round(size * 0.3),
        backgroundColor: wash,
      }}
    >
      <CareIllustration type={careType} style={{ width: art, height: art }} />
    </View>
  );
}
