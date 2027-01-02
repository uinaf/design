import fs from "node:fs";
import path from "node:path";
import { CDN } from "../src/cdn.ts";
import { writeMachineLayer, type PageEntry, type PreviewEntry } from "./machine-layer.ts";

type CardMeta = Omit<PreviewEntry, "slug">;

const root = path.resolve(import.meta.dirname, "..");
const system = path.join(root, "system");
const guide = path.join(root, "guide");

fs.rmSync(guide, { recursive: true, force: true });

fs.mkdirSync(guide);

fs.copyFileSync(path.join(system, "index.html"), path.join(guide, "index.html"));

for (const file of [
  "css/tokens.css",
  "css/components.css",
  "components.json",
  "tokens.json",
  "patterns",
]) {
  fs.cpSync(path.join(root, "dist", file), path.join(guide, path.basename(file)), {
    recursive: true,
  });
}

fs.cpSync(path.join(root, "assets/icons"), path.join(guide, "assets/icons"), { recursive: true });

fs.copyFileSync(path.join(root, "assets/banner.webp"), path.join(guide, "assets/banner.webp"));

fs.cpSync(
  path.join(system, "assets/repository-icons"),
  path.join(guide, "assets/repository-icons"),
  {
    recursive: true,
  },
);

const parseCard = (html: string, file: string): CardMeta => {
  const m = html.match(/@dsCard\s+group="([^"]+)"\s+name="([^"]+)"(?:\s+subtitle="([^"]*)")?/);

  if (!m) {
    throw new Error(`system/preview/${file} has no @dsCard group="…" name="…" marker`);
  }

  return { group: m[1], name: m[2], subtitle: m[3] ?? "" };
};

const guideChrome = `<!-- guide-chrome -->
<meta name="viewport" content="width=device-width, initial-scale=1" />
<link rel="icon" href="${CDN.favicons.png32}" sizes="32x32" type="image/png" />
<link rel="icon" href="${CDN.favicons.png16}" sizes="16x16" type="image/png" />
<link rel="apple-touch-icon" href="${CDN.favicons.appleTouch}" />
<style id="guide-chrome">
  html { background: var(--bg, #0a0a0a); }
  body.uinaf {
    box-sizing: border-box;
    max-width: 48rem;
    margin-inline: auto;
    min-height: 100vh;
  }
  .guide-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 8px 16px;
    margin: 0 0 8px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--border, #222);
    font-size: 13px;
  }
  .guide-bar a {
    color: var(--fg-muted, #888);
    text-decoration: none;
  }
  .guide-bar a:hover { color: var(--accent, #b6ff3c); }
  .guide-bar .sep { color: var(--fg-faint, #555); }
  .guide-bar .title { color: var(--fg, #ddd); }
  .guide-bar .sub { color: var(--fg-subtle, #777); font-size: 11px; }
</style>
`;

const guideBar = (meta: CardMeta): string => {
  const sub = meta.subtitle ? `<span class="sub">${meta.subtitle}</span>` : "";

  return `<nav class="guide-bar" aria-label="guide">
  <a href="/">← design</a>
  <span class="sep">·</span>
  <span class="u-label">${meta.group}</span>
  <span class="sep">·</span>
  <span class="title">${meta.name}</span>
  ${sub}
</nav>
`;
};

const exportFit = (width: number): string => `<style id="export-fit">
  html { background: var(--bg); }
  body.uinaf { margin: 0; zoom: var(--export-fit, 1); }
</style>
<script>
  const fit = () =>
    document.documentElement.style.setProperty(
      "--export-fit",
      String(Math.min(1, window.innerWidth / ${width})),
    )
  fit()
  addEventListener("resize", fit)
</script>
`;

const previews: Array<PreviewEntry> = [];
const pages: Array<PageEntry> = [];
const templates: Array<PageEntry> = [];
const studioCss = fs.readFileSync(path.join(system, "templates/studio.css"), "utf8");

for (const dir of ["preview", "pages", "templates"]) {
  fs.mkdirSync(path.join(guide, dir));

  for (const file of fs.globSync("*.html", { cwd: path.join(system, dir) }).sort()) {
    const slug = path.basename(file, ".html");
    const source = path.join(system, dir, file);

    let html = fs
      .readFileSync(source, "utf8")
      .replace('<link rel="stylesheet" href="studio.css">', `<style>${studioCss}</style>`)
      .replaceAll(/href="[^"]*tokens\.css[^"]*"/g, 'href="/tokens.css"');

    if (dir === "preview") {
      const meta = parseCard(html, file);
      previews.push({ slug, ...meta });
      html = html
        .replace(/<\/head>/i, `${guideChrome}</head>`)
        .replace(/<body([^>]*)>/i, `<body$1>\n${guideBar(meta)}`);
    } else {
      const marker = dir === "pages" ? "@page" : "@template";

      const meta = /<!--\s*(@page|@template)\s+name="([^"]+)"\s+description="([^"]*)"\s*-->/.exec(
        html,
      );

      if (!meta || meta[1] !== marker) {
        throw new Error(`${source} needs a ${marker} name="…" description="…" marker`);
      }

      html = html.replace(/^\s*<!--\s*@(?:page|template)[\s\S]*?-->\s*$\n?/m, "");
      const entry: PageEntry = { slug, name: meta[2], description: meta[3] };

      if (dir === "templates" && slug.startsWith("export-")) {
        const size = /width:\s*(\d+)px;\s*height:\s*(\d+)px/.exec(html);

        if (!size) {
          throw new Error(`${source} needs an export width and height in pixels`);
        }

        entry.canvas = { width: Number(size[1]), height: Number(size[2]) };
        html = html.replace(/<\/head>/i, `${exportFit(entry.canvas.width)}</head>`);
      }

      const catalog = dir === "pages" ? pages : templates;
      catalog.push(entry);
    }

    fs.writeFileSync(path.join(guide, dir, file), html);
  }
}

for (const [name, entries] of Object.entries({ previews, pages, templates })) {
  fs.writeFileSync(path.join(guide, `${name}.json`), `${JSON.stringify(entries, null, 2)}\n`);
}

writeMachineLayer({ previews, pages, templates });

console.log(
  `guide synced (${previews.length} previews, ${pages.length} pages, ${templates.length} templates)`,
);
