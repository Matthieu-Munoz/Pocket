// Every emoji of the set has its Fluent image on the phone: a key in the
// generated `fluent.ts` and its file under assets/emoji (the web's twin:
// apps/web/src/ui/emoji/emoji.test.tsx). Read as text, so no image loads.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { EXPENSE_EMOJIS, emojiFile } from "@pocket/shared";
import { describe, expect, it } from "vitest";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

describe("fluent.ts", () => {
  const source = readFileSync(here("./fluent.ts"), "utf8");
  const keys = new Set(
    [...source.matchAll(/^\s*"([0-9a-f-]+)": require\("([^"]+)"\)/gm)].map(
      (m) => m[1],
    ),
  );

  it("has a key for every emoji of the set", () => {
    const missing = EXPENSE_EMOJIS.filter((e) => !keys.has(emojiFile(e)));
    expect(missing).toEqual([]);
  });

  it("every key's image is under assets/emoji", () => {
    const files = new Set(readdirSync(here("../../../assets/emoji/")));
    const missing = [...keys].filter((k) => !files.has(`${k}.webp`));
    expect(keys.size).toBe(EXPENSE_EMOJIS.length);
    expect(missing).toEqual([]);
  });
});
