// v1.0.7: real lint configuration. The previous config was `export default []`
// (checks nothing - the "No ESLint warnings or errors" runs were vacuous).
//
// Tuning policy: enable rules that catch actual bugs (unused bindings, stale
// Next.js patterns, unsafe equality) while staying green on the existing
// single-file dashboard. Stylistic churn on a 3000-line legacy component is
// deferred to the planned Dashboard decomposition (see ROADMAP.md) - rules
// that would flood output without catching bugs are kept OFF here on purpose.
import nextPlugin from "@next/eslint-plugin-next";
import tsParser from "@typescript-eslint/parser";

export default [
  {
    // Build output must be excluded at the config level: the checker walked
    // `.next-tauri/` minified bundles (single-letter vars flagged as unused)
    // because only `src/**` was ever linted on the CLI. Both distDirs, the
    // export dir, and the Tauri cargo target are generated, never hand-edited.
    ignores: [
      ".next/**",
      ".next-tauri/**",
      "out/**",
      "node_modules/**",
      "src-tauri/target/**",
    ],
  },
  {
    files: ["**/*.{js,jsx,ts,tsx,mjs}"],
    // TSX without a TS parser is unparseable (the empty config hid this):
    // 'interface' and JSX generics failed with "Unexpected token". The parser
    // ships transitively via eslint-config-next, so no new dependency.
    languageOptions: {
      parser: tsParser,
      ecmaVersion: "latest",
      sourceType: "module",
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      "@next/next": nextPlugin,
    },
    rules: {
      // --- real-bug rules ---
      "no-unused-vars": ["error", {
        // Leading underscore marks an intentionally ignored binding (the
        // codebase's catch-(_) idiom); caught errors that ARE referenced stay
        // required, which the default pattern handles.
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
        caughtErrorsIgnorePattern: "^_",
      }],
      "no-var": "error",
      "prefer-const": "error",
      "no-implicit-coercion": "off", // legacy idiom; not a bug class here
      "eqeqeq": ["error", "always"], // == on mixed types is a real bug source

      // --- Next.js correctness (App Router / PWA project) ---
      "@next/next/no-html-link-for-pages": "error",
      "@next/next/no-img-element": "warn", // one known site; unoptimized images by design
      "@next/next/no-unwanted-polyfillio": "error",
      "@next/next/no-assign-module-variable": "error",
      "@next/next/no-before-interactive-script-outside-document": "error",
    },
  },
  {
    // Test/QA scripts run in Node and legitimately use console + dynamic require.
    files: ["scripts/**/*.{js,mjs,ts}", "**/*.test.*", "**/tests/**"],
    rules: {
      "no-console": "off",
    },
  },
  {
    // Node-side files (build scripts, next.config) reference Node globals;
    // core no-undef needs them declared or every `process` call false-positives.
    files: ["scripts/**/*.{js,mjs,ts}", "**/*.config.*", "**/*.mjs"],
    languageOptions: {
      globals: {
        process: "readonly",
        console: "readonly",
        __dirname: "readonly",
        __filename: "readonly",
        module: "readonly",
        require: "readonly",
        Buffer: "readonly",
        URL: "readonly",
        exports: "writable",
      },
    },
  },
];
