import type { Cents, Id, IsoDate, MonthKey } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { type LineSheet, lineActivityActions } from "./line-actions";

// The wiring of Activity filtered by a line (activity.md § Filtered by a
// line): what its overflow items, the override sheet's save and the move
// sheet's callbacks do. The screen renders `sheet` and passes these through.
const LINE = "l-courses" as Id;
const DEC = "2026-12" as MonthKey;

function setup() {
  let sheet: LineSheet | null = null;
  const deps = {
    lineId: LINE,
    putOverride: vi.fn().mockResolvedValue(undefined),
    refresh: vi.fn().mockResolvedValue(undefined),
    show: vi.fn(),
    edit: vi.fn(),
    add: vi.fn(),
    setSheet: (next: LineSheet | null) => {
      sheet = next;
    },
  };
  return { deps, actions: lineActivityActions(deps), sheet: () => sheet };
}

describe("Changer pour ce mois seulement", () => {
  it("opens the override sheet with the month shown, fixed", () => {
    const t = setup();
    t.actions.onMenu({ kind: "overrideMonth", month: DEC });
    expect(t.sheet()).toEqual({ kind: "override", month: DEC, fixed: true });
  });

  it("saving puts an override for that month (a command on the phone, offline too), never the line", async () => {
    const t = setup();
    await t.actions.saveOverride(DEC, 30000 as Cents);
    expect(t.deps.putOverride).toHaveBeenCalledWith(LINE, DEC, 30000);
    expect(t.deps.show).not.toHaveBeenCalled();
  });

  it("a refused write throws, so the sheet keeps the form and says why", async () => {
    const t = setup();
    t.deps.putOverride.mockRejectedValueOnce(new Error("refused"));
    await expect(t.actions.saveOverride(DEC, 30000 as Cents)).rejects.toThrow(
      "refused",
    );
  });
});

describe("offline (local-first: every write is on the phone)", () => {
  it("this month only and Prendre sur une autre ligne open as online, no _Disponible en ligne_", () => {
    const t = setup();
    t.actions.onMenu({ kind: "overrideMonth", month: DEC });
    expect(t.sheet()).toEqual({ kind: "override", month: DEC, fixed: true });
    t.actions.onMenu({ kind: "move", amount: 4250 as Cents });
    expect(t.sheet()).toEqual({ kind: "move", amount: 4250 });
    expect(t.deps.show).not.toHaveBeenCalled();
  });

  it("Modifier la ligne opens the editor", () => {
    const t = setup();
    t.actions.onMenu({ kind: "edit" });
    expect(t.deps.edit).toHaveBeenCalledTimes(1);
  });
});

describe("Ajouter une dépense", () => {
  it("opens Add with the line's type and the month's day", () => {
    const t = setup();
    const add = {
      kind: "add",
      type: "expense",
      date: "2026-11-30" as IsoDate,
    } as const;
    t.actions.onMenu(add);
    expect(t.deps.add).toHaveBeenCalledWith(add);
    expect(t.sheet()).toBeNull();
  });
});

describe("moving money", () => {
  it("Prendre sur une autre ligne opens the move sheet for the line's overspend", () => {
    const t = setup();
    t.actions.onMenu({ kind: "move", amount: 4250 as Cents });
    expect(t.sheet()).toEqual({ kind: "move", amount: 4250 });
  });

  it("a move that may have landed closes the sheet, refreshes and says so", () => {
    const t = setup();
    t.actions.onMenu({ kind: "move", amount: 4250 as Cents });
    // MoveSheet's contract: it hides itself (onClose once hidden), then onUncertain.
    t.actions.closeSheet();
    t.actions.onUncertain("Pocket ne répond pas.");
    expect(t.sheet()).toBeNull();
    expect(t.deps.refresh).toHaveBeenCalledTimes(1);
    expect(t.deps.show).toHaveBeenCalledWith({
      message: "Pocket ne répond pas.",
    });
  });

  it("a failed refresh after an uncertain move is swallowed", async () => {
    const t = setup();
    t.deps.refresh.mockRejectedValueOnce(new Error("offline"));
    t.actions.onUncertain("Pocket ne répond pas.");
    await Promise.resolve();
    expect(t.deps.show).toHaveBeenCalledTimes(1);
  });
});
