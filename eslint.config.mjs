// Root ESLint flat config shared by all TypeScript workspaces.
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/.next/**",
      "**/node_modules/**",
      "**/coverage/**",
      "**/next-env.d.ts",
      "**/src/generated/**",
      "services/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      eqeqeq: ["error", "always"],
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  {
    // API module boundary rules (ADR-001): domain code must stay framework-free.
    files: ["apps/api/src/modules/*/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@nestjs/*"], message: "Domain layer must not depend on NestJS." },
            { group: ["drizzle-orm", "drizzle-orm/*"], message: "Domain layer must not depend on the ORM." },
            {
              group: ["**/infra/**", "**/http/**"],
              message: "Domain layer must not import infra or http layers.",
            },
          ],
        },
      ],
    },
  },
  {
    // Cross-module imports must go through a module's public index (application services).
    files: ["apps/api/src/modules/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["../../*/infra/**", "../../*/domain/**", "../../*/http/**"],
              message: "Import other modules only through their public index.ts (ADR-001).",
            },
          ],
        },
      ],
    },
  },
  prettier,
);
