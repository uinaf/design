import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { posix } from "node:path";

const archive = process.argv[2];

assert.ok(archive, "usage: node scripts/test-archive.mjs <tarball>");

const files = new Set(
  execFileSync("tar", ["-tzf", archive], { encoding: "utf8" })
    .trim()
    .split("\n")
    .map((entry) => entry.replace(/^package\//, "")),
);

const readme = execFileSync("tar", ["-xOzf", archive, "package/README.md"], {
  encoding: "utf8",
});

const images = [...readme.matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)].flatMap(
  ([, ref]) => {
    const target = ref.replace(/[?#].*$/, "");

    return /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("/") || target.startsWith("#")
      ? []
      : [target];
  },
);

assert.ok(images.length > 0, "README.md has no local images to check");

for (const image of images) {
  const target = posix.normalize(decodeURI(image));

  assert.ok(
    !target.startsWith("../") && files.has(target),
    `README.md image is missing from the archive: ${image}`,
  );
}

console.log(`archive ok (${images.join(", ")})`);
