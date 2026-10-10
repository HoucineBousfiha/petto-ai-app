// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*"],
  },
  {
    // Text and TextInput come from @/components/Text, which caps how far they
    // grow with the phone's text size so screens don't break at the largest sizes.
    files: ["src/**/*.tsx"],
    ignores: ["src/components/Text.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "react-native",
              importNames: ["Text", "TextInput"],
              message: "Import Text and TextInput from @/components/Text (capped font scaling).",
            },
          ],
        },
      ],
    },
  },
]);
