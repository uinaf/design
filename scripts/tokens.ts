import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";

export const css = fs.readFileSync(path.resolve(import.meta.dirname, "../src/tokens.css"), "utf8");

export const vars: Array<readonly [string, string]> = [];

postcss.parse(css, { from: "src/tokens.css" }).walkDecls((decl) => {
  if (decl.prop.startsWith("--")) {
    vars.push([decl.prop.slice(2), decl.value.trim()] as const);
  }
});

const groupRules: ReadonlyArray<readonly [string, RegExp]> = [
  ["typography", /^(font|text|leading|tracking|weight)-/],
  ["neutrals", /^neutral-/],
  ["accent", /^accent(-|$)/],
  ["links", /^link(-|$)/],
  ["slime", /^slime-/],
  ["viz", /^viz-/],
  ["status", /^(ok|warn|error|info)$/],
  ["spacing", /^sp-/],
  ["radius", /^radius-/],
  ["borders", /^hairline(-|$)/],
  ["shadows", /^shadow-/],
  ["motion", /^(ease|duration|stagger)-/],
  ["layout", /^container-/],
  ["semantic", /^(bg|fg|border|tick)(-|$)/],
];

export const groups: Record<string, Record<string, string>> = Object.fromEntries(
  groupRules.map(([name]) => [name, {}]),
);

const ungrouped: Array<string> = [];

export const grouped: Array<{ group: string; name: string; value: string }> = [];

for (const [name, value] of vars) {
  const rule = groupRules.find(([, pattern]) => pattern.test(name));

  if (!rule) {
    ungrouped.push(name);
    continue;
  }

  groups[rule[0]][`--${name}`] = value;
  grouped.push({ group: rule[0], name: `--${name}`, value });
}

if (ungrouped.length > 0) {
  throw new Error(
    `tokens.json: no group for ${ungrouped.map((n) => `--${n}`).join(", ")}. Add a rule to groupRules in scripts/tokens.ts`,
  );
}
