import { expect, it } from "vite-plus/test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

const tsc = join(
  dirname(createRequire(import.meta.url).resolve("typescript/package.json")),
  "bin/tsc",
);

it("exposes Git helpers and scoped lint options through the built package export", () => {
  const root = resolve(import.meta.dirname, "..");
  const dir = mkdtempSync(join(import.meta.dirname, ".lint-consumer-"));
  const file = join(dir, "lint-consumer.mts");
  writeFileSync(
    file,
    `import { changedFiles, check, collectFiles, gitRoot, type CheckOptions, type RuleException } from '@uinaf/design/lint';
const root: string | undefined = gitRoot();
const changed: string[] = changedFiles();
check({ paths: changedFiles('HEAD'), relativeTo: root });
const exception: RuleException = { path: 'export-', rules: ['type-scale-only'] };
const options: CheckOptions = { paths: ['src'], except: [exception], relativeTo: process.cwd() };
check(options);
check({ except: [exception] });
check({ relativeTo: process.cwd() });
const files: string[] = collectFiles(['src'], [], process.cwd());
`,
  );

  try {
    const result = spawnSync(
      process.execPath,
      [
        tsc,
        "--ignoreConfig",
        "--noEmit",
        "--strict",
        "--skipLibCheck",
        "--target",
        "es2022",
        "--module",
        "nodenext",
        "--moduleResolution",
        "nodenext",
        "--types",
        "node",
        "--pretty",
        "false",
        file,
      ],
      { cwd: root, encoding: "utf8" },
    );

    expect({ status: result.status, output: result.stdout + result.stderr }).toEqual({
      status: 0,
      output: "",
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
