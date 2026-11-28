import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";

const root = path.resolve(import.meta.dirname, "..");
const surfaceDirs = ["preview", "pages", "templates"];

const htmlFiles = (): Array<string> =>
  surfaceDirs.flatMap((dir) =>
    fs
      .readdirSync(path.join(root, dir))
      .sort()
      .filter((file) => file.endsWith(".html"))
      .map((file) => `${dir}/${file}`),
  );

const localRefs = (): Array<{ file: string; ref: string }> =>
  htmlFiles().flatMap((file) =>
    [
      ...fs
        .readFileSync(path.join(root, file), "utf8")
        .matchAll(/(?:src|href)="((?!https?:|data:|mailto:|#)[^"]+)"/g),
    ].map(([, ref]) => ({ file, ref })),
  );

const shipped = new Set<string>(
  JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).files as Array<string>,
);

describe("authored surfaces", () => {
  it("has local references to check", () => {
    expect(localRefs().length).toBeGreaterThan(0);
  });

  it("resolves every local reference to a file inside the repo", () => {
    const broken = localRefs().filter(({ file, ref }) => {
      const resolved = path.resolve(root, path.dirname(file), ref.replace(/[?#].*$/, ""));
      const inside = path.relative(root, resolved);

      return inside.startsWith("..") || path.isAbsolute(inside) || !fs.existsSync(resolved);
    });

    expect(broken).toEqual([]);
  });

  it("keeps the by-url surfaces out of the tarball", () => {
    expect(surfaceDirs.filter((dir) => shipped.has(dir))).toEqual([]);
  });
});
