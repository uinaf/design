# AGENTS.md

## Commands

- Follow [Contributing](CONTRIBUTING.md) for setup and parallel smoke tests.
- For `AGENTS.md` or `CONTRIBUTING.md` alone, run `pnpm exec vp fmt --check`.
- Otherwise run `pnpm run verify`. The guide serves `DESIGN.md` and `README.md`; `scripts/check.ts` validates `skills/uinaf-design/`.
- `pnpm run cdn:check` needs network access and sits outside `verify`.
- Use `vp` for lint, format, and test. Iterate on unit tests with `pnpm exec vp test run --since-last-run`, then finish with `pnpm run verify`. In a fresh checkout, run `pnpm run types:worker` before `vp check`.
- Preview with `pnpm run smoke` or `pnpm run dev`. `pnpm run deploy` publishes the working tree to production without `verify`.

## Invariants

- Build, packaging, and surface contracts live in [`scripts/check.ts`](scripts/check.ts) and [`scripts/build.ts`](scripts/build.ts).
- `cdn.uinaf.dev` URLs come from the `CDN` export (`src/cdn.ts`).
- Edit the guide in [`system/`](system/). `pnpm run guide:sync` generates `guide/`.
- Edit icons in [`system/assets/icons/`](system/assets/icons/). The package build copies them to `assets/icons/`.
- Pages carry their own topbar and no guide chrome.

## Deploy

- Renaming the Alchemy stack, the `Guide` id, or `name` orphans the live Worker ([`alchemy.run.ts`](alchemy.run.ts) adopts by tags).
- Never run `alchemy nuke`: it ignores `RemovalPolicy.retain` and empties the account.
- Change bindings, vars, and secrets only in `alchemy.run.ts`; a deploy overwrites dashboard and `wrangler secret put` changes.

## Paper

Use [Paper MCP](https://paper.design/docs/mcp) for design work. Discover the `uinaf design system` file in the `uinaf` folder. Keep workspace IDs and snapshots out of git.

- Put alternatives on `explorations`. Promote approved shared work to `foundations`, `patterns` or `screens`. Keep product screens in their own files.
- After changing tokens, compare each file that uses the shared theme. Save the JSON payload (`{ "tokens": [...] }`) from `get_tokens` outside the checkout. Run `pnpm run paper:tokens <snapshot.json>` per file. Omit the path to print the expected tokens.
- [Source CSS](src/tokens.css) owns shared values. Review differences before using `create_tokens` or `set_tokens`. Keep aliases and file-local tokens. Read back and compare again.
- After a pattern or screen ships, update its editable reference. Compare Paper screenshots with the rendered guide at matching widths.

## Docs

Visual and voice rules live in [`DESIGN.md`](DESIGN.md); the agent skill for building uinaf UI is [`skills/uinaf-design/`](skills/uinaf-design/SKILL.md).

Effect code (`alchemy.run.ts`): keep the pinned `effect` version, then read `node_modules/effect/AGENTS.md` completely before writing Effect code.
