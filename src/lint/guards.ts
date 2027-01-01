export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const errorStderr = (error: unknown): string => {
  if (!isRecord(error)) {
    return "";
  }

  const stderr = error.stderr;

  if (typeof stderr === "string") {
    return stderr.trim();
  }

  if (Buffer.isBuffer(stderr)) {
    return stderr.toString("utf8").trim();
  }

  return "";
};

export const parseCounts = (source: string, label: string): Record<string, number> => {
  let value: unknown;

  try {
    value = JSON.parse(source);
  } catch (error) {
    throw new Error(`${label} is not valid JSON: ${errorMessage(error)}`, { cause: error });
  }

  if (!isRecord(value)) {
    throw new Error(`${label} must map rule names to numbers`);
  }

  const counts: Record<string, number> = {};

  for (const [rule, count] of Object.entries(value)) {
    if (typeof count !== "number" || !Number.isFinite(count)) {
      throw new Error(`${label} count for ${rule} must be a finite number`);
    }

    counts[rule] = count;
  }

  return counts;
};
