import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { CDN, cdnUrls } from "../src/cdn";

const root = path.resolve(import.meta.dirname, "..");

const authoredFiles = (): Array<string> => {
  const files = ["guide/index.html"];

  for (const dir of ["preview", "pages", "templates"]) {
    for (const file of fs.readdirSync(path.join(root, dir)).sort()) {
      if (file.endsWith(".html")) {
        files.push(`${dir}/${file}`);
      }
    }
  }

  return files;
};

const authored = (): Array<{ file: string; url: string }> =>
  authoredFiles().flatMap((file) =>
    [
      ...fs
        .readFileSync(path.join(root, file), "utf8")
        .matchAll(/https:\/\/cdn\.uinaf\.dev[^"')\s]*/g),
    ].map((m) => ({ file, url: m[0] })),
  );

describe("CDN", () => {
  it("points fonts at cdn.uinaf.dev", () => {
    expect(CDN.berkeleyMonoVariableCss).toContain("cdn.uinaf.dev/fonts/berkeley-mono");
  });

  it("keeps every declared url on the cdn origin", () => {
    expect(cdnUrls().length).toBeGreaterThan(0);

    for (const url of cdnUrls()) {
      expect(url.startsWith(`${CDN.origin}/`)).toBe(true);
    }
  });

  it("flattens every url the declaration writes, dropping none", () => {
    const declared = [
      ...fs
        .readFileSync(path.join(root, "src/cdn.ts"), "utf8")
        .matchAll(/"(https:\/\/cdn\.uinaf\.dev[^"]*)"/g),
    ]
      .map(([, url]) => url)
      .filter((url) => url !== CDN.origin);

    expect(cdnUrls().sort()).toEqual(declared.sort());
  });

  it("declares every cdn url the authored surfaces use", () => {
    const known = new Set(cdnUrls());
    const undeclared = authored().filter(({ url }) => !known.has(url));
    expect(undeclared).toEqual([]);
  });

  it("ships every source deprecation in the published types", () => {
    const keys = (text: string) =>
      [...text.matchAll(/@deprecated[^*]*\*\/\s*\n\s*(?:readonly )?(\w+):/g)].map(([, k]) => k);

    const source = keys(fs.readFileSync(path.join(root, "src/cdn.ts"), "utf8"));

    expect(source.length).toBeGreaterThan(0);
    expect(keys(fs.readFileSync(path.join(root, "dist/cdn.d.ts"), "utf8"))).toEqual(source);
  });
});
