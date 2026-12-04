import fs from "node:fs";
import { parse as parseYaml } from "yaml";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

if (!fs.existsSync(path.join(root, "dist/css/tokens.css"))) {
  fail("dist/ is missing. Run `pnpm run build` first. check.ts gates the build output.");
}

for (const name of ["tokens.css", "components.css"]) {
  const sheet = fs.readFileSync(path.join(root, "dist/css", name), "utf8");

  if (sheet.includes("./fonts/") || sheet.includes("berkeley-mono-variable-regular.woff2")) {
    fail(`${name} must not embed local font file URLs`);
  }
}

const css = fs.readFileSync(path.join(root, "dist/css/tokens.css"), "utf8");

if (!css.includes('@import url("https://cdn.uinaf.dev/fonts/berkeley-mono')) {
  fail("tokens.css must @import CDN Berkeley Mono");
}

if (!css.includes('@import "./components.css"')) {
  fail("tokens.css must @import ./components.css. Consumers import one file.");
}

if (css.includes('@import url("./components.css")')) {
  fail('tokens.css must import the sibling sheet as @import "./components.css", without url()');
}

const tokens = JSON.parse(fs.readFileSync(path.join(root, "dist/tokens.json"), "utf8")) as {
  groups: Record<string, Record<string, string>>;
};

const flat = JSON.parse(
  fs.readFileSync(path.join(root, "dist/tokens.flat.json"), "utf8"),
) as Record<string, string>;

const grouped = Object.values(tokens.groups).flatMap((g) => Object.entries(g));

if (grouped.length !== Object.keys(flat).length) {
  fail(
    `tokens.json has ${grouped.length} tokens, tokens.flat.json has ${Object.keys(flat).length}`,
  );
}

for (const [name, value] of grouped) {
  if (flat[name.slice(2)] !== value) {
    fail(`tokens.json ${name} does not match tokens.flat.json`);
  }
}

const templatesDir = path.join(root, "templates");
const templates = fs.readdirSync(templatesDir).filter((f) => f.endsWith(".html"));

if (templates.length === 0) {
  fail("templates/ has no .html files. Templates are standalone HTML.");
}

for (const file of templates) {
  const source = fs.readFileSync(path.join(templatesDir, file), "utf8");

  for (const banned of ["<x-dc", "<helmet", "ds-base.js", "support.js", "_ds_bundle"]) {
    if (source.includes(banned)) {
      fail(`templates/${file} contains ${banned}. Templates are standalone HTML (#31).`);
    }
  }
}

const REFERENCE_PAGES = [
  "product-landing",
  "dashboard",
  "login",
  "settings",
  "docs",
  "device-auth",
];

for (const name of REFERENCE_PAGES) {
  const source = path.join(root, "pages", `${name}.html`);

  if (!fs.existsSync(source)) {
    fail(`pages/${name}.html is missing. scripts/smoke-guide.ts and pages.json both name it.`);
  }

  if (!/@page\s+name="[^"]+"\s+description="[^"]*"/.test(fs.readFileSync(source, "utf8"))) {
    fail(`pages/${name}.html needs an @page name="…" description="…" marker`);
  }
}

if (fs.existsSync(path.join(root, "fonts"))) {
  fail("fonts/ must not exist in package root");
}

type PackageJson = {
  files?: Array<string>;
};

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as PackageJson;

const SHIPPED = {
  dist: "the build output with CSS, tokens, patterns, and the lint CLI",
  "DESIGN.md": "the visual and voice spec consumers are pointed at",
  assets: "the closed icon set. the policy tells consumers to pick from it",
} satisfies Record<string, string>;

const shipped = Object.keys(SHIPPED).sort();
const declared = [...(pkg.files ?? [])].sort();

if (declared.join("\n") !== shipped.join("\n")) {
  fail(
    `package.json files drifted from scripts/check.ts SHIPPED.\n  declared: ${declared.join(", ")}\n  expected: ${shipped.join(", ")}\nIf the change is intended, add or remove the entry in SHIPPED with a reason.`,
  );
}

for (const entry of shipped) {
  if (!fs.existsSync(path.join(root, entry))) {
    fail(`package.json files lists ${entry}, which does not exist`);
  }
}

const skillDir = path.join(root, "skills/uinaf-design");
const skill = fs.readFileSync(path.join(skillDir, "SKILL.md"), "utf8");
const frontmatter = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(skill)?.[1];

if (!frontmatter) {
  fail("skills/uinaf-design/SKILL.md has no frontmatter");
}

type SkillFrontmatter = {
  name?: unknown;
  description?: unknown;
  "disable-model-invocation"?: unknown;
};

const parseFrontmatter = (source: string): SkillFrontmatter => {
  try {
    return (parseYaml(source) ?? {}) as SkillFrontmatter;
  } catch (error) {
    return fail(`SKILL.md frontmatter is not valid YAML: ${(error as Error).message}`);
  }
};

const meta = parseFrontmatter(frontmatter);

if (meta.name !== "uinaf-design") {
  fail(`SKILL.md declares name \`${String(meta.name)}\`, expected \`uinaf-design\``);
}

if (typeof meta.description !== "string" || meta.description.trim().length < 40) {
  fail("SKILL.md needs a substantive `description` string");
}

if (meta["disable-model-invocation"] !== true) {
  fail("SKILL.md frontmatter must set disable-model-invocation: true");
}

const openai = fs.existsSync(path.join(skillDir, "agents/openai.yaml"))
  ? fs.readFileSync(path.join(skillDir, "agents/openai.yaml"), "utf8")
  : fail("skills/uinaf-design/agents/openai.yaml is missing");

type OpenAiConfig = {
  interface?: { display_name?: unknown; short_description?: unknown; default_prompt?: unknown };
  policy?: { allow_implicit_invocation?: unknown };
};

const parseOpenAi = (source: string): OpenAiConfig => {
  try {
    return (parseYaml(source) ?? {}) as OpenAiConfig;
  } catch (error) {
    return fail(`agents/openai.yaml is not valid YAML: ${(error as Error).message}`);
  }
};

const openaiConfig = parseOpenAi(openai);

for (const key of ["display_name", "short_description", "default_prompt"] as const) {
  const value = openaiConfig.interface?.[key];

  if (typeof value !== "string" || value.trim() === "") {
    fail(`agents/openai.yaml needs a non-empty string at interface.${key}`);
  }
}

if (openaiConfig.policy?.allow_implicit_invocation !== false) {
  fail("agents/openai.yaml must set policy.allow_implicit_invocation: false");
}

const publishSkillPath = path.join(root, ".agents/skills/design-artifact-publish/SKILL.md");

if (!fs.existsSync(publishSkillPath)) {
  fail(".agents/skills/design-artifact-publish/SKILL.md is missing");
}

const publishSkill = fs.readFileSync(publishSkillPath, "utf8");
const publishFrontmatter = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(publishSkill)?.[1];

if (!publishFrontmatter) {
  fail(".agents/skills/design-artifact-publish/SKILL.md has no frontmatter");
}

const publishMeta = parseFrontmatter(publishFrontmatter);

if (publishMeta.name !== "design-artifact-publish") {
  fail(
    `design-artifact-publish SKILL.md declares name \`${String(publishMeta.name)}\`, expected \`design-artifact-publish\``,
  );
}

if (typeof publishMeta.description !== "string" || publishMeta.description.trim().length < 40) {
  fail("design-artifact-publish SKILL.md needs a substantive `description` string");
}

if (!publishSkill.includes("pnpm run verify")) {
  fail("design-artifact-publish SKILL.md must require `pnpm run verify` before publishing");
}

const TRACKER_URL =
  /\bgithub\.com\/(?:(?:orgs|users)\/[^/\s"'<>)]+\/projects\b|[^/\s"'<>)]+\/[^/\s"'<>)]+\/(?:projects|issues|pull|milestones|discussions)\b)/i;

const publicSurfaceFiles = [
  "README.md",
  "DESIGN.md",
  "guide/index.html",
  ...["pages", "preview", "templates"].flatMap((dir) =>
    fs
      .readdirSync(path.join(root, dir))
      .filter((file) => file.endsWith(".html"))
      .sort()
      .map((file) => path.join(dir, file)),
  ),
];

for (const rel of publicSurfaceFiles) {
  const match = TRACKER_URL.exec(fs.readFileSync(path.join(root, rel), "utf8"));

  if (match) {
    fail(`${rel} contains a tracker or GitHub Project URL: ${match[0]}`);
  }
}

console.log("check ok");
