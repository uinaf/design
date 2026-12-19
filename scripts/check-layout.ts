/// <reference lib="dom" />
import assert from "node:assert/strict";
import { chromium, type Page } from "playwright-core";

const widths = [320, 390, 1280];

async function checkSite(page: Page, url: string, width: number) {
  const label = `${url} at ${width}px`;

  const result = await page.evaluate(async () => {
    await document.fonts.ready;
    const title = document.querySelector("h1");

    if (!title) {
      throw new Error("Missing h1");
    }

    const fonts = Array.from(document.fonts)
      .filter((face) => face.status === "loaded")
      .map((face) => face.family);

    const img = document.querySelector<HTMLImageElement>(
      ".brand img, .hero img, .u-topbar-mark img",
    );

    if (!img) {
      throw new Error("Missing artwork");
    }

    await img.decode();

    return {
      fonts,
      title: getComputedStyle(title).fontFamily.split(",")[0],
      overflow: document.documentElement.scrollWidth - innerWidth,
      artwork: [img.clientWidth, img.clientHeight],
      frame: img.closest(".motion-logo-frame")?.getBoundingClientRect().width,
    };
  });

  assert.equal(result.overflow, 0, `${label}: overflow`);
  assert.equal(result.title, '"GT America"', `${label}: title`);

  for (const family of ["GT America", "Berkeley Mono"]) {
    assert.ok(result.fonts.includes(family), `${label}: ${family} did not load`);
  }

  if (url === "https://slopwake.uinaf.dev/") {
    const [w, h] = result.artwork;
    assert.ok(w === h && w >= 150 && w <= width / 2, `${label}: Mac icon`);
    await page.locator(".download").waitFor();
  } else {
    assert.deepEqual(result.artwork, [24, 24], `${label}: mark`);

    const name = await page.locator(".brand, .u-topbar-mark").evaluate((el) => {
      const css = getComputedStyle(el);

      return [css.fontSize, css.fontFamily.split(",")[0]];
    });

    assert.deepEqual(name, ["13px", '"Berkeley Mono"'], `${label}: name`);

    if (url === "https://healthmule.uinaf.dev/") {
      const facts = await page
        .locator(".facts h2")
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().top));

      assert.equal(facts.length, 3, label);
      assert.equal(new Set(facts).size, width <= 800 ? 3 : 1, `${label}: privacy headings`);
      await page.locator(".screens figure:visible").evaluate(async (figure) => {
        const preview = figure.querySelector("img");

        if (!preview) {
          throw new Error("Missing phone preview");
        }

        await preview.decode();
      });
    } else {
      assert.equal(result.frame, 26, `${label}: frame`);
    }
  }
}

export async function checkLayout(base: string, live = false): Promise<void> {
  const browser = await chromium.launch({ channel: "chrome" });

  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });

    if (!live) {
      await page.route("**/*", (route) =>
        route.request().url().startsWith(`${base}/`) ? route.continue() : route.abort(),
      );
    }

    for (const path of [
      "/templates/homepage.html",
      "/templates/projects.html",
      "/pages/dashboard.html",
      ...(live
        ? [
            "https://uinaf.dev/",
            "https://uinaf.dev/projects",
            "https://uinaf.dev/projects/slopwake",
            "https://slopwake.uinaf.dev/",
            "https://healthmule.uinaf.dev/",
          ]
        : []),
    ]) {
      const external = path.startsWith("https://");
      const studioList = path === "https://uinaf.dev/" || path === "https://uinaf.dev/projects";
      const projects = path.endsWith("/projects.html") || path.endsWith("/projects");
      const url = new URL(path, base);
      const response = await page.goto(url.href);
      assert.ok(response?.ok(), `${url}: HTTP ${response?.status()}`);
      assert.equal(new URL(page.url()).origin, url.origin);

      await page.evaluate(async () => {
        await document.fonts.ready;
      });

      for (const width of widths) {
        await page.setViewportSize({ width, height: 844 });

        const label = `${path} at ${width}px`;

        if (external) {
          await checkSite(page, path, width);

          if (!studioList) {
            console.log(`  ok   layout ${label}`);
            continue;
          }
        }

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

        if (!projects) {
          assert.equal(layout.baselines.length, 1, `${label}: section heading`);
          assert.ok(layout.baselines[0] <= 1, `${label}: baseline drift ${layout.baselines[0]}px`);
        }

        if (width <= 390 && !path.startsWith("/pages/")) {
          if (studioList && projects) {
            assert.ok(layout.rows.length > 0, label);
          } else {
            assert.equal(layout.rows.length, projects ? 5 : 3, label);
          }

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
