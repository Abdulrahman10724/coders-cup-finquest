import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Non-Next.js folders that share the repo root.
    "backend/**",
    "api/**",
    "Refine Living Vault Redesign Plan/**",
    "round3-frontend/**",
    "design/**",
    "artifacts/**",
    // Vendored in-browser Python runtime.
    "public/pyodide/**",
  ]),
]);

export default eslintConfig;
