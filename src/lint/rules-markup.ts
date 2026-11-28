import { splitTopLevel } from "./split.ts";
import type { Violation } from "./types.ts";

/**
 * Markup rules over HTML and JSX. There is no full parse here on purpose: JSX
 * is not HTML, and a parser that chokes on one dialect is worse than a targeted
 * scan that is honest about its limits. Every rule below keys off class
 * attributes and tag shapes, which survive both dialects.
 *
 * Known limits: class values built at runtime (`className={cx(...)}`) are not
 * visible, and neither is markup assembled from fragments across files.
 */

const lineOf = (source: string, index: number): number => source.slice(0, index).split("\n").length;

/** Class attribute in either dialect, static values only. */
// Anchored so `data-class=` and `subclass=` are not read as class attributes.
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

// Emoji_Presentation only, plus explicit VS16 sequences. A blanket dingbat
// range would flag ✓ ✗ ↗ → ·, which the system uses *as* its iconography.
const EMOJI = /\p{Emoji_Presentation}|\p{Emoji}\uFE0F/gu;

/**
 * Matched per class token, not across the whole file, so prose mentioning
 * "fa-check" is not a violation. Deliberately excludes short generic prefixes
 * like `bi-` and `ti-`: `bi-weekly` is not an icon font, and a false positive
 * in a check that gates "done" is worse than a missed one.
 */
const ICON_FONT_CLASS =
  /^(?:(?:fa|fas|far|fab|fa-solid|fa-regular|glyphicon|mdi)-[a-z0-9-]+|material-icons(?:-[a-z]+)?|glyphicon)$/;

/**
 * `u-X--y` is a BEM modifier: it overrides part of `.u-X` and is wrong without
 * it. `.u-btn--primary` alone is a background colour on inline text, with no
 * padding, no border, no font, because `.u-btn` owns those.
 *
 * The rule needs no exemptions, because the system reserves `--` for exactly
 * this dependency. A standalone utility gets a single hyphen, as in `.u-link-plain`
 * *unsets* link styling and `.u-code-bleed` is a margin-only utility on
 * `.u-pre`, so neither wants a base and neither wears the spelling.
 */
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

/**
 * The icon ramp: stroke thickens as the glyph shrinks, so a 12px icon reads at
 * the same weight as a 16px one. Three pairs, and nothing between them.
 */
const ICON_RAMP = new Map([
  [12, 1.75],
  [16, 1.5],
  [20, 1.25],
]);

/** React leaves these unitless; everything else gets px appended to a number. */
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

/** Injected by the runner so JSX object styles reuse the real CSS rules. */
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

/**
 * Every `u-` class the shipped stylesheet defines, injected by the runner.
 *
 * Empty means the runner could not read the CSS, and the rule stays silent.
 * a check that invented its own list would report the whole namespace as
 * undefined the moment the two drifted.
 */
let shippedClasses: ReadonlySet<string> = new Set();

/**
 * Keyed on the name with `--` collapsed to `-`, so the fix line can name the
 * class the author meant. Every rename this rule is here to catch moved a
 * separator rather than a word: `u-btn-primary` → `u-btn--primary`.
 */
let byShape: ReadonlyMap<string, string> = new Map();
const shape = (token: string): string => token.replaceAll(/-{2,}/g, "-");

export const setShippedClasses = (classes: Iterable<string>): void => {
  shippedClasses = new Set(classes);
  byShape = new Map([...shippedClasses].map((name) => [shape(name), name]));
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

  // Counted per topbar, not per file: a page may legitimately contain more
  // than one topbar, and the rule is that no single one stacks its rows.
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

  // The topbar row and the page content must share a shell class, or the page
  // gets two different gutters and the nav visibly fails to line up.
  const shellOnRow =
    /(?:class|className)\s{0,8}=\s{0,8}["'{][^"'}]{0,300}\bu-shell-(\w{1,40})[^"'}]{0,300}\bu-topbar-row\b/.exec(
      source,
    );

  const shellOnRowReversed =
    /(?:class|className)\s{0,8}=\s{0,8}["'{][^"'}]{0,300}\bu-topbar-row\b[^"'}]{0,300}\bu-shell-(\w{1,40})/.exec(
      source,
    );

  // A pattern chunk is a fragment: it demonstrates the topbar and legitimately
  // has no page content to share a gutter with. Only a full page can violate this.
  const isFullPage = /<(main|article|section)\b/i.test(source) || /<\/header>\s*<\w/i.test(source);

  // A layout component owns the topbar and hands the content to whoever renders
  // it, so the shell class is in another file by construction and this file
  // holds no evidence either way. The rule is single-file, so it has to say so
  // rather than guess: `<slot />` and `{children}` are that signature.
  const delegatesContent =
    /<slot\b/i.test(source) || /\{\s{0,8}(?:props\.)?children\s{0,8}\}/.test(source);

  const shell = shellOnRow?.[1] ?? shellOnRowReversed?.[1];

  if (shell && isFullPage && !delegatesContent) {
    const shellClass = `u-shell-${shell}`;

    // Must appear on an element that is not a topbar row: two stacked rows both
    // carrying the shell class would otherwise satisfy a naive count.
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

  // Only text that actually renders: an emoji in a comment or a JS string is
  // source, not UI, and flagging it makes the rule noise in any .tsx file.
  const blank = (m: string): string => " ".repeat(m.length);

  // Bodies are bounded: an unterminated `<!--` would otherwise make each start
  // position scan to end of file, which is quadratic on a crafted input.
  const renderable = source
    .replaceAll(/<!--[\s\S]{0,4000}?-->/g, blank)
    .replaceAll(/\/\*[\s\S]{0,4000}?\*\//g, blank)
    .replaceAll(/(^|\n)[^\S\n]{0,80}\/\/[^\n]{0,2000}/g, blank)
    // `</script >` is a valid end tag; a bare `</script>` match can be evaded.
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

      // An error, unlike the style rules below: a `u-` class the package does
      // not define is not an opinion about taste, it is a dangling reference.
      // The stylesheet matches nothing, so the element renders as bare content
      // and nothing fails. This is how five renamed button classes survived
      // two commits and a clean design-check.
      if (shippedClasses.size > 0 && UTILITY_TOKEN.test(token) && !shippedClasses.has(token)) {
        const meant = byShape.get(shape(token));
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

      // Warn, not error: this rule ships in the tarball, and a new error would
      // turn every consumer's build red the moment they upgrade. The ratchet
      // makes it blocking here, where the baseline is zero.
      add(
        match.index ?? 0,
        "modifier-base",
        "warn",
        `${token} without its base class ${base}`,
        `add ${base} alongside it. A modifier overrides part of its base, so it renders as unstyled content with one changed property on its own.`,
      );
    }
  }

  // Sized icons only. An <svg> that carries neither a render size nor a stroke
  // width is a sparkline, a chart, or an icon sized by a class. None of them
  // have anything for this rule to judge, and guessing from viewBox would read
  // the 16-grid as a 16px render.
  for (const match of source.matchAll(/<svg\b([^>]{0,2000})>/gi)) {
    const attributes = match[1] ?? "";

    // Inline style wins over the presentation attribute, exactly as CSS does.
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

    // Warn for the same reason as modifier-base: the rule ships in the tarball.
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

  // JSX expresses inline styles as objects, so the quoted-string scan misses
  // them entirely on the .jsx/.tsx inputs this check advertises.
  for (const match of source.matchAll(
    /<[a-z][a-z0-9-]{0,40}\s[^>]{0,2000}?style\s{0,8}=\s{0,8}\{\{((?:[^{}]|\{[^{}]*\})*)\}\}/gi,
  )) {
    const body = match[1];

    // Carry the element's classes through, so a pill radius still passes on a
    // .u-dot in JSX exactly as it does in HTML.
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

      // React reads a bare number on a length property as pixels, so
      // `{ padding: 7, borderRadius: 20 }` is 7px and 20px.
      const value =
        !quoted && /^-?\d+(?:\.\d+)?$/.test(raw) && !UNITLESS_PROPERTIES.has(property)
          ? `${raw}px`
          : raw;

      for (const violation of jsxStyleRules(property, value, jsxClasses ?? "")) {
        add(match.index ?? 0, violation.rule, violation.severity, violation.message, violation.fix);
      }
    }
  }

  // A filled band with a coloured left edge is the SaaS alert box the system
  // replaces with a dot and a word.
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

  // A <button> defaults to type="submit". Inside a form that turns a styled
  // button into an accidental submit, and this markup is meant to be copied.
  // Bounded quantifier: the attribute list is scanned once, never backtracked.
  for (const match of source.matchAll(/<button\b([^>]{0,2000})>/gi)) {
    const attributes = match[1] ?? "";

    // Anchored on whitespace or the tag name, not \b: a word boundary also
    // matches inside `data-type=`, which would let a bare button pass.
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
