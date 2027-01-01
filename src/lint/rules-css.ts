import postcss from "postcss";
import { errorMessage } from "./guards.ts";
import { splitTopLevel } from "./split.ts";
import type { Violation } from "./types.ts";

const TYPE_SCALE = new Set([
  "10px",
  "11px",
  "13px",
  "14px",
  "16px",
  "20px",
  "24px",
  "32px",
  "40px",
]);

const GRANDFATHERED_SIZE = "12px";
const MAX_RADIUS_PX = 6;

const SPACING_PROPERTIES =
  /^(margin|padding)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$|^gap$|^(row|column)-gap$/;

const SPACED_PROPERTY_SPLIT = /\s+/;

const LAYOUT_STEPS = [4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 96];
const MICRO_STEPS = [2, 4, 6, 8, 10, 12, 14];
const MICRO_CEILING = 16;

const nearestStep = (size: number, steps: ReadonlyArray<number>): number =>
  steps.reduce((best, step) => (Math.abs(step - size) < Math.abs(best - size) ? step : best));

const spacingToken = (px: number): string => `--sp-${String(px / 4).replace(".", "-")}`;

const isToken = (value: string): boolean => /var\(\s*--/.test(value);

const withoutTokenReferences = (value: string): string => {
  let out = "";

  for (let i = 0; i < value.length; i += 1) {
    if (!/^var\(\s*--/i.test(value.slice(i, i + 64))) {
      out += value[i];
      continue;
    }

    let depth = 0;
    let j = i;

    for (; j < value.length; j += 1) {
      if (value[j] === "(") {
        depth += 1;
      }

      if (value[j] === ")") {
        depth -= 1;

        if (depth === 0) {
          break;
        }
      }
    }

    out += " ";
    i = j;
  }

  return out;
};

const ALLOWED_RAW_COLORS = new Set([
  "#000",
  "#000000",
  "#fff",
  "#ffffff",
  "transparent",
  "currentcolor",
  "inherit",
  "none",
  "unset",
  "initial",
]);

const NAMED_COLORS = new Set(
  `aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet
   brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan
   darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen
   darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey
   darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite
   forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew
   hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue
   lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon
   lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime
   limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple
   mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue
   mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid
   palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum
   powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen
   seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal
   thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen`
    .split(/\s+/)
    .filter(Boolean),
);

const COLOR_PROPERTY =
  /(^|-)color$|^(background|border|outline|fill|stroke|box-shadow|text-shadow|caret|accent|column-rule|text-emphasis|text-decoration|border-(top|right|bottom|left|block|inline)(-(start|end))?)($|-)/;

const COLOR_TOKEN =
  /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\s*\((?:[^()]|\([^()]*\))*\)|\b[a-z]{3,20}\b/gi;

const withoutLiterals = (value: string): string =>
  value.replaceAll(/"[^"]*"|'[^']*'/g, " ").replaceAll(/url\([^)]*\)/gi, " ");

const COMPOSED_COLOR = /\bcolor-mix\s*\(((?:[^()]|\([^()]*\))*)\)/gi;

const disallowedColors = (rawValue: string, property: string): Array<string> => {
  const acceptsColor = COLOR_PROPERTY.test(property);
  const offending: Array<string> = [];

  const value = withoutLiterals(rawValue).replaceAll(COMPOSED_COLOR, (_call, body: string) => {
    offending.push(...disallowedColors(body, property));

    return " ";
  });

  for (const match of withoutTokenReferences(value).matchAll(COLOR_TOKEN)) {
    const color = match[0].trim();
    const lower = color.toLowerCase();

    if (ALLOWED_RAW_COLORS.has(lower)) {
      continue;
    }

    if (/^[a-z]+$/i.test(lower)) {
      if (acceptsColor && NAMED_COLORS.has(lower)) {
        offending.push(color);
      }

      continue;
    }

    offending.push(color);
  }

  return offending;
};

const ONE_DIMENSIONAL_SEGMENT = /(^|[-_])(dot|pill|bar|spark|tick|avatar)s?([-_]|$)/i;

const looksOneDimensional = (selector: string): boolean =>
  [...selector.matchAll(/\.([a-zA-Z0-9_-]+)/g)].some((m) => ONE_DIMENSIONAL_SEGMENT.test(m[1]));

export const checkCss = (css: string, file: string): Array<Violation> => {
  const violations: Array<Violation> = [];
  let root: postcss.Root;

  try {
    root = postcss.parse(css, { from: file });
  } catch (error) {
    return [
      {
        rule: "parse-error",
        severity: "error",
        file,
        line: 1,
        message: `could not parse as CSS: ${errorMessage(error)}`,
        fix: "check the file is valid CSS, or exclude it from design:check",
      },
    ];
  }

  const add = (
    node: postcss.Node,
    rule: string,
    severity: Violation["severity"],
    message: string,
    fix: string,
  ): void => {
    violations.push({
      rule,
      severity,
      file,
      line: node.source?.start?.line ?? 1,
      message,
      fix,
    });
  };

  root.walkDecls((decl) => {
    const prop = decl.prop.toLowerCase();
    const value = decl.value.trim();
    const lower = value.toLowerCase();
    const selector = decl.parent?.type === "rule" ? decl.parent.selector : "";

    const inTokenDefinition = prop.startsWith("--");

    const offending = inTokenDefinition ? [] : disallowedColors(value, prop);

    if (offending.length > 0) {
      add(
        decl,
        "no-raw-color",
        "error",
        `raw color ${offending.join(", ")} in \`${prop}: ${value}\``,
        "use a token: var(--fg), var(--bg), var(--border), or var(--accent). See /tokens.json.",
      );
    }

    if (prop === "border-radius" || /^border-([a-z]+-)+radius$/.test(prop)) {
      const parts = /calc\(/i.test(value)
        ? [...value.matchAll(/(\d+(?:\.\d+)?)px/g)].map((m) => m[0])
        : value.split(SPACED_PROPERTY_SPLIT);

      for (const part of parts) {
        const px = /^(\d+(?:\.\d+)?)px$/.exec(part);

        if (!px) {
          continue;
        }

        const size = Number.parseFloat(px[1]);

        if (size === 9999 || size >= 999) {
          if (!looksOneDimensional(selector)) {
            add(
              decl,
              "radius-ceiling",
              "error",
              `pill radius on \`${selector || prop}\``,
              "9999px is only for one-dimension elements like dots and bars; use var(--radius-sm)",
            );
          }

          continue;
        }

        if (size > MAX_RADIUS_PX) {
          add(
            decl,
            "radius-ceiling",
            "error",
            `border-radius ${part} exceeds ${MAX_RADIUS_PX}px`,
            "uinaf corners are square-ish: use var(--radius-xs), var(--radius-sm), or var(--radius-md)",
          );
        }
      }
    }

    if (prop === "box-shadow" && lower !== "none") {
      const layers = splitTopLevel(value);

      const allowed = layers.every(
        (layer) =>
          layer.toLowerCase() === "none" ||
          /^var\(\s*--(accent-glow|shadow-glow-accent|shadow-none)\s*\)$/.test(layer),
      );

      if (!allowed) {
        add(
          decl,
          "no-box-shadow",
          "error",
          `box-shadow: ${value}`,
          "the system has no shadows; the one exception is var(--shadow-glow-accent)",
        );
      }
    }

    if (prop === "font-family" && !inTokenDefinition) {
      const primary = lower
        .split(",")[0]
        .trim()
        .replace(/^(['"])(.*)\1$/, "$2");

      const verbatim = primary === "berkeley mono" || primary === "gt america";

      if (!isToken(value) && !verbatim && lower !== "inherit") {
        add(
          decl,
          "font-family-locked",
          "error",
          `font-family: ${value}`,
          "use var(--font-sans) for GT America or var(--font-mono) for Berkeley Mono",
        );
      }
    }

    if (prop === "font-size" && !inTokenDefinition) {
      const known = TYPE_SCALE.has(lower) || lower === GRANDFATHERED_SIZE;
      const relative = /^(inherit|smaller|larger|\d*\.?\d+(em|rem|%|ex|ch))$/.test(lower);

      if (!isToken(value) && !known && !relative) {
        add(
          decl,
          "type-scale-only",
          "error",
          `font-size: ${value} is not on the scale`,
          `use one of ${[...TYPE_SCALE].join(", ")} or var(--text-*)`,
        );
      }
    }

    if (SPACING_PROPERTIES.test(prop) && !inTokenDefinition) {
      for (const part of withoutTokenReferences(value).split(SPACED_PROPERTY_SPLIT)) {
        const px = /^(-?\d+(?:\.\d+)?)px$/.exec(part);

        if (!px) {
          continue;
        }

        const size = Math.abs(Number.parseFloat(px[1]));

        if (size <= 1) {
          continue;
        }

        const micro = size < MICRO_CEILING;
        const steps = micro ? MICRO_STEPS : LAYOUT_STEPS;

        if (steps.includes(size)) {
          continue;
        }

        const nearest = nearestStep(size, steps);
        add(
          decl,
          "spacing-grid",
          "warn",
          `${prop}: ${part} is not a ${micro ? "micro" : "layout"} step`,
          `use var(${spacingToken(nearest)}), the ${nearest}px step${
            micro
              ? ". Micro spacing (under 16px, inside one row or control) has a 2px resolution"
              : ". Layout spacing sits on the published scale"
          }`,
        );
      }
    }
  });

  return violations;
};
