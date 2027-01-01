import uinaf, {
  env,
  ignorePatterns as sharedIgnorePatterns,
} from "@uinaf/oxlint-config/effect/vite-plus";
import { defineConfig } from "vite-plus";

const ignorePatterns = [
  "system/preview/**",
  "system/templates/**",
  "system/index.html",
  "guide/**",
  "dist/**",
  "assets/icons/**",
  "wrangler.toml",
  ".github/**",
  "pnpm-lock.yaml",
];

export default defineConfig({
  run: {
    tasks: {
      ready: {
        command: [
          "wrangler types",
          "vp check",
          "pnpm run guide:sync",
          "node scripts/check.ts",
          "vp test run",
          "pnpm run design:check",
        ],
      },
    },
  },
  test: {
    include: ["test/**/*.test.ts"],
  },
  staged: {
    "*": "vp check --fix",
  },
  fmt: {
    ignorePatterns,
  },
  lint: {
    extends: [uinaf],
    env,
    ignorePatterns: [...sharedIgnorePatterns, ...ignorePatterns],
    rules: {
      "unicorn/consistent-function-scoping": "off",
    },
    overrides: [
      { files: ["scripts/**", "src/lint/cli.ts"], rules: { "no-console": "off" } },
      { files: ["test/**"], rules: { "typescript/no-unsafe-type-assertion": "off" } },
    ],
  },
});
