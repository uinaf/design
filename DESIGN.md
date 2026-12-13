# uinaf design system

**uinaf**: independent studio. One typeface (Berkeley Mono via `cdn.uinaf.dev`), near-black surfaces, 1px hairlines, one phosphor-lime accent. Import `@uinaf/design/css`; never reimplement tokens or primitives.

## Scope

- For uinaf's own sites and internal tools: uinaf.dev, this guide, CI pages, consoles, and dashboards.
- External products own their visual design and do not import `@uinaf/design`.

## Voice and register

- Short, dry copy. No marketing tone, emoji, exclamation marks, or em dashes in prose.
- **Brand register: lowercase.** All uinaf UI, sites, OG cards, commits, PR titles, and CLI output stay lowercase. Abbreviations keep conventional caps (PR, AI, API, CLI, URL, OG, SHA, macOS); micro-labels stay uppercase.
- **Docs register: sentence case.** Repo docs (`README.md`, `CONTRIBUTING.md`, `docs/`) and release notes use conventional caps. Studio and product names stay lowercase everywhere (`uinaf`, `ffss`, `agent-plugin-stuff`).
- **Repository H1:** The first README heading is `# uinaf/<repo>` in lowercase; remaining headings and prose use the docs register.

## Surfaces, color, and type

- **Dark surface hierarchy:** Monochrome neutrals carry hierarchy via surface step (`--bg`, `--bg-raised`) and 1px hairlines (`--border`), never hue or shadows. Use `--fg` for primary text, `--fg-subtle` for labels and meta, and `--fg-faint` for hints. Square corners by default (2px on controls, 6px ceiling).
- **Tokens over raw values:** Use CSS variables and `.u-*` classes from `@uinaf/design/css`. Never hardcode raw hex values or ad-hoc inline layout/color styles; reserve inline `style=` for data-driven `.u-bars` heights, `.u-stack` widths, and token-based CSS custom properties (`design-check` lints inline declarations against the CSS rules).
- **Type and stat hierarchy:** Size and air carry hierarchy, never weight. Use `.u-label` (11px uppercase tracked) for kickers and table headers, and `.u-stat-value` (24px) for primary numerics inside `.u-stat`. Above a working list, keep supporting metrics in a compact `<dl class="u-summary">`. Align the page title, freshness and action on a baseline. Never exceed 40px.
- **Single live accent:** Phosphor lime is the sole UI accent (hover, caret, active markers, at most one accent button per screen). Place at most one `.u-dot--live` focal dot per viewport.

## Primitives and landmarks

- **Shared-hairline grids:** Use `.u-panel-grid.u-ticks` for static multi-card grids and stat strips so panels share single 1px hairlines with corner ticks. Reserve `.u-card` for interactive linked cards.
- **Semantic landmarks and tables:** Use `<header>`, `<nav>`, `<main>`, and `<footer>` inside the shell (`narrow` 40rem default, `base` 48rem data-dense). Render tables with `<table class="u-table">`, `<thead>` micro-labels, and `data-num` on numeric cells. On phones, group identity and time above aligned outcomes. Keep the column headers accessible.
- **Public surfaces:** Never name private, archived, or retired repos in public copy.

## Full inventory

- Tokens: [tokens.css](https://design.uinaf.dev/tokens.css)
- Primitives: [components.css](https://design.uinaf.dev/components.css) and [components.json](https://design.uinaf.dev/components.json)
- Previews: [design.uinaf.dev](https://design.uinaf.dev) (and `system/preview/` in the repo)
- Catalog: `https://design.uinaf.dev/llms.txt`
- Lint: `design-check`
