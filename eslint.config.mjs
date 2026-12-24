import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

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
        ...["Literal[value=PATTERN]", "TemplateElement[value.raw=PATTERN]"].map((selector) => ({
          selector: selector.replace(
            "PATTERN",
            String.raw`/#[0-9a-f]{3,8}\b(?!-)|\b(rgba?|hsla?|hwb|oklch|oklab|lch|lab|color|color-mix)\(|\brounded(-[a-z]+)*-[[(]|\[border-[a-z-]*radius:/i`,
          ),
          message: "Use a color or corner size from src/app/globals.css.",
        })),
      ],
    },
  },
  globalIgnores([".next/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
]);
