![design — uinaf design tokens, CSS primitives, and guide.](https://uinaf.dev/og/banner/design.png)

# uinaf/design

Design tokens, CSS primitives and a linter for [uinaf](https://uinaf.dev)'s sites and internal tools. Products built for people outside uinaf own their design; see [Scope](https://github.com/uinaf/design/blob/main/DESIGN.md#scope).

Guide: [design.uinaf.dev](https://design.uinaf.dev). Agents start from [the agent guide](https://design.uinaf.dev/llms.txt).

## Install

```sh
pnpm add @uinaf/design
```

```css
@import "@uinaf/design/css";
```

Browsers can't resolve bare specifiers. Without a bundler, link the file directly:

```html
<link rel="stylesheet" href="node_modules/@uinaf/design/dist/css/tokens.css" />
```

The stylesheet imports both families from `cdn.uinaf.dev`. Use `var(--font-sans)` for GT America Standard headings and prose, and `var(--font-mono)` for Berkeley Mono controls and data. See [type roles](https://design.uinaf.dev/preview/type-roles.html).

```ts
import { tokens } from "@uinaf/design";
import { CDN } from "@uinaf/design/cdn";
```

See [package exports](https://github.com/uinaf/design/blob/main/package.json), reference screens at `design.uinaf.dev/pages/<name>.md` and uinaf.dev templates at `design.uinaf.dev/templates/<name>.md`.

## Adherence lint

Use a package script in CI to resolve `design-check` from `node_modules/.bin`:

```json
{ "scripts": { "design:check": "design-check src" } }
```

Pass every UI path (`design-check src app`). By default, errors exit 1 and warnings alone exit 0. Run `design-check --help` for flags.

### Existing violations

Record a baseline on a clean tree before editing. A later baseline can hide new violations:

```sh
npm run design:check -- --update-ratchet
git add .design-ratchet.json
```

Run both scripts in CI:

```json
{
  "scripts": {
    "design:check": "design-check src --ratchet",
    "design:check:changed": "design-check --changed"
  }
}
```

- `--ratchet` fails on any error, even one in the baseline, and when a rule's count rises, warnings included. It misses one warning replacing another under the same rule; `--changed` lists it but still exits 0.
- `--changed` checks files touched since branching from `origin/main`, including local edits and untracked files.
- A new release can add a rule. Its baseline count is zero, so any violation fails `--ratchet`. Fix errors. For warnings, read the rule, then re-record on a clean tree. When a count falls, re-record on a clean tree to lock it in.

To prove the wiring, add `<div style="border-radius: 20px">` to a page: the check names the file, line, and fix.

## Docs

- [Design spec](https://github.com/uinaf/design/blob/main/DESIGN.md)
- [Contributing](https://github.com/uinaf/design/blob/main/CONTRIBUTING.md)
- [Security](https://github.com/uinaf/design/security/policy)

## License

MIT for the tokens and docs in this repository. Berkeley Mono and GT America remain proprietary; do not redistribute font binaries.
