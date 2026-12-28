import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  {
    ignores: [
      ".next/**",
      "out/**",
      "build/**",
      "node_modules/**",
      "scripts/archive/**",
      "analyze-crm-colors.js",
      "darken-emerald.js",
      "darken-text.js",
    ],
  },
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Allow incremental typing across legacy `as any` surfaces without breaking CI
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@next/next/no-img-element": "off",
      // Surface React 19 compiler / stylistic JSX rules as warnings for incremental cleanup
      "react-hooks/purity": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/static-components": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react/no-unescaped-entities": "warn",
      "react/display-name": "warn",
    },
  },
];

export default eslintConfig;
