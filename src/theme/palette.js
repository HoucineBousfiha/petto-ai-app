// PETTO's colour tokens, for light and dark mode. This is the one place a
// colour is defined: tailwind.config.js turns every token into a CSS variable
// behind a class of the same name in kebab case (`textPrimary` is
// `text-text-primary`, `cardLine` is `border-card-line`), and `useThemeColors()`
// hands the same values to props that can't take a class, like icon colours.
//
// Plain CommonJS so tailwind.config.js can require it.

const light = {
  // Brand
  primary: "#af674d",
  primaryLight: "#F0C9B8", // avatar fills, soft primary borders
  primarySoft: "#FDF0ED", // the active pet card, the selected tab's pill
  primaryWash: "#FDE8E0", // warm banners, e.g. the pet-created screen's
  onPrimary: "#FFFFFF", // text and icons on primary, success and other solid fills
  accent: "#E8965A", // suggestions, the Edit swipe action, notification icons
  accentText: "#C2703F", // accent as text, e.g. the "Suggested" badge
  accentTint: "#FEF3E7",
  sunny: "#F2C14E", // a sunny yellow, among the confetti when a pet joins
  clay: "#b58371", // outlined calendar buttons
  success: "#6B8F71",
  successLight: "#E6F4EA",
  successText: "#4F7A56", // success as text, e.g. the Done chip
  surfaceLight: "#E6F4EA",
  error: "#E36A5A",
  danger: "#C0392B", // overdue headings, sign out
  dangerSurface: "#FFF8F6", // an overdue activity's card
  dangerSurfaceLine: "#F6DDD6",
  // A missed activity in History: a quiet slate, set apart from skipped's
  // beige without the alarm of overdue's red.
  missedTint: "#EEF0F4", // its chip and status circle
  missedText: "#5B6577", // its chip label and icon
  missedLine: "#D3D8E0", // its card's dashed border
  // Home's swipe actions on an activity: white labels on them hold 4.5:1.
  swipeDone: "#5E7E63",
  swipeSkip: "#7A7573",

  // Surfaces, back to front
  drawer: "#f8f3ec", // the side menu, behind the app
  backgroundWarm: "#FDF5EF", // screens
  // The launch splash: the colour its video decodes to (BT.709), shared by the
  // native splash in app.json so the hand-off has no step. Follows the device.
  splash: "#FCF2EC",
  background: "#fefaf5", // sheets, and cream controls on screens
  card: "#FFFFFF", // cards and raised controls
  surface: "#F6F4EE", // neutral fills, e.g. an unselected avatar
  neutralTint: "#F3F4F6", // grey icon circles

  // Text
  textPrimary: "#1F2937",
  textSecondary: "#69707E", // 4.5:1 on every light surface
  textMuted: "#898F9A", // placeholders, chevrons, inactive tabs; 3:1, as icons need
  textFaint: "#C0C4CC", // disabled, and the faintest hints
  textWarm: "#76706B", // quiet warm labels, e.g. Home's Morning / Afternoon; 4.5:1
  textSoft: "#585E6A", // the Add a pet description as it's typed
  inkWarm: "#3D3024", // headings set against the warm illustrations
  inkWarmSoft: "#A0917F",
  inkNavy: "#1B3A4B", // the pet-created screen's headings

  // Lines
  border: "#E5E7EB",
  track: "#E8E4DF", // progress tracks, chip outlines on screens
  outline: "#D1D5DB", // a sheet's grab handle, empty step and check circles
  ring: "#E3DCD5", // an open activity's check circle

  // Sheets and forms (src/components/sheet): cards on the cream surface,
  // warm-toned controls inside them.
  cardLine: "#F0E8E0", // card borders
  line: "#EAE2DA", // borders of tiles, pills and fields
  field: "#FFFDFB", // tiles, pills and fields at rest
  well: "#FBF7F3", // inset tracks, e.g. the time stepper
  tint: "#FDF3EC", // highlighted rows and selected list items
  tintLine: "#F3E2D6",
  tip: "#F3EEE8", // tip and info cards
  tipIcon: "#5B7083",
  dangerTint: "#FDECEA", // delete buttons at rest
  dangerLine: "#F8D3CC",
  photoBackdrop: "#000000", // behind a full-screen document, like a photo viewer
  onPhotoBackdrop: "#FFFFFF", // its title and close button
};

// Warm "cocoa" darks rather than grey ones, so the app keeps its character.
// Surfaces get lighter as they come forward: screen, sheet, card, field.
const dark = {
  primary: "#BF7558", // a touch brighter: AA as text on cards, still holds white labels
  primaryLight: "#4D3128",
  primarySoft: "#33241D",
  primaryWash: "#3A2620",
  onPrimary: "#FFFFFF",
  accent: "#F0A46C",
  accentText: "#F0A46C",
  accentTint: "#3A2A1C",
  sunny: "#E8B84A",
  clay: "#C49482",
  success: "#82A889",
  successLight: "#1F2D23",
  successText: "#8DBB95",
  surfaceLight: "#1F2D23",
  error: "#EF7B6C",
  danger: "#F07563",
  dangerSurface: "#2A1B18",
  dangerSurfaceLine: "#4F2A24",
  missedTint: "#262A30",
  missedText: "#A7B1C2",
  missedLine: "#434852",
  swipeDone: "#617D66",
  swipeSkip: "#7A7573",

  drawer: "#0E0B09",
  backgroundWarm: "#13100E",
  splash: "#110F0B", // see light
  background: "#1B1714",
  card: "#221C19",
  surface: "#2A2420",
  neutralTint: "#2C2622",

  textPrimary: "#F2ECE6",
  textSecondary: "#ADA39A",
  textMuted: "#857A72",
  textFaint: "#5E554F",
  textWarm: "#8F847B",
  textSoft: "#D6CEC7",
  inkWarm: "#F2E6DA",
  inkWarmSoft: "#A89684",
  inkNavy: "#E4ECEF",

  border: "#3A322D",
  track: "#3A322D",
  outline: "#4D433D",
  ring: "#574B44",

  cardLine: "#332B26",
  line: "#40362F",
  field: "#2A2320",
  well: "#181411",
  tint: "#2F221C",
  tintLine: "#4A3429",
  tip: "#29221E",
  tipIcon: "#9DB2C4",
  dangerTint: "#3B1E1A",
  dangerLine: "#5E2D26",
  photoBackdrop: "#000000",
  onPhotoBackdrop: "#FFFFFF",
};

module.exports = { light, dark };
