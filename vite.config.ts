import uinaf, {
  env,
  ignorePatterns as sharedIgnorePatterns,
} from "@uinaf/oxlint-config/effect/vite-plus";
import { defineConfig } from "vite-plus";

const ignorePatterns = [
  "preview/**",
  "templates/**",
  "guide/**",
  "dist/**",
  "artifact/out/**",
  ".handoff-src/**",
  "system/assets/**",
  "wrangler.toml",
  ".github/**",
  "pnpm-lock.yaml",
];

export const verifyPureCommands = [
  "wrangler types",
  "vp check",
  "pnpm run guide:sync",
  "node scripts/check.ts",
  "vp test run",
  "pnpm run design:check",
  "node scripts/artifact.ts",
];

export default defineConfig({
  run: {
    tasks: {
      verifyPure: {
        command: verifyPureCommands,
      },
    },
  },
  test: {
    include: ["test/**/*.test.ts"],
  },
  staged: {
    "src/**/*.{js,mjs,cjs,ts}": "vp check --fix",
    "scripts/**/*.{js,mjs,cjs,ts}": "vp check --fix",
    "test/**/*.{js,mjs,cjs,ts}": "vp check --fix",
    "vite.config.ts": "vp check --fix",
    "alchemy.run.ts": "vp check --fix",
  },
  fmt: {
    ignorePatterns,
  },
  lint: {
    extends: [uinaf],
    env,
    ignorePatterns: [...sharedIgnorePatterns, ...ignorePatterns],
    options: { typeAware: true, typeCheck: true },
    rules: {
      "anti-slop/no-runtime-typeof": "off",
      "anti-slop/no-shape-in-symbol-names": "off",
      "anti-slop/no-unknown-parameters": "off",
      "anti-slop/require-readable-spacing": "off",
      "anti-slop/require-safety-comment-for-type-assertion": "off",
      curly: "off",
      "import/no-namespace": "off",
      "no-console": "off",
      "preserve-caught-error": "off",
      "quality/no-array-filter-map": "off",
      "quality/no-conditional-empty-object-spread": "off",
      "quality/no-known-value-widening": "off",
      "quality/no-unsafe-dictionary-type": "off",
      "typescript/array-type": "off",
      "typescript/no-unsafe-call": "off",
      "typescript/no-unsafe-type-assertion": "off",
      "typescript/require-array-sort-compare": "off",
      "uinaf/no-comments": "off",
      "unicorn/consistent-function-scoping": "off",
      "unicorn/numeric-separators-style": "off",
      "unicorn/prefer-string-raw": "off",
      "unicorn/prefer-string-replace-all": "off",
    },
  },
});
