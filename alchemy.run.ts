import { providers, Worker } from "@alchemy.run/cloudflare";
import { RemovalPolicy, Stack } from "alchemy";
import { inMemoryState } from "alchemy/State";
import { Effect } from "effect";

// SAFETY: `domain` stays unset; uinaf/infra binds design.uinaf.dev, and any value makes Alchemy reconcile it.
export default Stack(
  "uinaf-design",
  { providers: providers(), state: inMemoryState() },
  Effect.gen(function* () {
    const worker = yield* Worker("Guide", {
      name: "uinaf-design",
      main: "./src/worker.ts",
      compatibility: { date: "2025-08-01", flags: ["new_module_registry"] },
      workersDev: { enabled: true, previewsEnabled: false },
      assets: {
        directory: "./guide",
        htmlHandling: "none",
        notFoundHandling: "none",
        runWorkerFirst: ["/", "/*.html", "/patterns/*.html", "/preview/*.html"],
      },
      // SAFETY: strictPort: the smoke probes one port, so a silent fallback would test nothing.
      dev: { port: Number(process.env.DEV_PORT ?? 8787), strictPort: true },
    }).pipe(RemovalPolicy.retain());

    return { url: worker.url };
  }),
);
