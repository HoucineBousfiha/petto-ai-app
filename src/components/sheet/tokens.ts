// Values for props that can't take a class name: icon colors and shadows.
// The colors mirror tailwind.config.js; use the classes wherever a class works.

export const SHEET_COLORS = {
  ink: "#1F2937",
  muted: "#6B7280",
  faint: "#9CA3AF",
  primary: "#af674d",
  success: "#6B8F71",
  error: "#E36A5A",
  white: "#FFFFFF",
  /** The sparkle on a suggested choice. */
  suggested: "#E8965A",
  /** The lightbulb on a tip card. */
  tipIcon: "#5B7083",
} as const;

/** Lifts a white card off the cream sheet. */
export const CARD_SHADOW = { boxShadow: "0px 2px 10px rgba(122, 74, 54, 0.06)" };

/** Small round buttons that sit on a card, like the time stepper's arrows. */
export const RAISED_SHADOW = { boxShadow: "0px 1px 4px rgba(122, 74, 54, 0.12)" };
