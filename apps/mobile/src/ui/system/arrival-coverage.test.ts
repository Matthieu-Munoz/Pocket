// Every page arrives (06-motion § Screen arrival): the file that scrolls a
// page, or that opens Activité's rows, has the `Arrival` around them. And a
// message opens once: `FormError` has its own `Reveal`.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, it } from "vitest";

const SRC = join(import.meta.dirname, "../..");
const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".tsx") && !f.includes(".test."))
  .map((f) => join(SRC, f));
const matching = (is: (code: string) => boolean) =>
  files
    .filter((f) => is(readFileSync(f, "utf8")))
    .map((f) => relative(SRC, f))
    .sort();

/** No page of the app: the kit, the benches, the dev pages. */
const TOOLS = [
  "app/kit.tsx",
  "crypto/SelfTestScreen.tsx",
  "dev/ViewsBench.tsx",
  "ui/plan/DevSeed.tsx",
  "ui/sync/StoreBench.tsx",
];
/** Inside Activité's, the history's or the after-close page's own. */
const HOSTED = ["ui/activity/SearchView.tsx"];

it("every page has its arrival", () => {
  const without = matching(
    (code) =>
      /<(ScreenScrollView|SearchView|MonthView)\b/.test(code) &&
      !/<Arrival\b/.test(code),
  ).filter((f) => ![...TOOLS, ...HOSTED].includes(f));
  expect(without).toEqual([]);
});

it("a FormError stays mounted: it opens and leaves by its message", () => {
  expect(matching((code) => /(\?|&&)\s*\(?\s*<FormError\b/.test(code))).toEqual(
    [],
  );
});

it("no Reveal goes around a FormError", () => {
  expect(matching((code) => /<Reveal\b[^<]*<FormError\b/.test(code))).toEqual(
    [],
  );
});

it("_Plus d’options_ opens with Unfold, everywhere", () => {
  expect(matching((code) => /<Reveal open=\{more(Open)?\}/.test(code))).toEqual(
    [],
  );
  expect(
    matching((code) => /<Unfold\s+open=\{more(Open)?\}/.test(code)),
  ).toEqual([
    "ui/activity/TransactionEditor.tsx",
    "ui/plan/InstalmentScreen.tsx",
    "ui/plan/LineEditorScreen.tsx",
    "ui/plan/LineFields.tsx",
    "ui/plan/SetAsideScreen.tsx",
  ]);
});
