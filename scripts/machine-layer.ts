import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const guide = path.join(root, "guide");

type Pattern = {
  name: string;
  slug: string;
  classes: Array<string>;
  use: string;
  markup: string;
  rules?: Array<string>;
  never?: Array<string>;
};

const components = JSON.parse(fs.readFileSync(path.join(root, "dist/components.json"), "utf8")) as {
  patterns: Array<Pattern>;
};

const previews = JSON.parse(fs.readFileSync(path.join(guide, "previews.json"), "utf8")) as Array<{
  slug: string;
  group: string;
  name: string;
  subtitle: string;
}>;

const write = (relative: string, body: string): void => {
  const target = path.join(guide, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, body);
};

const bullets = (heading: string, items?: Array<string>): string =>
  items?.length ? `\n**${heading}**\n${items.map((r) => `- ${r}`).join("\n")}\n` : "";

const uClasses = (html: string): Array<string> =>
  [
    ...new Set(
      [...html.matchAll(/class\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
        .flatMap((m) => (m[1] ?? m[2] ?? "").split(/\s+/))
        .filter((c) => c.startsWith("u-")),
    ),
  ].sort();

const classList = (classes: Array<string>): string =>
  classes.length ? classes.map((c) => `.${c}`).join(", ") : "none";

const relatedPatterns = (classes: Array<string>): Array<Pattern> =>
  components.patterns.filter((p) => p.classes.some((c) => classes.includes(c.replace(/^\./, ""))));

const patternLinks = (heading: string, classes: Array<string>): string => {
  const related = relatedPatterns(classes);

  if (related.length === 0) {
    return "";
  }

  const items = related.map((p) => `- [${p.name}](/patterns/${p.slug}.md) — ${p.use}`).join("\n");

  return `\n**${heading}**\n${items}\n`;
};

for (const name of fs.readdirSync(path.join(guide, "patterns"))) {
  if (name.endsWith(".md")) {
    fs.rmSync(path.join(guide, "patterns", name));
  }
}

fs.rmSync(path.join(guide, ".well-known"), { recursive: true, force: true });

for (const name of fs.readdirSync(path.join(guide, "preview"))) {
  if (name.endsWith(".md")) {
    fs.rmSync(path.join(guide, "preview", name));
  }
}

for (const p of components.patterns) {
  const markup = `\n\`\`\`html\n${p.markup}\n\`\`\`\n`;
  const classes = p.classes.length > 0 ? p.classes.join(", ") : "none. this entry is policy";
  write(
    `patterns/${p.slug}.md`,
    `# ${p.name}

${p.use}

**Classes** — ${classes}
${bullets("Rules", p.rules)}${bullets("Never", p.never)}${markup}
Import \`@uinaf/design/css\`, then copy the markup. Full contract: /components.json
`,
  );
}

for (const card of previews) {
  const html = fs.readFileSync(path.join(guide, "preview", `${card.slug}.html`), "utf8");
  const classes = uClasses(html);
  write(
    `preview/${card.slug}.md`,
    `# ${card.name}

${card.group}${card.subtitle ? ` — ${card.subtitle}` : ""}

Rendered card: /preview/${card.slug}.html

**Classes demonstrated** — ${classList(classes)}
${patternLinks("Related patterns", classes)}`,
  );
}

const pages = JSON.parse(fs.readFileSync(path.join(guide, "pages.json"), "utf8")) as Array<{
  slug: string;
  name: string;
  description: string;
}>;

for (const name of fs.readdirSync(path.join(guide, "pages"))) {
  if (name.endsWith(".md")) {
    fs.rmSync(path.join(guide, "pages", name));
  }
}

for (const page of pages) {
  const html = fs.readFileSync(path.join(guide, "pages", `${page.slug}.html`), "utf8");
  const classes = uClasses(html);
  write(
    `pages/${page.slug}.md`,
    `# ${page.name}

${page.description}

Rendered page: /pages/${page.slug}.html

**Classes used** — ${classList(classes)}
${patternLinks("Patterns on this page", classes)}
\`\`\`html
${html.trim()}
\`\`\`

Copy the markup and replace the content. Import \`@uinaf/design/css\` for the
classes above; take any custom value from /tokens.json.
`,
  );
}

const templates = JSON.parse(fs.readFileSync(path.join(guide, "templates.json"), "utf8")) as Array<{
  slug: string;
  name: string;
  description: string;
  canvas?: { width: number; height: number };
}>;

for (const name of fs.readdirSync(path.join(guide, "templates"))) {
  if (name.endsWith(".md")) {
    fs.rmSync(path.join(guide, "templates", name));
  }
}

for (const template of templates) {
  const html = fs.readFileSync(path.join(guide, "templates", `${template.slug}.html`), "utf8");
  const classes = uClasses(html);
  write(
    `templates/${template.slug}.md`,
    `# ${template.name}

${template.description}
${
  template.canvas
    ? `\nFixed export canvas: ${template.canvas.width}×${template.canvas.height}. Render it at that size; do not adapt it into a page.\n`
    : ""
}
Rendered template: /templates/${template.slug}.html

**Classes used** — ${classList(classes)}

\`\`\`html
${html.trim()}
\`\`\`

Copy the markup and replace the content. Import \`@uinaf/design/css\` for the
classes above; take any custom value from /tokens.json.
`,
  );
}

for (const [source, name] of [
  ["DESIGN.md", "design"],
  ["README.md", "readme"],
] as const) {
  write(`${name}.md`, fs.readFileSync(path.join(root, source), "utf8"));
}

write(
  "index.md",
  `# uinaf design system

Tokens, CSS primitives, and the pattern contract for uinaf interfaces.
Machine-readable by design: fetch a pattern instead of writing UI from memory.

## Start here

- /components.json — the pattern contract, ${components.patterns.length} patterns
- /tokens.json — design tokens, grouped
- /design.md — the spec: voice, type, color, structure, layout, guardrails

## Reference pages (${pages.length})

Whole screens. Start here when building a page rather than a component.

${pages.map((p) => `- [${p.name}](/pages/${p.slug}.md) — ${p.description}`).join("\n")}

## Templates (${templates.length})

uinaf.dev's own surfaces, and the fixed-size export artboards.

${templates.map((t) => `- [${t.name}](/templates/${t.slug}.md) — ${t.description}`).join("\n")}

## Patterns (${components.patterns.length})

${components.patterns.map((p) => `- [${p.name}](/patterns/${p.slug}.md) — ${p.use}`).join("\n")}

## Preview cards

${previews.map((c) => `- [${c.name}](/preview/${c.slug}.html) — ${c.group}${c.subtitle ? `, ${c.subtitle}` : ""}`).join("\n")}

## CSS

\`\`\`css
@import "@uinaf/design/css";
\`\`\`

With no bundler, link \`node_modules/@uinaf/design/dist/css/tokens.css\` instead. A browser does not resolve a bare specifier.

Berkeley Mono is licensed and loads from cdn.uinaf.dev. Never bundle it.
`,
);

write(
  "llms.txt",
  `# uinaf design system

> Tokens, CSS primitives, and a ${components.patterns.length}-pattern contract for building uinaf-branded interfaces. Fetch a pattern before writing any component.

Choose one relevant link below and fetch that Markdown artifact; do not load
the whole catalog. Start with design.md for voice and general rules.

## Guidelines

- [design.md](https://design.uinaf.dev/design.md): canonical voice, type, color, structure, components, layout, motion, and guardrails.
- [readme.md](https://design.uinaf.dev/readme.md): package installation and usage.

## Contract

- [components.json](https://design.uinaf.dev/components.json): every pattern with classes, use, rules, and nevers. Every pattern carries copyable markup.
- [tokens.json](https://design.uinaf.dev/tokens.json): design tokens grouped by role.

## Reference pages

Whole screens, markup included. Prefer these over assembling a page from patterns.

${pages.map((p) => `- [${p.name}](https://design.uinaf.dev/pages/${p.slug}.md): ${p.description}`).join("\n")}

## Templates

uinaf.dev's own surfaces plus the fixed-size export artboards.

${templates.map((t) => `- [${t.name}](https://design.uinaf.dev/templates/${t.slug}.md): ${t.description}`).join("\n")}

## Patterns

${components.patterns.map((p) => `- [${p.name}](https://design.uinaf.dev/patterns/${p.slug}.md): ${p.use}`).join("\n")}

## Optional

- [index.md](https://design.uinaf.dev/index.md): the complete guide as Markdown.
`,
);

// SAFETY: deploy identity changes every build; components.json stays byte-identical on a Worker-only deploy.
write(".well-known/build", `${process.env.GITHUB_SHA ?? "dev"}\n`);

const twins = fs.readdirSync(path.join(guide, "patterns")).filter((f) => f.endsWith(".md")).length;
const cards = fs.readdirSync(path.join(guide, "preview")).filter((f) => f.endsWith(".md")).length;
const pageTwins = fs.readdirSync(path.join(guide, "pages")).filter((f) => f.endsWith(".md")).length;

const templateTwins = fs
  .readdirSync(path.join(guide, "templates"))
  .filter((f) => f.endsWith(".md")).length;

console.log(
  `machine layer: ${twins} pattern twins, ${cards} preview twins, ${pageTwins} page twins, ${templateTwins} template twins, llms.txt, index.md`,
);
