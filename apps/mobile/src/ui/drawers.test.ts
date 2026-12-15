// No drawer cuts its text (owner round 3, item 2; system-components § Bottom
// sheets). Read from the source: the rule (the title and the button in view,
// the content scrolling in what is left, above the navigation bar) lives in
// three containers and nowhere else, and nothing in a drawer is clamped to a
// number of lines, in its own file or in a control it renders.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("..", import.meta.url));

/** InfoSheet for what isn't a form, FormSheet, and Add's pickers. */
const CONTAINERS = [
  "ui/add/sheets.tsx",
  "ui/plan/FormSheet.tsx",
  "ui/system/InfoSheet.tsx",
];

const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx"))
  .map((f) => ({
    file: f.split(path.sep).join("/"),
    text: readFileSync(path.join(SRC, f), "utf8"),
  }));

const drawers = files.filter(
  (f) =>
    /(Sheets?|Dialogs?|dialogs|sheets|FilterChips|IconGrid)\.tsx$/.test(
      f.file,
    ) || CONTAINERS.includes(f.file),
);

const clamps = (text: string) =>
  /numberOfLines|maxLines|ellipsizeMode/.test(text);

/** The components a file imports, as paths in `src`. */
function imported(file: string, text: string): string[] {
  return [...text.matchAll(/from "([^"]+)"/g)].flatMap(([, from = ""]) => {
    const at = from.startsWith("@/")
      ? from.slice(2)
      : from.startsWith(".")
        ? path.posix.join(path.posix.dirname(file), from)
        : null;
    return files
      .filter((f) => f.file === `${at}.tsx` || f.file === `${at}/index.tsx`)
      .map((f) => f.file);
  });
}

describe("no drawer cuts its text", () => {
  it("opens a bottom sheet from its three containers only", () => {
    const opening = files
      .filter((f) => f.text.includes("<ModalBottomSheet"))
      .map((f) => f.file)
      .sort();
    expect(opening).toEqual(CONTAINERS);
  });

  it("clamps no line in a file that is a drawer", () => {
    expect(drawers.length).toBeGreaterThan(15);
    const clamped = drawers.filter((f) => clamps(f.text)).map((f) => f.file);
    expect(clamped).toEqual([]);
  });

  it("renders no shared control that clamps, but the two checked here", () => {
    const reached = new Set(drawers.map((f) => f.file));
    for (const file of reached) {
      const text = files.find((f) => f.file === file)?.text ?? "";
      for (const next of imported(file, text)) reached.add(next);
    }
    const clamping = files
      .filter((f) => reached.has(f.file) && clamps(f.text))
      .map((f) => f.file)
      .sort();
    expect(clamping).toEqual([
      // One line unless `wrap`, which the next test asks of every drawer.
      "ui/system/Chip.tsx",
      // A screen's title; a drawer takes only `useSheetKeyboard` from it.
      "ui/system/Screen.tsx",
    ]);
  });

  it("wraps every chip in a drawer", () => {
    const chips = drawers
      // Its chips are Activity's row, on the screen: only their pickers are
      // drawers.
      .filter((f) => f.file !== "ui/activity/FilterChips.tsx")
      .flatMap((f) => f.text.match(/<Chip\s[\s\S]*?\n\s*\/>/g) ?? []);
    expect(chips.length).toBeGreaterThan(0);
    for (const chip of chips) expect(chip).toMatch(/^\s*wrap$/m);
  });
});
