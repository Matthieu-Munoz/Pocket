import type { Id, Line } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { editorLine, lineEditorKey } from "./editor-line";

const loyer = {
  id: "l1" as Id,
  name: "Loyer",
  amount: 78000,
  updatedAt: "2026-12-01T00:00:00.000Z",
} as unknown as Line;
const other = { ...loyer, id: "l2" as Id, name: "Courses" } as Line;

describe("lineEditorKey (the editor stays mounted while it saves and leaves)", () => {
  it("a write to the row (new updatedAt) keeps the same key", () => {
    const saved = {
      ...loyer,
      amount: 80000,
      updatedAt: "2026-12-09T10:00:00.000Z",
    } as Line;
    expect(lineEditorKey(saved)).toBe(lineEditorKey(loyer));
  });

  it("a new line and another line have their own key", () => {
    expect(lineEditorKey(null)).toBe("new");
    expect(lineEditorKey(other)).not.toBe(lineEditorKey(loyer));
  });
});

describe("editorLine (which row the editor shows)", () => {
  it("the cached row, the newest one", () => {
    const saved = { ...loyer, amount: 80000 } as Line;
    expect(editorLine("l1", [other, saved], loyer)).toBe(saved);
  });

  it("gone from the cache after a delete: the last row seen, so the editor leaves instead of showing not found", () => {
    expect(editorLine("l1", [other], loyer)).toBe(loyer);
  });

  it("never seen: not found", () => {
    expect(editorLine("l1", [other], null)).toBeNull();
    expect(editorLine("l1", [other], other)).toBeNull();
  });
});

// Ledger Y11: a sync while the line editor is open keeps the editor and
// what is typed in it. The editor is keyed by the line's id, and its form
// is seeded once (`useState`), so a copy of the row changed on another
// device neither remounts it nor resets the fields.
describe("a sync under the open line editor (Y11)", () => {
  it("the row renamed and repriced elsewhere: same key, the newest row shown", () => {
    const elsewhere = {
      ...loyer,
      name: "Loyer Paris",
      amount: 82000,
      updatedAt: "2026-12-10T08:00:00.000Z",
    } as Line;
    expect(lineEditorKey(editorLine("l1", [elsewhere], loyer))).toBe(
      lineEditorKey(loyer),
    );
  });

  it("the row deleted elsewhere: the editor keeps the last row seen", () => {
    expect(editorLine("l1", [], loyer)).toBe(loyer);
  });
});
