import { CARE_TYPE_ICONS, type CareIconConfig, type CareType } from "@/server/care/types";
import { useTheme } from "./index";

// Each care type's icon chip. CARE_TYPE_ICONS holds the icons and their light
// colours; dark mode keeps each type's hue on a deep tint of itself.

const DARK_COLORS: Record<CareType, Omit<CareIconConfig, "icon">> = {
  feeding: { iconBg: "#233429", iconColor: "#8DBB95" },
  medication: { iconBg: "#3F2421", iconColor: "#F08B7D" },
  exercise: { iconBg: "#3D2A20", iconColor: "#D99172" },
  grooming: { iconBg: "#2F2937", iconColor: "#B8A6CC" },
  appointment: { iconBg: "#3F2421", iconColor: "#F08B7D" },
  custom: { iconBg: "#2D2723", iconColor: "#ADA39A" },
};

const DARK_CARE_TYPE_ICONS = Object.fromEntries(
  Object.entries(CARE_TYPE_ICONS).map(([type, config]) => [
    type,
    { ...config, ...DARK_COLORS[type as CareType] },
  ]),
) as Record<CareType, CareIconConfig>;

export function useCareTypeIcons(): Record<CareType, CareIconConfig> {
  const { isDark } = useTheme();
  return isDark ? DARK_CARE_TYPE_ICONS : CARE_TYPE_ICONS;
}
