// No drawer cuts its text (owner round 3, item 2; system-components § Bottom
// sheets). Read from the source (`@/test/drawer-scan`): the rule (the title
// and the button in view, the content scrolling in what is left, above the
// navigation bar) lives in three containers and nowhere else, and nothing a
// sheet or a dialog draws is clamped to a number of lines, whatever file it
// is in: a screen's own sheet, a helper, a control it renders.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { scanDrawers } from "@/test/drawer-scan";

const SRC = fileURLToPath(new URL("..", import.meta.url));

/** InfoSheet for what isn't a form, FormSheet, and Add's pickers. */
const CONTAINERS = [
  "ui/add/sheets.tsx",
  "ui/system/FormSheet.tsx",
  "ui/system/InfoSheet.tsx",
];

const found = scanDrawers(
  readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx"))
    .map((f) => ({
      file: f.split(path.sep).join("/"),
      text: readFileSync(path.join(SRC, f), "utf8"),
    })),
);

describe("no drawer cuts its text", () => {
  it("opens a bottom sheet from its three containers only", () => {
    expect(found.sheets).toEqual(CONTAINERS);
  });

  it("reads the sheets and dialogs defined in a screen's file too", () => {
    expect(found.drawers.length).toBeGreaterThan(30);
    expect(found.drawers).toEqual(
      expect.arrayContaining([
        "notifications/RemindersSection.tsx WeeklySheet",
        "ui/activity/TransactionEditor.tsx Split",
        "ui/system/ConfirmDialog.tsx ConfirmDialog",
        "ui/setup/steps/AccountsStep.tsx NewAccountSheet",
        "ui/setup/steps/LinesStep.tsx QuickLineSheet",
        "ui/setup/steps/PotsStep.tsx NewPotSheet",
      ]),
    );
  });

  it("clamps no line in what a drawer draws", () => {
    expect(found.clamps).toEqual([]);
  });

  it("wraps every chip a drawer draws", () => {
    expect(found.chips).toEqual([]);
  });
});
