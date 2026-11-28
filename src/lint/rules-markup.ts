import { splitTopLevel } from "./split.ts";
import type { Violation } from "./types.ts";

const lineOf = (source: string, index: number): number => source.slice(0, index).split("\n").length;

const CLASS_ATTR =
  /(?<![\w-])(?:class|className)\s{0,8}=\s{0,8}(?:"([^"]*)"|'([^']*)'|\{\s{0,8}"([^"]*)"\s{0,8}\}|\{\s{0,8}'([^']*)'\s{0,8}\})/g;

const classOccurrences = (source: string, wanted: string): Array<number> => {
  const hits: Array<number> = [];

  for (const match of source.matchAll(CLASS_ATTR)) {
    const value = match[1] ?? match[2] ?? match[3] ?? match[4] ?? "";

    if (value.split(/\s+/).includes(wanted)) {
      hits.push(match.index ?? 0);
    }
  }

  return hits;
};

const EMOJI = /\p{Emoji_Presentation}|\p{Emoji}\uFE0F/gu;

const ICON_FONT_CLASS =
  /^(?:(?:fa|fas|far|fab|fa-solid|fa-regular|glyphicon|mdi)-[a-z0-9-]+|material-icons(?:-[a-z]+)?|glyphicon)$/;

const UTILITY_TOKEN = /^u-[a-z0-9-]+$/;

/**
 * Longest base that leaves a modifier suffix: `u-btn--sm` → `u-btn`.
 *
 * A scan rather than one regex: `^(u-[a-z0-9-]*[a-z0-9])--[a-z0-9-]+$` has to
 * try every `--` split before it can reject, which is polynomial on a token
 * like `u-0--0--0--`. This rule ships in the tarball and reads class names out
 * of a consumer's markup, so that input is not ours to trust.
 */
export const modifierBase = (token: string): string | undefined => {
  if (!UTILITY_TOKEN.test(token)) {
    return undefined;
  }

  for (let index = token.length - 3; index >= 3; index -= 1) {
    if (token[index] !== "-" || token[index + 1] !== "-") {
      continue;
    }

    if (token[index - 1] !== "-") {
      return token.slice(0, index);
    }
  }

  return undefined;
};

const ICON_RAMP = new Map([
  [12, 1.75],
  [16, 1.5],
  [20, 1.25],
]);

const UNITLESS_PROPERTIES = new Set([
  "line-height",
  "font-weight",
  "opacity",
  "z-index",
  "flex",
  "flex-grow",
  "flex-shrink",
  "order",
  "zoom",
]);

let jsxStyleRules: (
  property: string,
  value: string,
  classes: string,
) => Array<Violation> = () => [];

export const setJsxStyleChecker = (
  checker: (property: string, value: string, classes: string) => Array<Violation>,
): void => {
  jsxStyleRules = checker;
};

let shippedClasses: ReadonlySet<string> = new Set();

let shippedByCollapsedName: ReadonlyMap<string, string> = new Map();
const collapseHyphens = (token: string): string => token.replaceAll(/-{2,}/g, "-");

export const setShippedClasses = (classes: Iterable<string>): void => {
  shippedClasses = new Set(classes);
  shippedByCollapsedName = new Map(
    [...shippedClasses].map((name) => [collapseHyphens(name), name]),
  );
};

export const checkMarkup = (source: string, file: string): Array<Violation> => {
  const violations: Array<Violation> = [];

  const add = (
    index: number,
    rule: string,
    severity: Violation["severity"],
    message: string,
    fix: string,
  ): void => {
    violations.push({ rule, severity, file, line: lineOf(source, index), message, fix });
  };

  const accents = classOccurrences(source, "u-btn--accent");

  if (accents.length > 1) {
    for (const index of accents.slice(1)) {
      add(
        index,
        "one-accent-per-view",
        "error",
        `${accents.length} accent buttons in one view`,
        "the accent is a laser pointer: keep one .u-btn--accent per view and make the rest .u-btn--primary or .u-btn--ghost",
      );
    }
  }

  for (const header of source.matchAll(
    /<header\b[^>]{0,2000}\bu-topbar\b[^>]{0,2000}>([\s\S]{0,20000}?)<\/header\s{0,8}>/gi,
  )) {
    const rows = classOccurrences(header[1], "u-topbar-row");

    if (rows.length <= 1) {
      continue;
    }

    const base = (header.index ?? 0) + header[0].indexOf(header[1]);

    for (const offset of rows.slice(1)) {
      add(
        base + offset,
        "topbar-single-row",
        "error",
        `${rows.length} .u-topbar-row elements in one .u-topbar. Product nav is ONE row.`,
        "collapse to a single 56px row: mark and name left, links right, at most one small button",
      );
    }
  }

  const shellOnRow =
    /(?:class|className)\s{0,8}=\s{0,8}["'{][^"'}]{0,300}\bu-shell-(\w{1,40})[^"'}]{0,300}\bu-topbar-row\b/.exec(
      source,
    );

  const shellOnRowReversed =
    /(?:class|className)\s{0,8}=\s{0,8}["'{][^"'}]{0,300}\bu-topbar-row\b[^"'}]{0,300}\bu-shell-(\w{1,40})/.exec(
      source,
    );

  const isFullPage = /<(main|article|section)\b/i.test(source) || /<\/header>\s*<\w/i.test(source);

  const delegatesContent =
    /<slot\b/i.test(source) || /\{\s{0,8}(?:props\.)?children\s{0,8}\}/.test(source);

  const shell = shellOnRow?.[1] ?? shellOnRowReversed?.[1];

  if (shell && isFullPage && !delegatesContent) {
    const shellClass = `u-shell-${shell}`;

    const onContent = [...source.matchAll(CLASS_ATTR)].some((match) => {
      const value = match[1] ?? match[2] ?? match[3] ?? match[4] ?? "";
      const classes = value.split(/\s+/);

      return classes.includes(shellClass) && !classes.includes("u-topbar-row");
    });

    if (!onContent) {
      add(
        shellOnRow?.index ?? shellOnRowReversed?.index ?? 0,
        "shared-gutter",
        "error",
        `.${shellClass} appears only on the topbar row`,
        `put .${shellClass} on the page's main content wrapper too. The row and content share one gutter.`,
      );
    }
  }

  const blank = (m: string): string => " ".repeat(m.length);

  // SAFETY: bodies are bounded; an unterminated `<!--` would make the scan quadratic on a crafted input.
  const renderable = source
    .replaceAll(/<!--[\s\S]{0,4000}?-->/g, blank)
    .replaceAll(/\/\*[\s\S]{0,4000}?\*\//g, blank)
    .replaceAll(/(^|\n)[^\S\n]{0,80}\/\/[^\n]{0,2000}/g, blank)
    // SAFETY: `</script >` is a valid end tag; a bare `</script>` match can be evaded.
    .replaceAll(/<script\b[\s\S]{0,20000}?<\/script\s{0,8}>/gi, blank)
    .replaceAll(/<style\b[\s\S]{0,20000}?<\/style\s{0,8}>/gi, blank);

  for (const match of renderable.matchAll(EMOJI)) {
    add(
      match.index ?? 0,
      "no-emoji",
      "error",
      `emoji ${match[0]} in markup`,
      "the system has no emoji; iconography is ↗ → · and hairlines",
    );
  }

  for (const match of source.matchAll(CLASS_ATTR)) {
    const value = match[1] ?? match[2] ?? match[3] ?? match[4] ?? "";
    const tokens = value.split(/\s+/).filter(Boolean);

    for (const token of tokens) {
      if (ICON_FONT_CLASS.test(token)) {
        add(
          match.index ?? 0,
          "no-icon-fonts",
          "error",
          `icon font class ${token}`,
          "no icon fonts; pick from the committed assets/icons/ set, or use ↗ → · and hairlines",
        );
        continue;
      }

      if (shippedClasses.size > 0 && UTILITY_TOKEN.test(token) && !shippedClasses.has(token)) {
        const meant = shippedByCollapsedName.get(collapseHyphens(token));
        add(
          match.index ?? 0,
          "unknown-class",
          "error",
          `${token} is not defined by @uinaf/design`,
          meant
            ? `rename it to ${meant}. The old name matches no rule and renders unstyled without failing.`
            : "remove it or pick a class the package defines. The stylesheet matches nothing, so this renders unstyled without failing.",
        );
        continue;
      }

      const base = modifierBase(token);

      if (!base || tokens.includes(base)) {
        continue;
      }

      // SAFETY: warn, not error: this rule ships in the tarball, so an error would break consumer builds on upgrade.
      add(
        match.index ?? 0,
        "modifier-base",
        "warn",
        `${token} without its base class ${base}`,
        `add ${base} alongside it. A modifier overrides part of its base, so it renders as unstyled content with one changed property on its own.`,
      );
    }
  }

  for (const match of source.matchAll(/<svg\b([^>]{0,2000})>/gi)) {
    const attributes = match[1] ?? "";

    const property = (name: string): number | undefined => {
      const styled = new RegExp(
        `(?:^|[;"'{\\s])${name}\\s{0,8}:\\s{0,8}(-?[\\d.]{1,12})`,
        "i",
      ).exec(attributes);

      const attribute = new RegExp(
        `(?:^|\\s)${name}\\s{0,8}=\\s{0,8}["']?(-?[\\d.]{1,12})`,
        "i",
      ).exec(attributes);

      const raw = styled?.[1] ?? attribute?.[1];

      return raw === undefined ? undefined : Number.parseFloat(raw);
    };

    const width = property("width");
    const height = property("height");
    const stroke = property("stroke-width");

    if (width === undefined && stroke === undefined) {
      continue;
    }

    const expected = width === undefined ? undefined : ICON_RAMP.get(width);

    // SAFETY: these warn for the same reason as modifier-base: the rule ships to consumers.
    if (width !== undefined && expected === undefined) {
      add(
        match.index ?? 0,
        "icon-size-ramp",
        "warn",
        `icon rendered at ${width}px`,
        "icons render at 16px, 12px in tags and meta rows, or 20px in large buttons and empty states. Nothing between.",
      );
    } else if (width !== undefined && height !== undefined && height !== width) {
      add(
        match.index ?? 0,
        "icon-size-ramp",
        "warn",
        `icon is ${width}×${height}, not square`,
        "the set is drawn on a 16-grid: render it square, so the stroke stays even",
      );
    } else if (expected !== undefined && stroke !== undefined && stroke !== expected) {
      add(
        match.index ?? 0,
        "icon-size-ramp",
        "warn",
        `${width}px icon with stroke-width ${stroke}`,
        `use stroke-width ${expected} at ${width}px. The ramp thickens the stroke as the glyph shrinks so the weight reads the same.`,
      );
    } else if (
      width === undefined &&
      stroke !== undefined &&
      ![...ICON_RAMP.values()].includes(stroke)
    ) {
      add(
        match.index ?? 0,
        "icon-size-ramp",
        "warn",
        `stroke-width ${stroke} is off the ramp`,
        "the only stroke widths are 1.5 at 16px, 1.75 at 12px, and 1.25 at 20px",
      );
    }
  }

  for (const match of source.matchAll(
    /<[a-z][a-z0-9-]{0,40}\s[^>]{0,2000}?style\s{0,8}=\s{0,8}\{\{((?:[^{}]|\{[^{}]*\})*)\}\}/gi,
  )) {
    const body = match[1];

    const jsxClasses = /(?<![\w-])(?:class|className)\s{0,8}=\s{0,8}["'{]([^"'}]*)["'}]/i.exec(
      match[0],
    )?.[1];

    for (const pair of splitTopLevel(body)) {
      const [rawKey, ...rest] = pair.split(":");

      if (rest.length === 0) {
        continue;
      }

      const key = rawKey.trim().replaceAll(/["']/g, "");
      const rawText = rest.join(":").trim();
      const quoted = /^["']/.test(rawText);
      const raw = rawText.replaceAll(/^["']|["']$/g, "");

      if (!key || !raw) {
        continue;
      }

      const property = key.replaceAll(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

      const value =
        !quoted && /^-?\d+(?:\.\d+)?$/.test(raw) && !UNITLESS_PROPERTIES.has(property)
          ? `${raw}px`
          : raw;

      for (const violation of jsxStyleRules(property, value, jsxClasses ?? "")) {
        add(match.index ?? 0, violation.rule, violation.severity, violation.message, violation.fix);
      }
    }
  }

  for (const match of source.matchAll(/style\s{0,8}=\s{0,8}["'{]([^"'}]*)["'}]/g)) {
    const style = match[1].toLowerCase();

    if (/border-left\s*:/.test(style) && /background(-color)?\s*:/.test(style)) {
      add(
        match.index ?? 0,
        "status-shape",
        "warn",
        "filled band with an accent left border",
        "status is a small dot plus a lowercase word, never a filled banner",
      );
    }
  }

  // SAFETY: bounded quantifier: the attribute list is scanned once, never backtracked.
  for (const match of source.matchAll(/<button\b([^>]{0,2000})>/gi)) {
    const attributes = match[1] ?? "";

    if (/(?:^|\s)type\s{0,8}=/i.test(attributes)) {
      continue;
    }

    add(
      match.index ?? 0,
      "button-type",
      "warn",
      "<button> without an explicit type",
      'add type="button". A bare <button> defaults to type="submit" and submits any form it sits in.',
    );
  }

  return violations;
};
