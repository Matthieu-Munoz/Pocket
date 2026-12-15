// No drawer cuts its text (owner round 3, item 2; system-components § Bottom
// sheets). Read from the source: the rule (the title and the button in view,
// the content scrolling in what is left, above the navigation bar) lives in
// three containers and nowhere else, and nothing in a drawer is clamped to a
// number of lines.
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

describe("no drawer cuts its text", () => {
  it("opens a bottom sheet from its three containers only", () => {
    const opening = files
      .filter((f) => f.text.includes("<ModalBottomSheet"))
      .map((f) => f.file)
      .sort();
    expect(opening).toEqual(CONTAINERS);
  });

  it("clamps no line in a file that is a drawer", () => {
    const drawers = files.filter(
      (f) =>
        /(Sheets?|Dialogs?|dialogs|sheets|FilterChips|IconGrid)\.tsx$/.test(
          f.file,
        ) || CONTAINERS.includes(f.file),
    );
    expect(drawers.length).toBeGreaterThan(15);
    const clamped = drawers
      .filter((f) => /numberOfLines|maxLines|ellipsizeMode/.test(f.text))
      .map((f) => f.file);
    expect(clamped).toEqual([]);
  });
});
