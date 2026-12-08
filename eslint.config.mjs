import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      // Each `!` needs an eslint-disable comment that says why it is safe.
      "@typescript-eslint/no-non-null-assertion": "error",
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    ignores: ["lib/utils.ts"],
    rules: {
      // shadcn/ui generates `import { cn } from "cn"`, which doesn't know our
      // type scale and drops classes like `text-caption` when merging.
      "no-restricted-imports": [
        "error",
        {
          paths: [
            { name: "cn", message: "Import cn from @/lib/utils." },
            { name: "cn/config", message: "Import cn from @/lib/utils." },
          ],
        },
      ],
    },
  },
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
