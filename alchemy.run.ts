import * as Alchemy from "alchemy";
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as RemovalPolicy from "alchemy/RemovalPolicy";
import { inMemoryState } from "alchemy/State";
import * as Effect from "effect/Effect";

export default Alchemy.Stack(
  "uinaf-design",
  { providers: Cloudflare.providers(), state: inMemoryState() },
  Effect.gen(function* () {
    const worker = yield* Cloudflare.Worker("Guide", {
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
      dev: { port: Number(process.env.DEV_PORT ?? 8787), strictPort: true },
    }).pipe(RemovalPolicy.retain());

    return { url: worker.url };
  }),
);
