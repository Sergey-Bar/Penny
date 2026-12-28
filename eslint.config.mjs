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
    // Worktrees and local tool output, not project code.
    ".claude/**",
    ".kilo/**",
    ".playwright-mcp/**",
    "dist-desktop/**",
    // Downloaded PostgreSQL distribution (fetch-postgres.mjs); not project source.
    "desktop/postgres/**",
    ".std/**",
    "coverage/**",
  ]),
  // A leading underscore marks a value dropped on purpose.
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
    },
  },
  // The UTC day is the wrong "today" for two or three hours every night in Israel.
  {
    files: ["src/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.property.name='slice'][arguments.0.value=0][arguments.1.value=10][callee.object.callee.property.name='toISOString']",
          message:
            "Use israelToday() for the current day, israelDay(value) for a stored instant, or utcDay(date) for a date built in UTC (src/lib/dates.ts).",
        },
        {
          selector: "CallExpression[callee.name='fetch'][arguments.0.value=/^\\/api/]",
          message:
            "Use fetchJSON() from src/lib/api.ts (or apiFetch() for a stream/download) so the workspace and profile headers are sent.",
        },
        {
          // fetch(`/api/${id}`): a template literal is not a literal value, so the rule above missed it.
          selector:
            "CallExpression[callee.name='fetch'][arguments.0.type='TemplateLiteral'][arguments.0.quasis.0.value.cooked=/^\\/api/]",
          message:
            "Use fetchJSON() from src/lib/api.ts (or apiFetch() for a stream/download) so the workspace and profile headers are sent.",
        },
        {
          // fetch("/api/" + id): the left side alone is enough to know this is an app call.
          selector:
            "CallExpression[callee.name='fetch'][arguments.0.type='BinaryExpression'][arguments.0.left.value=/^\\/api/]",
          message:
            "Use fetchJSON() from src/lib/api.ts (or apiFetch() for a stream/download) so the workspace and profile headers are sent.",
        },
      ],
    },
  },
  // UI code has no legitimate reason to call the global fetch: a variable URL could hide an /api call.
  {
    files: ["src/components/**/*.{ts,tsx}", "src/hooks/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.property.name='slice'][arguments.0.value=0][arguments.1.value=10][callee.object.callee.property.name='toISOString']",
          message:
            "Use israelToday() for the current day, israelDay(value) for a stored instant, or utcDay(date) for a date built in UTC (src/lib/dates.ts).",
        },
        {
          selector: "CallExpression[callee.name='fetch']",
          message:
            "Use fetchJSON() from src/lib/api.ts (or apiFetch() for a stream/download); a variable URL could bypass the workspace headers.",
        },
      ],
    },
  },
  // The API client is the one place that may call fetch("/api…"): it is where the headers are added.
  {
    files: ["src/lib/api.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.property.name='slice'][arguments.0.value=0][arguments.1.value=10][callee.object.callee.property.name='toISOString']",
          message:
            "Use israelToday() for the current day, israelDay(value) for a stored instant, or utcDay(date) for a date built in UTC (src/lib/dates.ts).",
        },
      ],
    },
  },
  // An empty catch hides the failure it caught: log it, surface it, or say in a comment why it is safe to drop.
  { files: ["src/**"], rules: { "no-empty": ["error", { allowEmptyCatch: false }] } },
  // Promises nobody awaits lose their errors. These rules need type information.
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      // `void promise` marks a deliberate fire-and-forget.
      "@typescript-eslint/no-floating-promises": ["error", { ignoreVoid: true }],
      // React event handlers may be async; everywhere else a promise where void is expected is a bug.
      "@typescript-eslint/no-misused-promises": [
        "error",
        { checksVoidReturn: { attributes: false } },
      ],
      "@typescript-eslint/only-throw-error": "error",
    },
  },
  // Electron entry points are CommonJS by design.
  { files: ["**/*.cjs"], rules: { "@typescript-eslint/no-require-imports": "off" } },
]);

export default eslintConfig;
