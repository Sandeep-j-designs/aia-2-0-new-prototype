import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import aiaStandard from "../../standards/eslint-aia-standard.mjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // AIA Code Standard (see AIA/CLAUDE.md)
  ...aiaStandard,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
