/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: "#af674d",
        "primary-light": "#F0C9B8",
        success: "#6B8F71",
        "success-light": "#E6F4EA",
        error: "#E36A5A",
        background: "#fefaf5",
        "background-warm": "#FDF5EF",
        surface: "#F6F4EE",
        "surface-light": "#E6F4EA",
        "text-primary": "#1F2937",
        "text-secondary": "#6B7280",
        border: "#E5E7EB",
        // Sheets and forms (src/components/sheet): white cards on the cream
        // surface, warm-toned controls inside them.
        "card-line": "#F0E8E0", // card borders
        line: "#EAE2DA", // borders of tiles, pills and fields
        field: "#FFFDFB", // tiles, pills and fields at rest
        well: "#FBF7F3", // inset tracks, e.g. the time stepper
        tint: "#FDF3EC", // highlighted rows and selected list items
        "tint-line": "#F3E2D6",
        tip: "#F3EEE8", // tip and info cards
        "danger-tint": "#FDECEA", // delete buttons at rest
        "danger-line": "#F8D3CC",
      },
      fontSize: {
        h1: ["28px", { lineHeight: "34px", fontWeight: "700" }],
        h2: ["20px", { lineHeight: "26px", fontWeight: "600" }],
        h3: ["17px", { lineHeight: "22px", fontWeight: "600" }],
        body: ["15px", { lineHeight: "22px", fontWeight: "400" }],
        caption: ["13px", { lineHeight: "18px", fontWeight: "400" }],
        button: ["16px", { lineHeight: "20px", fontWeight: "600" }],
      },
      borderRadius: {
        card: "16px",
        input: "12px",
      },
    },
  },
  plugins: [],
};
