import { Text, View } from "react-native";
import { useTheme } from "@/theme";

/**
 * One message in the assistant chat. The owner's sit at the end edge on the
 * brand colour, the assistant's at the start edge on a card; each has a
 * tighter bottom corner on its own side, which flips with the layout in Arabic.
 * `text-left` starts the lines at the reading edge: React Native swaps it to
 * the right in Arabic, where the default would follow the device's language.
 */
export function ChatBubble({ from, children }: { from: "owner" | "assistant"; children: string }) {
  const { shadows } = useTheme();
  if (from === "owner") {
    return (
      <View className="max-w-[80%] self-end rounded-[22px] rounded-ee-[6px] bg-primary px-[18px] py-3">
        <Text className="text-left text-[16px] leading-[23px] text-on-primary">{children}</Text>
      </View>
    );
  }
  return (
    <View
      className="max-w-[85%] self-start rounded-[22px] rounded-es-[6px] border border-card-line bg-card px-[18px] py-3"
      style={shadows.card}
    >
      <Text className="text-left text-[16px] leading-[23px] text-text-primary">{children}</Text>
    </View>
  );
}
