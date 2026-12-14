import eslint from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import echo from "./eslint-rules/index.mjs";

export default [
  {
    ignores: [
      "build/",
      "node_modules/",
      "storybook-static/",
      "docs/",
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Build/codegen scripts run under Node.
    files: ["scripts/**/*.{mjs,js}"],
    languageOptions: {
      globals: { console: "readonly", process: "readonly" },
    },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    plugins: {
      "react-hooks": reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
    },
  },
  {
    // House rules. See eslint-rules/README.md.
    files: ["**/*.ts", "**/*.tsx"],
    plugins: { echo },
    rules: {
      "echo/no-raw-hex-color": "error",
      "echo/no-hardcoded-font-size": "error",
      "echo/no-hardcoded-tracking": "error",
    },
  },
  {
    /*
     * The BFF boundary only applies to code the browser runs, which rules out
     * three kinds of file:
     *
     * - server modules, which are exactly where `process.env` and absolute
     *   fetches belong;
     * - route modules, `root.tsx` and the server entry, which run on both
     *   sides - React Router strips their loaders and actions out of the
     *   client bundle, so importing a server module there is not a leak;
     * - tests, which run in node, and in the case of a `*.server` module's
     *   own test have to import the thing they are testing.
     */
    files: ["app/**/*.ts", "app/**/*.tsx"],
    ignores: [
      "app/**/*.server.ts",
      "app/**/*.server.tsx",
      "app/**/.server/**",
      "app/routes/**",
      "app/root.tsx",
      "app/entry.server.tsx",
      "app/**/*.test.ts",
      "app/**/*.test.tsx",
    ],
    plugins: { echo },
    rules: { "echo/no-server-only-in-browser": "error" },
  },
  {
    /*
     * The type scale and the letter-spacing scale were rolled out everywhere
     * except the workflow canvas and onboarding, which carry their own
     * hand-tuned density and were held back on purpose. Turning the rules on
     * there would report ~120 deliberate choices, so they stay off until
     * those two surfaces get their own pass.
     */
    files: [
      "app/components/workflow/**",
      "app/components/onboard/**",
      "app/routes/api.workflow-*.tsx",
      "app/routes/api.onboard.tsx",
      "app/routes/onboard*.tsx",
    ],
    rules: {
      "echo/no-hardcoded-font-size": "off",
      "echo/no-hardcoded-tracking": "off",
    },
  },
];
