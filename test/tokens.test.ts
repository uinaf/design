import { describe, expect, it } from "vite-plus/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";

const root = resolve(import.meta.dirname, "..");

describe("tokens.css", () => {
  const css = readFileSync(resolve(root, "src/tokens.css"), "utf8");

  it("pairs GT America with Berkeley Mono without shipping local fonts", () => {
    expect(css).toContain("cdn.uinaf.dev/fonts/gt-america/standard/font.css");
    expect(css).toContain('--font-sans: "GT America"');
    expect(css).toContain("--font-display: var(--font-sans)");
    expect(css).toContain("cdn.uinaf.dev/fonts/berkeley-mono");
    expect(css).not.toContain("./fonts/");
  });

  it("exposes core semantic tokens", () => {
    expect(css).toContain("--accent:");
    expect(css).toContain("--bg:");
    expect(css).toContain("--font-mono:");
  });

  it("keeps element defaults at zero specificity", () => {
    const bare = [...css.matchAll(/^\.uinaf [a-z][^,{]*/gm)].map((m) => m[0].trim());
    expect(bare).toEqual([]);
  });
});

describe("package boundary", () => {
  it("does not ship fonts/ in package files", () => {
    const pkg = z
      .object({ files: z.array(z.string()) })
      .parse(JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")));

    expect(pkg.files).not.toContain("fonts");
    expect(pkg.files.every((f) => !f.includes("font"))).toBe(true);
  });
});
