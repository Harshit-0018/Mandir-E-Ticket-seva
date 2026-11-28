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
    // Cross-module imports must go through a module's public index.ts (ADR-001).
    // Exception: another module's infra/schema.js, for database foreign keys.
    // Applies to files inside a module's layers (modules/<name>/<layer>/...), where "../../<x>" is another module.
    files: ["apps/api/src/modules/*/*/**/*.ts"],
    ignores: ["apps/api/src/modules/*/domain/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^\\.\\./\\.\\./(?!\\.\\.)[^/]+/(?!index\\.js$|infra/schema\\.js$).+",
              message: "Import other modules only through their public index.ts (ADR-001).",
            },
            {
              group: ["**/common/auth/temple-scope.js"],
              importNames: ["TEMPLE_SCOPE_TOKEN"],
              message: "Only TempleAccessGuard may create a TempleScope (ADR-012).",
            },
          ],
        },
      ],
    },
  },
  prettier,
);
