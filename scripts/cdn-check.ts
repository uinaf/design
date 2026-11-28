import { cdnUrls } from "../src/cdn.ts";

const targets = cdnUrls();

const results = await Promise.all(
  targets.map(async (url) => {
    try {
      const response = await fetch(url, { method: "HEAD" });

      return { url, status: String(response.status), ok: response.ok };
    } catch (error) {
      return { url, status: error instanceof Error ? error.message : "failed", ok: false };
    }
  }),
);

for (const { url, status, ok } of results) {
  console.log(`${ok ? "ok " : "MISS"} ${status.padEnd(4)} ${url}`);
}

const missing = results.filter((result) => !result.ok);

if (missing.length > 0) {
  console.error(`\n${missing.length} of ${results.length} CDN urls do not resolve`);
  process.exit(1);
}

console.log(`\ncdn ok — ${results.length} urls resolve`);
