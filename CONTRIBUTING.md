# Contributing

Use Node from `.node-version` and [pnpm](https://pnpm.io/installation).
Install Google Chrome for the [rendered layout checks](scripts/check-layout.ts).

```sh
pnpm install --frozen-lockfile
pnpm run verify
pnpm run verify:full   # uncached
pnpm run dev           # local guide
pnpm run check:production  # live guide, studio, slopwake and HealthMule
```

Parallel smoke tests need separate worktrees because they share `guide/` in one checkout.
Set a different `SMOKE_PORT` in each; [`scripts/smoke.sh`](scripts/smoke.sh) sets the default.

Use [Conventional Commits](https://www.conventionalcommits.org).
