const OPENING_TAG = /<[a-zA-Z][^"'>]*(?:(?:"[^"]*"|'[^']*')[^"'>]*)*>/g;

const escapeForRegExp = (source: string): string =>
  source.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

export const attributeValues = (markup: string, name: string): Array<string> => {
  const live = markup.replaceAll(/<!--[\s\S]*?(?:-->|$)/g, " ");

  const pattern = new RegExp(
    `(?<=\\s)${escapeForRegExp(name)}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'\`=<>]+))`,
    "gi",
  );

  return (live.match(OPENING_TAG) ?? []).flatMap((tag) =>
    [...tag.matchAll(pattern)].map((m) => m[1] ?? m[2] ?? m[3] ?? ""),
  );
};
