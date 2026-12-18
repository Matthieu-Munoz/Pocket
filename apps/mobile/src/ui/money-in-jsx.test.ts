// Every amount in JSX goes through MoneyText or MoneyInText (03-typography §
// Money, audit RC8): a `{formatMoney(…)}` or `{euros(…)}` set straight as a
// Text's child skips the widened thousands separator. Strict; the native
// host's render guard checks what component tests draw.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = decodeURIComponent(new URL("../", import.meta.url).pathname);

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx$/.test(entry) && !/\.test\.tsx$/.test(entry) ? [path] : [];
  });
}

/** A `{formatMoney(` or `{euros(` that is a JSX child, not a prop's value. */
const CHILD = /(?:^|>)\s*\{(?:formatMoney|euros)\(/gm;

export function bareMoney(source: string): number {
  return [...source.matchAll(CHILD)].length;
}

describe("amounts in JSX", () => {
  it("reads a child, not a prop", () => {
    expect(bareMoney("<Text>{formatMoney(1)}</Text>")).toBe(1);
    expect(bareMoney("<Text>\n  {euros(1)}\n</Text>")).toBe(1);
    expect(bareMoney("amount={formatMoney(1)}\nlabel={`${euros(2)}`}")).toBe(0);
    expect(bareMoney("<MoneyInText>{formatMoney(1)}</MoneyInText>")).toBe(1);
  });

  it("sets none outside MoneyInText", () => {
    const bad = sources(SRC)
      .filter((path) => !relative(SRC, path).startsWith("ui/pocket/"))
      .flatMap((path) => {
        const source = readFileSync(path, "utf8").replace(
          /<MoneyInText\b[^>]*>\s*\{(?:formatMoney|euros)\(/g,
          "",
        );
        return bareMoney(source) ? [relative(SRC, path)] : [];
      });
    expect(bad).toEqual([]);
  });
});
