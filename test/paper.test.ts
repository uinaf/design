import { describe, expect, it } from "vite-plus/test";
import { compare, paperTokens } from "../scripts/paper.ts";

describe("Paper snapshots", () => {
  it("accepts native representations without treating local tokens as shared", () => {
    const expected = [
      { name: "--color-card", type: "color", value: "rgba(16, 16, 16, 0.55)" },
      { name: "--leading-tight", type: "lineHeight", value: 1.15 },
      { name: "--font-mono", type: "fontFamily", value: "Berkeley Mono Variable" },
    ];

    const tokens = [
      { name: "--color-card", type: "color", value: "rgb(16 16 16 / 55%)" },
      { name: "--font-mono", type: "fontFamily", value: '"Berkeley Mono Variable"' },
      { name: "--leading-tight", type: "lineHeight", value: "114.99999999999999%" },
      { name: "--local", type: "color", value: "#FFFFFF" },
    ];

    expect(compare(expected, { tokens })).toEqual({ differences: [], extra: ["--local"] });
  });

  it("reports missing, duplicate, mistyped and flattened shared tokens together", () => {
    const expected = paperTokens();

    const tokens = expected
      .filter((t) => t.name !== "--color-fg")
      .map((t) => {
        if (t.name === "--color-bg") {
          return { ...t, value: "rgb(10 10 10)" };
        }

        if (t.name === "--spacing-1") {
          return { ...t, type: "radius" };
        }

        return t;
      });

    tokens.push({ name: "--color-accent", type: "color", value: "#FFFFFF" });

    expect(compare(expected, { tokens }).differences).toEqual(
      expect.arrayContaining([
        "missing --color-fg",
        "duplicate --color-accent",
        expect.stringContaining("--color-bg: expected color var(--color-neutral-950)"),
        expect.stringContaining("--spacing-1: expected spacing"),
      ]),
    );
  });

  it("exports aliases after their targets for native token creation", () => {
    const seen = new Set<string>();

    for (const { name, value } of paperTokens()) {
      const target = /^var\((--[^)]+)\)$/.exec(String(value))?.[1];

      if (target) {
        expect(seen.has(target), name).toBe(true);
      }

      expect(seen.has(name), name).toBe(false);
      seen.add(name);
    }
  });
});
