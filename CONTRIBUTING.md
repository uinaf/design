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

Set `SMOKE_PORT` per worktree when smokes run in parallel; [`scripts/smoke.sh`](scripts/smoke.sh) owns the default.

The commit type decides the npm release ([`.releaserc.json`](.releaserc.json)).
