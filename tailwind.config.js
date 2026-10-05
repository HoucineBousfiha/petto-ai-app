const plugin = require("tailwindcss/plugin");
const palette = require("./src/theme/palette");

// Every colour is a CSS variable, so one class (`bg-card`, `text-text-primary`)
// follows the app's colour scheme by itself. The values live in
// src/theme/palette.js; NativeWind switches the variables with the scheme.

const toKebab = (token) => token.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** "#af674d" -> "175 103 77", so classes can still take an opacity (`bg-primary/10`). */
const toChannels = (hex) => {
  const value = parseInt(hex.slice(1), 16);
  return `${(value >> 16) & 255} ${(value >> 8) & 255} ${value & 255}`;
};

const toVariables = (colors) =>
  Object.fromEntries(
    Object.entries(colors).map(([token, hex]) => [`--color-${toKebab(token)}`, toChannels(hex)]),
  );

const colors = Object.fromEntries(
  Object.keys(palette.light).map((token) => {
    const name = toKebab(token);
    return [name, `rgb(var(--color-${name}) / <alpha-value>)`];
  }),
);

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors,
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
  plugins: [
    plugin(({ addBase }) => {
      addBase({
        ":root": toVariables(palette.light),
        "@media (prefers-color-scheme: dark)": {
          ":root": toVariables(palette.dark),
        },
      });
    }),
  ],
};
