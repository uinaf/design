import fs from "node:fs";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { errorMessage, isRecord } from "../src/lint/guards.ts";

export { errorMessage, isRecord };

export type Schema<T> = z.ZodType<T>;

const issues = (error: z.ZodError): string =>
  error.issues
    .map((issue) => `${issue.path.length > 0 ? `${issue.path.join(".")}: ` : ""}${issue.message}`)
    .join("; ");

const matches = <T>(schema: z.ZodType<T>, value: unknown): value is T =>
  schema.safeParse(value).success;

const decodeJson = <T>(value: unknown, schema: z.ZodType<T>, label: string): T => {
  if (matches(schema, value)) {
    return value;
  }

  const result = schema.safeParse(value);

  if (result.success) {
    throw new Error(`${label} is invalid`);
  }

  throw new Error(`${label}: ${issues(result.error)}`);
};

export const readJson = <T>(file: string, schema: z.ZodType<T>): T => {
  let source: string;

  try {
    source = fs.readFileSync(file, "utf8");
  } catch (error) {
    throw new Error(`could not read ${file}: ${errorMessage(error)}`, { cause: error });
  }

  let value: unknown;

  try {
    value = JSON.parse(source);
  } catch (error) {
    throw new Error(`${file} is not valid JSON: ${errorMessage(error)}`, { cause: error });
  }

  return decodeJson(value, schema, file);
};

export const readJsonResponse = async <T>(
  response: Response,
  schema: z.ZodType<T>,
  label: string,
): Promise<T> => {
  let value: unknown;

  try {
    value = await response.json();
  } catch (error) {
    throw new Error(`${label} is not valid JSON: ${errorMessage(error)}`, { cause: error });
  }

  return decodeJson(value, schema, label);
};

export const parseYamlDocument = <T>(source: string, schema: z.ZodType<T>, label: string): T => {
  let value: unknown;

  try {
    value = parseYaml(source) ?? {};
  } catch (error) {
    throw new Error(`${label} is not valid YAML: ${errorMessage(error)}`, { cause: error });
  }

  return decodeJson(value, schema, label);
};

const patternFields = {
  name: z.string(),
  classes: z.array(z.string()),
  use: z.string(),
  markup: z.string(),
  rules: z.array(z.string()).optional(),
  never: z.array(z.string()).optional(),
};

const patternSchema = z.object(patternFields);

const builtPatternSchema = patternSchema.extend({ slug: z.string() });

export const componentsSchema = z.object({ patterns: z.array(patternSchema) });

export const builtComponentsSchema = componentsSchema.extend({
  patterns: z.array(builtPatternSchema),
});

export type ComponentPattern = z.infer<typeof patternSchema>;

export type BuiltComponentPattern = z.infer<typeof builtPatternSchema>;

export const tokensSchema = z.object({
  groups: z.record(z.string(), z.record(z.string(), z.string())),
});

export const flatTokensSchema = z.record(z.string(), z.string());

export const packageJsonSchema = z.object({
  files: z.array(z.string()).optional(),
});

export const skillFrontmatterSchema = z.object({
  name: z.unknown().optional(),
  description: z.unknown().optional(),
  "disable-model-invocation": z.unknown().optional(),
});

export type SkillFrontmatter = z.infer<typeof skillFrontmatterSchema>;

export const openAiConfigSchema = z.object({
  interface: z
    .object({
      display_name: z.unknown().optional(),
      short_description: z.unknown().optional(),
      default_prompt: z.unknown().optional(),
    })
    .optional(),
  policy: z
    .object({
      allow_implicit_invocation: z.unknown().optional(),
    })
    .optional(),
});

export type OpenAiConfig = z.infer<typeof openAiConfigSchema>;

const sluggedSchema = z.object({ slug: z.string() });

export const sluggedListSchema = z.array(sluggedSchema);

export const smokeComponentsSchema = z.object({ patterns: z.array(sluggedSchema) });
