/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: "#D97757",
        success: "#6B8F71",
        "success-light": "#E6F4EA",
        error: "#E36A5A",
        background: "#FAF9F7",
        surface: "#F6F4EE",
        "text-primary": "#1F2937",
        "text-secondary": "#6B7280",
        border: "#E5E7EB",
      },
    },
  },
  plugins: [],
};
