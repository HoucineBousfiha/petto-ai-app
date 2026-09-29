import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";

const PAWS: {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  size: number;
  rotate: string;
  opacity: number;
  circle?: boolean;
}[] = [
  { top: 40, right: -10, size: 64, rotate: "15deg", opacity: 0.15, circle: true },
  { top: 200, left: -18, size: 48, rotate: "-20deg", opacity: 0.10 },
  { top: 380, right: 20, size: 56, rotate: "30deg", opacity: 0.12, circle: true },
  { bottom: 220, left: 10, size: 44, rotate: "-10deg", opacity: 0.09 },
  { bottom: 100, right: -5, size: 52, rotate: "25deg", opacity: 0.14, circle: true },
];

export function PawBackground() {
  return (
    <View className="absolute inset-0" pointerEvents="none">
      {PAWS.map((paw, i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            top: paw.top,
            bottom: paw.bottom,
            left: paw.left,
            right: paw.right,
            transform: [{ rotate: paw.rotate }],
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {paw.circle && (
            <View
              style={{
                position: "absolute",
                width: paw.size * 1.8,
                height: paw.size * 1.8,
                borderRadius: paw.size * 0.9,
                backgroundColor: "#F0C9B8",
                opacity: 0.25,
              }}
            />
          )}
          <Ionicons
            name="paw"
            size={paw.size}
            color="#af674d"
            style={{ opacity: paw.opacity }}
          />
        </View>
      ))}
    </View>
  );
}
