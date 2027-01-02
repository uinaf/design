import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vite-plus/test";

const root = path.resolve(import.meta.dirname, "..");

const localRefs = (): Array<{ file: string; ref: string }> =>
  fs
    .globSync("system/*/*.html", { cwd: root })
    .flatMap((file) =>
      [
        ...fs
          .readFileSync(path.join(root, file), "utf8")
          .matchAll(/(?:src|href)="((?!https?:|data:|mailto:|#)[^"]+)"/g),
      ].map(([, ref]) => ({ file, ref })),
    );

const shipped = new Set<string>(
  JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).files as Array<string>,
);

const isLocalImage = (ref: string): boolean =>
  !/^[a-z][a-z0-9+.-]*:/i.test(ref) && !ref.startsWith("/") && !ref.startsWith("#");

const readmeImages = (): Array<string> =>
  [
    ...fs
      .readFileSync(path.join(root, "README.md"), "utf8")
      .matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g),
  ].flatMap(([, ref]) => {
    const target = ref.replace(/[?#].*$/, "");

    return isLocalImage(target) ? [target] : [];
  });

const isShipped = (file: string): boolean =>
  shipped.has(file) || [...shipped].some((entry) => file.startsWith(`${entry}/`));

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

  it("ships every local README image", () => {
    const images = readmeImages();

    expect(images.length).toBeGreaterThan(0);
    expect(
      images.filter((file) => !fs.existsSync(path.join(root, file)) || !isShipped(file)),
    ).toEqual([]);
  });

  it("keeps the by-url surfaces out of the tarball", () => {
    expect(shipped.has("system")).toBe(false);
  });
});
