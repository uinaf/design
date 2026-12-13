import { describe, expect, it } from "vite-plus/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { attributeValues } from "./attributes.ts";

const root = resolve(import.meta.dirname, "..");

type Pattern = { name: string; markup?: string };

const patterns = (
  JSON.parse(readFileSync(resolve(root, "src/components.json"), "utf8")) as {
    patterns: Array<Pattern>;
  }
).patterns.filter((p): p is Required<Pattern> => Boolean(p.markup));

describe("pattern markup", () => {
  it("gives every button an explicit type", () => {
    const bare = patterns
      .filter((p) => /<button(?![^>]*\btype=)/.test(p.markup))
      .map((p) => p.name);

    expect(bare).toEqual([]);
  });

  it("resolves label, description and control references within each example", () => {
    const references = ["for", "aria-labelledby", "aria-describedby", "aria-controls"];

    for (const { name, markup } of patterns) {
      const ids = attributeValues(markup, "id");
      const targets = references.flatMap((key) => attributeValues(markup, key));

      for (const target of targets) {
        for (const id of target.split(/\s+/)) {
          expect(
            ids.filter((value) => value === id),
            name,
          ).toEqual([id]);
        }
      }
    }
  });

  const OWNED =
    /(?:^|[;\s])(color|background(?:-color|-image)?|border(?!-)|border-color|border-radius|box-shadow|font-family|font-size)\s*:\s*([^;]+)/gi;

  const hasHardcodedOwnedValue = (markup: string): boolean =>
    attributeValues(markup, "style")
      .map((style) => style.replaceAll(/\/\*[\s\S]*?\*\//g, " "))
      .some((style) =>
        [...style.matchAll(OWNED)].some((d) => !/^var\(--[a-z0-9-]+\)$/i.test(d[2].trim())),
      );

  it("keeps hardcoded token-owned values out of inline styles", () => {
    const offenders = patterns.filter((p) => hasHardcodedOwnedValue(p.markup)).map((p) => p.name);
    expect(offenders).toEqual([]);
  });

  it("still rejects a hardcoded token-owned value", () => {
    expect(hasHardcodedOwnedValue('<i style="background:#b6ff3c"></i>')).toBe(true);
    expect(hasHardcodedOwnedValue('<i style="font-size:13px"></i>')).toBe(true);
    expect(hasHardcodedOwnedValue('<i STYLE="BACKGROUND:#b6ff3c"></i>')).toBe(true);
    expect(hasHardcodedOwnedValue("<i style='font-size:13px'></i>")).toBe(true);
    expect(hasHardcodedOwnedValue("<i style=background:#b6ff3c></i>")).toBe(true);
    expect(hasHardcodedOwnedValue('<i style="background/**/:#b6ff3c"></i>')).toBe(true);
    expect(hasHardcodedOwnedValue('<i style="background-color:#b6ff3c"></i>')).toBe(true);
    expect(hasHardcodedOwnedValue('<i style="border-color:#222"></i>')).toBe(true);
    expect(hasHardcodedOwnedValue('<i style="background-color:var(--viz-2)"></i>')).toBe(false);
    expect(hasHardcodedOwnedValue('<i style="border-width:1px"></i>')).toBe(false);
    expect(hasHardcodedOwnedValue('<i data-style="background:#b6ff3c"></i>')).toBe(false);
    expect(hasHardcodedOwnedValue('<i style="width:44%;background:var(--viz-1)"></i>')).toBe(false);
  });

  const ICON_FONT = /^(?:fa-|icon-|material-icons$)/i;

  const usesIconFont = (markup: string): boolean =>
    attributeValues(markup, "class")
      .flatMap((value) => value.split(/\s+/).filter(Boolean))
      .some((token) => ICON_FONT.test(token));

  it("uses no icon fonts", () => {
    const offenders = patterns.filter((p) => usesIconFont(p.markup)).map((p) => p.name);
    expect(offenders).toEqual([]);
  });

  it("still rejects an icon font in any quoting form", () => {
    expect(usesIconFont('<i class="fa-bug"></i>')).toBe(true);
    expect(usesIconFont("<i class='fa-bug'></i>")).toBe(true);
    expect(usesIconFont("<i class=material-icons></i>")).toBe(true);
    expect(usesIconFont('<i CLASS="icon-star"></i>')).toBe(true);
    expect(usesIconFont('<i class="u-btn"></i>')).toBe(false);
    expect(usesIconFont('<i class="u-notification-icon-slot"></i>')).toBe(false);
  });
});
