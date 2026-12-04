import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { checkCss } from "./rules-css.ts";
import { checkMarkup, setJsxStyleChecker, setShippedClasses } from "./rules-markup.ts";
import type { Violation } from "./types.ts";

export type { Severity, Violation } from "./types.ts";

export { checkCss } from "./rules-css.ts";

export { checkMarkup } from "./rules-markup.ts";

const CSS_EXTENSIONS = new Set([".css"]);
const MARKUP_EXTENSIONS = new Set([".html", ".htm", ".jsx", ".tsx", ".astro", ".svelte", ".vue"]);

const SKIP_DIRECTORIES = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  ".wrangler",
  "coverage",
  ".turbo",
  "vendor",
]);

export type CheckOptions = {
  /** Files or directories to scan; defaults to the working directory. */
  paths?: Array<string>;
  ignore?: Array<string>;
  /**
   * Named rules that do not apply to a class of file. Unlike `ignore`, the file
   * is still linted by every other rule. An export artboard obeys no viewport
   * rule, but it still may not carry an emoji or a raw hex.
   */
  except?: Array<RuleException>;
  /** Root that skip-directory names are judged against. */
  relativeTo?: string;
};

/** Rules waived for paths containing `path`. A rule name that matches nothing
 *  waives nothing, so a typo fails closed: the rule stays live and reports. */
export type RuleException = { path: string; rules: Array<string> };

setJsxStyleChecker((property, value, classes) => {
  const selector =
    classes
      .split(/\s+/)
      .filter(Boolean)
      .map((c) => `.${c}`)
      .join("") || "*";

  return checkCss(`${selector}{${property}:${value}}`, "jsx").map((v) => ({ ...v, line: 1 }));
});

const STYLESHEETS = [
  ["../tokens.css", "../components.css"],
  ["../css/tokens.css", "../css/components.css"],
];

const utilityClasses = (css: string): Array<string> =>
  [
    ...css
      .replaceAll(/\/\*[\s\S]*?\*\//g, " ")
      .replaceAll(/url\([^)]*\)/g, " ")
      .replaceAll(/"[^"]*"|'[^']*'/g, " ")
      .matchAll(/\.(u-[a-zA-Z0-9_-]+)/g),
  ].map((match) => match[1]);

const packageClasses = ((): Array<string> => {
  for (const pair of STYLESHEETS) {
    const files = pair.map((relative) => path.join(import.meta.dirname, relative));

    if (!files.every((file) => fs.existsSync(file))) {
      continue;
    }

    return utilityClasses(files.map((file) => fs.readFileSync(file, "utf8")).join("\n"));
  }

  return [];
})();

setShippedClasses(packageClasses);

export const collectFiles = (
  roots: Array<string>,
  ignore: Array<string> = [],
  relativeTo: string = process.cwd(),
): Array<string> => {
  const found: Array<string> = [];
  const ignored = (file: string): boolean => ignore.some((pattern) => file.includes(pattern));
  const seen = new Set<string>();

  const walk = (target: string): void => {
    const stat = fs.statSync(target, { throwIfNoEntry: false });

    if (!stat) {
      return;
    }

    const real = fs.realpathSync.native(target);

    if (seen.has(real)) {
      return;
    }

    seen.add(real);

    if (stat.isFile()) {
      const ext = path.extname(target).toLowerCase();
      const within = path.relative(relativeTo, target);
      const judged = within && !within.startsWith("..") ? within : target;

      const inSkipped = judged
        .split(path.sep)
        .slice(0, -1)
        .some((segment) => SKIP_DIRECTORIES.has(segment));

      if (
        (CSS_EXTENSIONS.has(ext) || MARKUP_EXTENSIONS.has(ext)) &&
        !ignored(target) &&
        !inSkipped
      ) {
        found.push(target);
      }

      return;
    }

    if (!stat.isDirectory()) {
      return;
    }

    if (SKIP_DIRECTORIES.has(path.basename(target))) {
      return;
    }

    for (const entry of fs.readdirSync(target)) {
      walk(path.join(target, entry));
    }
  };

  for (const root of roots) {
    walk(root);
  }

  return found.sort();
};

const DISABLE_NEXT_LINE =
  /(?:<!--|\/\*)\s{0,8}design-check-disable-next-line\s{1,8}([a-z][a-z-]*)\s{0,8}(?:-->|\*\/)/g;

const suppressions = (source: string): Array<{ line: number; rule: string }> =>
  [...source.matchAll(DISABLE_NEXT_LINE)].map((match) => ({
    line: source.slice(0, match.index ?? 0).split("\n").length + 1,
    rule: match[1] ?? "",
  }));

const applySuppressions = (source: string, violations: Array<Violation>): Array<Violation> => {
  const rules = suppressions(source);

  if (rules.length === 0) {
    return violations;
  }

  return violations.filter(
    (violation) => !rules.some((s) => s.line === violation.line && s.rule === violation.rule),
  );
};

/**
 * Files this branch touched: committed changes against the base, uncommitted
 * edits to tracked files, and untracked new files. All three matter. A Stop
 * hook runs mid-work, so the most common case is an edit that is not committed
 * yet, and a brand new component is untracked.
 *
 * Enumerated through git argv rather than a shell pipeline, so a filename with
 * a space in it survives.
 */
export const changedFiles = (base = "origin/main"): Array<string> => {
  let repoRoot: string;

  try {
    repoRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch (error) {
    const stderr = String((error as { stderr?: Buffer | string }).stderr ?? "").trim();
    throw new Error(`--changed needs a git repository${stderr ? `: ${stderr}` : ""}`, {
      cause: error,
    });
  }

  if (!repoRoot) {
    throw new Error("--changed needs a git repository");
  }

  const git = (args: Array<string>): Array<string> => {
    try {
      return execFileSync("git", ["-C", repoRoot, args[0], "-z", ...args.slice(1)], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      })
        .split("\0")
        .filter(Boolean);
    } catch (error) {
      const stderr = String((error as { stderr?: Buffer }).stderr ?? "").trim();
      throw new Error(
        `--changed could not run \`git ${args.join(" ")}\`${stderr ? `: ${stderr}` : ""}`,
        { cause: error },
      );
    }
  };

  let hasBase = true;

  try {
    execFileSync("git", ["rev-parse", "--verify", "--quiet", `${base}^{commit}`], {
      stdio: "ignore",
    });
  } catch {
    hasBase = false;
  }

  // SAFETY: a missing base must throw; failing open would drop every committed change and report clean.
  if (!hasBase) {
    throw new Error(
      `--changed cannot resolve base ref \`${base}\`. Fetch it, or pass --base <ref> (e.g. --base main).`,
    );
  }

  const linted = (file: string): boolean => {
    const ext = path.extname(file).toLowerCase();

    return CSS_EXTENSIONS.has(ext) || MARKUP_EXTENSIONS.has(ext);
  };

  return [
    ...new Set([
      ...git(["diff", "--name-only", "--diff-filter=d", `${base}...HEAD`]),
      ...git(["diff", "--name-only", "--diff-filter=d", "HEAD"]),
      ...git(["ls-files", "--others", "--exclude-standard"]),
    ]),
  ]
    .flatMap((file) => {
      const resolved = path.resolve(repoRoot, file);

      return linted(file) && fs.existsSync(resolved) ? [resolved] : [];
    })
    .sort();
};

/**
 * The git root, which is what skip-directory names must be judged against.
 * Inferring a root from the changed files instead would take `node_modules` as
 * the root when every changed file sits inside it, and lint the lot.
 */
export const gitRoot = (): string | undefined => {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return undefined;
  }
};

export const checkFile = (file: string): Array<Violation> => {
  const source = fs.readFileSync(file, "utf8");
  const ext = path.extname(file).toLowerCase();

  if (CSS_EXTENSIONS.has(ext)) {
    return applySuppressions(source, checkCss(source, file));
  }

  const violations = checkMarkup(source, file);

  for (const block of source.matchAll(/<style[^>]{0,500}>([\s\S]{0,100000}?)<\/style\s{0,8}>/g)) {
    const offset = source.slice(0, block.index ?? 0).split("\n").length - 1;

    for (const violation of checkCss(block[1], file)) {
      violations.push({ ...violation, line: violation.line + offset });
    }
  }

  for (const tag of source.matchAll(/<[a-z][a-z0-9-]{0,40}\s[^>]{0,2000}>/gi)) {
    const declarations = /\sstyle\s{0,8}=\s{0,8}["']([^"']*)["']/i.exec(tag[0])?.[1]?.trim();

    if (!declarations) {
      continue;
    }

    const classes = /\s(?:class|className)\s*=\s*["'{]([^"'}]*)["'}]/i.exec(tag[0])?.[1];
    const line = source.slice(0, tag.index ?? 0).split("\n").length;

    const selector = (classes ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .map((c) => `.${c}`)
      .join("");

    for (const violation of checkCss(`${selector || "*"}{${declarations}}`, file)) {
      violations.push({ ...violation, line });
    }
  }

  return applySuppressions(source, violations);
};

export const check = (options: CheckOptions = {}): Array<Violation> => {
  const roots = options.paths?.length ? options.paths : [process.cwd()];
  const missing = roots.filter((root) => !fs.existsSync(root));

  if (missing.length > 0) {
    throw new Error(`no such path: ${missing.join(", ")}`);
  }

  const except = options.except ?? [];

  const waived = (violation: Violation): boolean =>
    except.some(
      (entry) => violation.file.includes(entry.path) && entry.rules.includes(violation.rule),
    );

  const files = collectFiles(roots, options.ignore ?? [], options.relativeTo);

  const searched = options.relativeTo
    ? collectFiles([options.relativeTo], options.ignore ?? [], options.relativeTo)
    : files;

  setShippedClasses([
    ...packageClasses,
    ...searched
      .filter((file) => CSS_EXTENSIONS.has(path.extname(file).toLowerCase()))
      .flatMap((file) => utilityClasses(fs.readFileSync(file, "utf8"))),
  ]);

  try {
    return files.flatMap(checkFile).filter((violation) => !waived(violation));
  } finally {
    setShippedClasses(packageClasses);
  }
};

export const countByRule = (violations: Array<Violation>): Record<string, number> => {
  const counts: Record<string, number> = {};

  for (const violation of violations) {
    counts[violation.rule] = (counts[violation.rule] ?? 0) + 1;
  }

  return counts;
};

export type RatchetResult = {
  passed: boolean;
  risen: Array<{ rule: string; was: number; now: number }>;
  improved: Array<{ rule: string; was: number; now: number }>;
};

/**
 * Compare against the recorded baseline. Legacy pages migrate gradually; new
 * violations are blocked. Falling counts are reported as `improved` so the
 * caller can re-record the baseline; this function does not write anything.
 */
export const compareRatchet = (
  baseline: Record<string, number>,
  current: Record<string, number>,
): RatchetResult => {
  const rules = new Set([...Object.keys(baseline), ...Object.keys(current)]);
  const risen: RatchetResult["risen"] = [];
  const improved: RatchetResult["improved"] = [];

  for (const rule of rules) {
    const was = baseline[rule] ?? 0;
    const now = current[rule] ?? 0;

    if (now > was) {
      risen.push({ rule, was, now });
    }

    if (now < was) {
      improved.push({ rule, was, now });
    }
  }

  return { passed: risen.length === 0, risen, improved };
};

export const formatViolation = (violation: Violation): string =>
  `${violation.file}:${violation.line}  ${violation.severity === "error" ? "error" : "warn "}  ${violation.rule}\n    ${violation.message}\n    → ${violation.fix}`;

export const hasErrors = (violations: Array<Violation>): boolean =>
  violations.some((v) => v.severity === "error");

export const summarise = (violations: Array<Violation>): string => {
  const errors = violations.filter((v) => v.severity === "error").length;
  const warnings = violations.length - errors;
  const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;

  return `${plural(errors, "error")}, ${plural(warnings, "warning")}`;
};
