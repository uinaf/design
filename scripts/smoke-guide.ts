import { checkLayout } from "./check-layout.ts";
import { readJsonResponse, sluggedListSchema, smokeComponentsSchema, type Schema } from "./read.ts";

const base = (process.argv[2] ?? "http://localhost:8788").replace(/\/$/, "");

let failures = 0;

const REQUEST_TIMEOUT_MS = Number(process.env.SMOKE_REQUEST_TIMEOUT_MS ?? 15_000);

const check = (label: string, condition: boolean, detail = ""): void => {
  if (condition) {
    console.log(`  ok   ${label}`);

    return;
  }

  failures += 1;
  console.error(`  FAIL ${label}${detail ? `\n       ${detail}` : ""}`);
};

const get = (path: string, accept?: string): Promise<Response> =>
  fetch(`${base}${path}`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: accept ? { accept } : {},
    redirect: "manual",
  });

const json = async <T>(path: string, schema: Schema<T>): Promise<T> => {
  const response = await get(path);

  if (!response.ok) {
    throw new Error(`${path}: HTTP ${response.status}`);
  }

  return readJsonResponse(response, schema, path);
};

const pages = await json("/pages.json", sluggedListSchema);
const templates = await json("/templates.json", sluggedListSchema);

check("pages.json lists the six reference screens", pages.length === 6, `${pages.length} page(s)`);

check("templates.json lists templates", templates.length > 0, `${templates.length} template(s)`);

console.log(`guide smoke → ${base}`);

const served = async (path: string, type: string, accept?: string): Promise<void> => {
  const response = await get(path, accept);
  const got = response.headers.get("content-type") ?? "";
  check(
    `GET ${path}${accept ? ` as ${accept}` : ""} → ${type}`,
    response.ok && got.includes(type),
    `HTTP ${response.status}, content-type ${got || "none"}`,
  );
};

for (const [path, type] of [
  ["/components.json", "application/json"],
  ["/tokens.json", "application/json"],
  ["/pages.json", "application/json"],
  ["/templates.json", "application/json"],
  ["/llms.txt", "text/plain"],
  ["/assets/banner.webp", "image/webp"],
] as const) {
  await served(path, type);
}

for (const { slug } of pages) {
  await served(`/pages/${slug}.html`, "text/html");
  await served(`/pages/${slug}.md`, "text/markdown");
  await served(`/pages/${slug}.html`, "text/markdown", "text/markdown");
}

for (const { slug } of templates) {
  await served(`/templates/${slug}.html`, "text/html");
  await served(`/templates/${slug}.md`, "text/markdown");
}

const { patterns } = await json("/components.json", smokeComponentsSchema);

check("components.json lists patterns", patterns.length > 0, `${patterns.length} pattern(s)`);

for (const { slug } of patterns) {
  await served(`/patterns/${slug}.html`, "text/html");
  await served(`/patterns/${slug}.md`, "text/markdown");
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}

await checkLayout(base);

console.log("\nguide smoke ok");
