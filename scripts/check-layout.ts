/// <reference lib="dom" />
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

export async function checkLayout(base: string): Promise<void> {
  const browser = await chromium.launch({ channel: "chrome" });

  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });

    await page.route("**/*", (route) =>
      route.request().url().startsWith(`${base}/`) ? route.continue() : route.abort(),
    );

    for (const path of [
      "/templates/homepage.html",
      "/templates/projects.html",
      "/pages/dashboard.html",
    ]) {
      await page.goto(base + path);
      await page.evaluate(async () => {
        await document.fonts.ready;
      });

      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 844 });

        const label = `${path} at ${width}px`;

        const layout = await page.evaluate(() => {
          const get = (selector: string) => {
            const node = document.querySelector(selector);

            if (!node) {
              throw new Error(`Missing ${selector}`);
            }

            return node;
          };

          const mark = get(".u-topbar-mark");
          const icon = mark.querySelector("img");

          if (!icon) {
            throw new Error("Missing site mark");
          }

          const name = getComputedStyle(mark);
          const headings = document.querySelectorAll(".selection header, .heading");

          const baselines = Array.from(headings, (heading) => {
            const positions = Array.from(heading.children, (child) => {
              const probe = document.createElement("baseline-marker");
              probe.style.display = "inline-block";
              const text = document.createElement("baseline-text");
              const original = Array.from(child.childNodes);
              text.replaceChildren(probe, ...original);
              child.replaceChildren(text);
              const baseline = probe.getBoundingClientRect().top;
              child.replaceChildren(...original);

              return baseline;
            });

            return Math.max(...positions) - Math.min(...positions);
          });

          const rows = Array.from(document.querySelectorAll(".project-row"), (row) => {
            const box = row.getBoundingClientRect();

            return { height: box.height, top: box.top };
          });

          const heading = document.querySelector(".selection h2") ?? get("main h1");

          return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            icon: [icon.offsetWidth, icon.offsetHeight],
            name: [name.fontSize, name.fontFamily.split(",")[0]],
            baselines,
            rows,
            headingBottom: heading.getBoundingClientRect().bottom,
          };
        });

        assert.equal(layout.overflow, 0, `${label}: horizontal overflow`);
        const frame = path.startsWith("/templates/") ? 26 : 24;

        assert.deepEqual(layout.icon, [frame, frame], `${label}: framed artwork size`);
        assert.deepEqual(layout.name, ["13px", '"Berkeley Mono"'], `${label}: site name`);

        if (!path.endsWith("/projects.html")) {
          assert.equal(layout.baselines.length, 1, `${label}: section heading`);
          assert.ok(layout.baselines[0] <= 1, `${label}: baseline drift ${layout.baselines[0]}px`);
        }

        if (width <= 390 && path.startsWith("/templates/")) {
          assert.equal(layout.rows.length, path.endsWith("/projects.html") ? 5 : 3, label);

          for (const row of layout.rows) {
            assert.ok(
              row.height >= 76 && row.height <= 100,
              `${label}: row height ${row.height}px`,
            );
          }

          const gap = layout.rows[0].top - layout.headingBottom;

          assert.ok(gap >= 12 && gap <= 24, `${label}: heading-to-list gap ${gap}px`);
        }

        console.log(`  ok   layout ${label}`);
      }
    }
  } finally {
    await browser.close();
  }
}
