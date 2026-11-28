import { describe, expect, it } from "vite-plus/test";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { attributeValues } from "./attributes.ts";

const root = resolve(import.meta.dirname, "..");

type Pattern = {
  name: string;
  classes: Array<string>;
  use: string;
  markup: string;
};

const components = JSON.parse(readFileSync(resolve(root, "src/components.json"), "utf8")) as {
  patterns: Array<Pattern>;
};

const css =
  readFileSync(resolve(root, "src/tokens.css"), "utf8") +
  readFileSync(resolve(root, "src/components.css"), "utf8");

const definedClasses = new Set([...css.matchAll(/\.(u-[a-zA-Z0-9_-]+)/g)].map((m) => m[1]));

const referenced = (p: Pattern): Array<string> =>
  p.classes.map((c) => c.replace(/^\./, "").split(/[\s:>,[]/)[0]).filter((c) => c.startsWith("u-"));

describe("components.json", () => {
  it("names only classes the CSS defines", () => {
    const undefined_ = components.patterns.flatMap((p) =>
      referenced(p)
        .filter((c) => !definedClasses.has(c))
        .map((c) => `${p.name} → .${c}`),
    );

    expect(undefined_).toEqual([]);
  });

  it("gives every pattern a use", () => {
    const missing = components.patterns.filter((pattern) => pattern.use.trim() === "");
    expect(missing.map((pattern) => pattern.name)).toEqual([]);
  });

  it("keeps markup free of unresolved placeholders in attributes", () => {
    const broken = components.patterns
      .filter((p) => p.markup && /(?:src|href)="…"/.test(p.markup))
      .map((p) => p.name);

    expect(broken).toEqual([]);
  });

  it("gives copyable markup to every pattern, policy entries included", () => {
    const missing = components.patterns.filter((p) => !p.markup).map((p) => p.name);
    expect(missing).toEqual([]);
  });

  it("gives every pattern markup that uses at least one of its own classes", () => {
    const classTokens = (markup: string): Set<string> =>
      new Set(attributeValues(markup, "class").flatMap((v) => v.split(/\s+/).filter(Boolean)));

    const mismatched = components.patterns
      .filter((p) => {
        if (p.classes.length === 0) {
          return false;
        }

        const used = classTokens(p.markup);

        return !p.classes.some((c) => used.has(c.replace(/^\./, "")));
      })
      .map((p) => p.name);

    expect(mismatched).toEqual([]);
  });
});

describe("every class is demonstrated", () => {
  const classTokens = (html: string): Array<string> =>
    attributeValues(html, "class").flatMap((v) => v.split(/\s+/).filter(Boolean));

  const markupCorpus = components.patterns.map((p) => p.markup);

  const htmlFiles = ["preview", "pages", "templates"].flatMap((dir) =>
    readdirSync(resolve(root, dir))
      .filter((f) => f.endsWith(".html"))
      .map((f) => ({ file: `${dir}/${f}`, html: readFileSync(resolve(root, dir, f), "utf8") })),
  );

  const htmlCorpus = htmlFiles.map((f) => f.html);

  it("shows every u-* class the CSS defines somewhere copyable", () => {
    const shown = new Set([...htmlCorpus, ...markupCorpus].flatMap(classTokens));
    const orphans = [...definedClasses].filter((c) => !shown.has(c));
    expect(orphans.sort()).toEqual([]);
  });

  it("uses no u-* class the CSS leaves undefined", () => {
    const dangling = htmlFiles.flatMap(({ file, html }) =>
      [...new Set(classTokens(html))]
        .filter((c) => c.startsWith("u-") && !definedClasses.has(c))
        .map((c) => `${file} → .${c}`),
    );

    expect(dangling.sort()).toEqual([]);
  });

  it("demonstrates every contract class in the pattern that declares it", () => {
    const undemonstrated = components.patterns.flatMap((p) => {
      const own = new Set(classTokens(p.markup));

      return referenced(p)
        .filter((c) => !own.has(c))
        .map((c) => `${p.name} → .${c}`);
    });

    expect(undemonstrated.sort()).toEqual([]);
  });
});

describe("class extraction", () => {
  it("does not treat URL fragments as defined classes", () => {
    const raw =
      readFileSync(resolve(root, "src/tokens.css"), "utf8") +
      readFileSync(resolve(root, "src/components.css"), "utf8");

    const stripped = raw
      .replaceAll(/\/\*[\s\S]*?\*\//g, " ")
      .replaceAll(/url\([^)]*\)/g, " ")
      .replaceAll(/"[^"]*"|'[^']*'/g, " ");

    const defined = new Set(
      [...stripped.matchAll(/\.([a-zA-Z_][a-zA-Z0-9_-]*)/g)].map((m) => m[1]),
    );

    expect(defined.has("dev")).toBe(false);
    expect(defined.has("css")).toBe(false);
    expect(defined.has("uinaf")).toBe(true);
  });
});
