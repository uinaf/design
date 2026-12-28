import assert from "node:assert/strict";

export default function testInstalled(_consumer, run) {
  assert.match(run("design-check", "--help"), /\bdesign-check\b/);
}
