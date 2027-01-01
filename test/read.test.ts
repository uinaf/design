import { describe, expect, it } from "vite-plus/test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ZodType } from "zod";
import {
  builtComponentsSchema,
  componentsSchema,
  flatTokensSchema,
  openAiConfigSchema,
  packageJsonSchema,
  parseYamlDocument,
  readJson,
  readJsonResponse,
  skillFrontmatterSchema,
  sluggedListSchema,
  smokeComponentsSchema,
  tokensSchema,
} from "../scripts/read.ts";
import { errorMessage, errorStderr, isRecord, parseCounts } from "../src/lint/guards.ts";

const readJsonSource = <T>(source: string, schema: ZodType<T>): T => {
  const dir = mkdtempSync(join(tmpdir(), "design-read-"));

  try {
    const file = join(dir, "input.json");
    writeFileSync(file, source);

    return readJson(file, schema);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe("component input", () => {
  it("accepts patterns and preserves their key order for the build output", () => {
    const source = JSON.stringify({
      $schema: "uinaf component contract v1",
      $css: "tokens.css",
      patterns: [
        {
          name: "card",
          classes: [".u-card"],
          use: "a link",
          rules: ["one"],
          never: ["two"],
          markup: '<a class="u-card"></a>',
        },
      ],
      $markupCoverage: "all",
    });

    const parsed = readJsonSource(source, componentsSchema);

    expect(JSON.stringify(parsed)).toBe(source);
  });

  it("rejects a pattern with the wrong markup type", () => {
    expect(() =>
      readJsonSource(
        JSON.stringify({ patterns: [{ name: "card", classes: [], use: "u", markup: 1 }] }),
        componentsSchema,
      ),
    ).toThrow(/patterns\.0\.markup/);
  });

  it("rejects built components without a slug", () => {
    expect(() =>
      readJsonSource(
        JSON.stringify({
          patterns: [
            {
              name: "card",
              classes: [".u-card"],
              use: "a link",
              markup: '<a class="u-card"></a>',
            },
          ],
        }),
        builtComponentsSchema,
      ),
    ).toThrow(/patterns\.0\.slug/);
  });
});

describe("token and package inputs", () => {
  it("rejects non-string token values", () => {
    expect(() =>
      readJsonSource(JSON.stringify({ groups: { color: { "--fg": 1 } } }), tokensSchema),
    ).toThrow(/groups\.color\.--fg/);
    expect(() => readJsonSource(JSON.stringify({ "--fg": 1 }), flatTokensSchema)).toThrow(/--fg/);
  });

  it("rejects non-string package files", () => {
    expect(() => readJsonSource(JSON.stringify({ files: ["dist", 1] }), packageJsonSchema)).toThrow(
      /files\.1/,
    );
  });
});

describe("YAML inputs", () => {
  it("rejects malformed YAML and non-object frontmatter", () => {
    expect(() =>
      parseYamlDocument("name: [unterminated", skillFrontmatterSchema, "SKILL.md frontmatter"),
    ).toThrow(/SKILL\.md frontmatter is not valid YAML/);
    expect(() =>
      parseYamlDocument("- not an object", skillFrontmatterSchema, "SKILL.md frontmatter"),
    ).toThrow(/SKILL\.md frontmatter/);
  });

  it("rejects an openai config with a non-object interface", () => {
    expect(() =>
      parseYamlDocument("interface: not-an-object", openAiConfigSchema, "agents/openai.yaml"),
    ).toThrow(/agents\/openai\.yaml/);
  });

  it("accepts valid front matter and openai config", () => {
    expect(
      parseYamlDocument(
        "name: uinaf-design\ndescription: long enough\ndisable-model-invocation: true\n",
        skillFrontmatterSchema,
        "SKILL.md frontmatter",
      ),
    ).toMatchObject({ name: "uinaf-design", "disable-model-invocation": true });

    expect(
      parseYamlDocument(
        "interface:\n  display_name: uinaf design\npolicy:\n  allow_implicit_invocation: false\n",
        openAiConfigSchema,
        "agents/openai.yaml",
      ),
    ).toMatchObject({ policy: { allow_implicit_invocation: false } });
  });
});

describe("guide JSON responses", () => {
  it("accepts slugged entries and rejects malformed ones", async () => {
    const response = new Response(JSON.stringify([{ slug: "home", extra: true }]));

    await expect(readJsonResponse(response, sluggedListSchema, "/pages.json")).resolves.toEqual([
      { slug: "home", extra: true },
    ]);

    await expect(
      readJsonResponse(
        new Response(JSON.stringify([{ slug: 1 }])),
        sluggedListSchema,
        "/pages.json",
      ),
    ).rejects.toThrow(/\/pages\.json: 0\.slug/);
  });

  it("rejects malformed components JSON and invalid response bodies", async () => {
    await expect(
      readJsonResponse(
        new Response(JSON.stringify({ patterns: [{}] })),
        smokeComponentsSchema,
        "/components.json",
      ),
    ).rejects.toThrow(/\/components\.json: patterns\.0\.slug/);

    await expect(
      readJsonResponse(new Response("not json"), smokeComponentsSchema, "/components.json"),
    ).rejects.toThrow(/\/components\.json is not valid JSON/);
  });
});

describe("JSON files", () => {
  it("reports unreadable, malformed and invalid files", () => {
    const dir = mkdtempSync(join(tmpdir(), "design-read-"));

    try {
      const file = join(dir, "input.json");
      writeFileSync(file, '{"files":["dist"]}');
      expect(readJson(file, packageJsonSchema)).toEqual({ files: ["dist"] });

      writeFileSync(file, "{");
      expect(() => readJson(file, packageJsonSchema)).toThrow(/is not valid JSON/);

      writeFileSync(file, '{"files":[1]}');
      expect(() => readJson(file, packageJsonSchema)).toThrow(/files\.0/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("ratchet baseline", () => {
  it("accepts rule counts and rejects malformed baselines", () => {
    expect(parseCounts('{"no-raw-color":2}', ".design-ratchet.json")).toEqual({
      "no-raw-color": 2,
    });
    expect(() => parseCounts("{", ".design-ratchet.json")).toThrow(/is not valid JSON/);
    expect(() => parseCounts("[]", ".design-ratchet.json")).toThrow(/must map rule names/);
    expect(() => parseCounts('{"no-raw-color":"2"}', ".design-ratchet.json")).toThrow(
      /count for no-raw-color must be a finite number/,
    );
  });
});

describe("caught errors", () => {
  it("reads messages and stderr from errors and unknown values", () => {
    expect(errorMessage(new Error("boom"))).toBe("boom");
    expect(errorMessage("boom")).toBe("boom");
    expect(errorMessage({})).toBe("[object Object]");

    expect(errorStderr(new Error("boom"))).toBe("");
    expect(
      errorStderr(Object.assign(new Error("boom"), { stderr: Buffer.from(" fatal \n") })),
    ).toBe("fatal");
    expect(errorStderr(Object.assign(new Error("boom"), { stderr: " fatal \n" }))).toBe("fatal");
    expect(errorStderr("not an error")).toBe("");
  });

  it("recognises plain records", () => {
    expect(isRecord({})).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(isRecord("text")).toBe(false);
  });
});
