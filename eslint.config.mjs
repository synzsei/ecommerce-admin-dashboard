import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

/** What a color or corner size looks like in a string, when it is not one from globals.css. */
const oneOffValue = [
  String.raw`#[0-9a-f]{3,8}\b(?!-)`,
  String.raw`\b(rgba?|hsla?|hwb|oklch|oklab|lch|lab|color|color-mix)\(`,
  // Such as bg-[red], but not text-[2rem].
  String.raw`\b(bg|text|border|outline|ring|shadow|fill|stroke|from|via|to|decoration|accent|caret)-\[[a-z]+\]`,
  // Such as rounded-[8px], and plain "rounded", which has a size of its own.
  String.raw`\brounded(-[a-z]+)*-[[(]`,
  String.raw`(^|[\s:])rounded(?=\s|$)`,
].join("|");

const oneOffLooks = [
  `Literal[value=/${oneOffValue}/i]`,
  `TemplateElement[value.raw=/${oneOffValue}/i]`,
  "JSXAttribute[name.name='style'] Property[key.name=/color|background|radius|shadow/i]",
];

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["src/**/*.tsx"],
    rules: {
      // Colors and corner sizes come from globals.css alone, so that a Theme Preset or Corner
      // Radius changes every page.
      "no-restricted-syntax": [
        "error",
        ...oneOffLooks.map((selector) => ({
          selector,
          message: "Use a color or corner size from src/app/globals.css.",
        })),
      ],
    },
  },
  globalIgnores([".next/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
]);
