# uinaf design system

**uinaf**: independent studio. GT America and Berkeley Mono, near-black surfaces, 1px hairlines, one phosphor-lime accent. Import `@uinaf/design/css`; never reimplement tokens or primitives.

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
- **[Studio website](https://design.uinaf.dev/templates/homepage.html):** Use GT America Standard Regular for prose, Medium for headings and project names, and Bold for the homepage headline (up to 62px). Keep navigation, buttons, metadata, commands and generated artwork in Berkeley Mono. Load licensed webfonts from `cdn.uinaf.dev` only. Keep font files out of packages.
- **[Site identity](https://design.uinaf.dev/preview/components-navigation.html):** Use `.u-topbar-mark` for the icon and site name. Keep the name in Berkeley Mono at navigation size. Center the icon on the first line of text.
- **[Tools and dashboards](https://design.uinaf.dev/preview/type-roles.html):** Use GT America Standard Medium for page and section titles and Regular for explanations. Keep navigation, controls, tables, metrics and identifiers in Berkeley Mono. Use `.u-label` for table headers and `.u-stat-value` for primary numerics. Above a working list, keep supporting metrics in a compact `<dl class="u-summary">`. Align titles with adjacent counts, legends and actions using `align-items: baseline`.
- **Single live accent:** Phosphor lime is the sole UI accent (hover, caret, active markers, at most one accent button per screen). Place at most one `.u-dot--live` focal dot per viewport.

## Composition

- **Studio pages:** Show a working example or a real output beside the claim it supports. Give visitors a direct path to the work.
- **Tools:** Open on the input and its result. Keep instructions beside the step that needs them.
- **Dashboards:** Lead with what needs attention. If the list opens on failures, show the active filter, the visible count and the total. Keep all runs one action away.
- **Documentation:** Give the shortest working example and its expected result first. Link the full reference from the example.
- **OG cards:** Make one point. Check the exported image at one-third size. If the reader needs to zoom, shorten the headline or crop to the relevant detail.

## Illustration

- **[Studio scenes](https://design.uinaf.dev/preview/brand-illustration.html):** Give the skeletons an ordinary job. Use heavy black ink, fine hatching and a splash of psychedelic color. Aim for the dry humor of a punk flyer or skate graphic. Keep type outside the drawing.
- **[Repository icons](https://design.uinaf.dev/preview/brand-repository-icons.html):** Draw one recognizable scene in white ink on black. Check the silhouette at 16px and the detail at 64px. Show the preview before publishing.
- **Objects and controls:** A surreal object can carry a product illustration. For a status indicator or action, reduce it to a monochrome glyph. Check each state at its actual size.

## Primitives and landmarks

- **Shared-hairline grids:** Use `.u-panel-grid.u-ticks` for static multi-card grids and stat strips so panels share single 1px hairlines with corner ticks. Reserve `.u-card` for interactive linked cards.
- **Semantic landmarks and tables:** Use `<header>`, `<nav>`, `<main>`, and `<footer>` inside the shell (`narrow` 40rem default, `base` 48rem data-dense). Render tables with `<table class="u-table">`, `<thead>` micro-labels, and `data-num` on numeric cells. On phones, group identity and time above aligned outcomes. Keep the column headers accessible.
- **Public surfaces:** Never name private, archived, or retired repos in public copy.
- **Studio pages:** Use the same faint divider under the header, above project rows and sections, and above the footer. Give snippets a raised background without an outline. Keep the footer at the viewport bottom on short pages and after the content on long pages.

## Full inventory

- Tokens: [tokens.css](https://design.uinaf.dev/tokens.css)
- Primitives: [components.css](https://design.uinaf.dev/components.css) and [components.json](https://design.uinaf.dev/components.json)
- Previews: [design.uinaf.dev](https://design.uinaf.dev) (and `system/preview/` in the repo)
- Catalog: `https://design.uinaf.dev/llms.txt`
- Lint: `design-check`
