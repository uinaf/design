import { readFileSync } from "node:fs";
import { z } from "zod";
import { grouped } from "./tokens.ts";

const token = z.object({
  name: z.string().regex(/^--[\w-]+$/),
  type: z.string().min(1),
  value: z.union([z.string().min(1), z.number()]),
});

type Token = z.infer<typeof token>;

function project(group: string, name: string, value: string): Token | undefined {
  if (["motion", "shadows", "borders"].includes(group) || name === "--accent-glow") {
    return;
  }

  if (name === "--font-display") {
    return;
  }

  if (name === "--font-mono" || name === "--font-sans") {
    const family = value.split(",")[0].trim().replaceAll('"', "");

    return {
      name,
      type: "fontFamily",
      value: family === "Berkeley Mono" ? "Berkeley Mono Variable" : family,
    };
  }

  if (name.startsWith("--weight-")) {
    return {
      name: name.replace("--weight-", "--font-weight-"),
      type: "fontWeight",
      value: Number(value),
    };
  }

  if (name.startsWith("--leading-")) {
    return { name, type: "lineHeight", value: Number(value) };
  }

  if (name.startsWith("--text-")) {
    return { name, type: "fontSize", value };
  }

  if (group === "layout") {
    return {
      name,
      type: "container",
      value: value.replace(/^([\d.]+)rem$/, (_, n: string) => `${Number(n) * 16}px`),
    };
  }

  const size = value === "0" ? "0px" : value;

  if (name.startsWith("--tracking-")) {
    return { name, type: "letterSpacing", value: size };
  }

  if (group === "radius") {
    return { name, type: "radius", value: size };
  }

  if (group === "spacing" || name === "--link-underline-offset") {
    return { name: name.replace("--sp-", "--spacing-"), type: "spacing", value: size };
  }

  if (group === "typography") {
    throw new Error(`Missing Paper type for ${name}`);
  }

  return {
    name: name.replace("--", "--color-"),
    type: "color",
    value: value.replace("var(--", "var(--color-"),
  };
}

export function paperTokens(): Array<Token> {
  const result: Array<Token> = [];

  for (const { group, name, value } of grouped) {
    const mapped = project(group, name, value);

    if (mapped) {
      result.push(token.parse(mapped));
    }
  }

  return result;
}

function normalized({ type, value }: Token): string {
  const text = String(value);

  if (type === "fontFamily") {
    return text.replace(/^"(.+)"$/, "$1");
  }

  if (type === "lineHeight" && text.endsWith("%")) {
    return String(Number(text.slice(0, -1)) / 100);
  }

  if (type !== "color" || text.startsWith("var(")) {
    return text;
  }

  return text
    .toLowerCase()
    .replace(
      /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/,
      (_, r: string, g: string, b: string, a?: string) =>
        `rgb(${r} ${g} ${b}${a ? ` / ${Number((Number(a) * 100).toFixed(8))}%` : ""})`,
    );
}

export function compare(expected: Array<Token>, snapshot: unknown) {
  const { tokens } = z.object({ tokens: z.array(token) }).parse(snapshot);
  const actual = new Map<string, Token>();
  const duplicates = new Set<string>();

  for (const entry of tokens) {
    if (actual.has(entry.name)) {
      duplicates.add(entry.name);
    }

    actual.set(entry.name, entry);
  }

  const differences: Array<string> = [];

  for (const want of expected) {
    const have = actual.get(want.name);

    if (!have) {
      differences.push(`missing ${want.name}`);
    } else if (duplicates.has(want.name)) {
      differences.push(`duplicate ${want.name}`);
    } else if (have.type !== want.type || normalized(have) !== normalized(want)) {
      differences.push(
        `${want.name}: expected ${want.type} ${want.value}, got ${have.type} ${have.value}`,
      );
    }

    actual.delete(want.name);
  }

  return { differences, extra: [...actual.keys()] };
}

if (import.meta.main) {
  const path = process.argv[2];
  const tokens = paperTokens();

  if (!path) {
    console.log(JSON.stringify({ tokens }, null, 2));
  } else {
    const { differences, extra } = compare(tokens, JSON.parse(readFileSync(path, "utf8")));

    if (extra.length) {
      console.warn("Only in Paper:", extra.join(", "));
    }

    if (differences.length) {
      console.error(differences.join("\n"));
      process.exitCode = 1;
    } else {
      console.log(`${tokens.length} shared tokens match`);
    }
  }
}
