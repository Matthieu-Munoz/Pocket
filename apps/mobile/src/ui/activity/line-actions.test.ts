import type { Cents, Id, MonthKey } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { type LineSheet, lineActivityActions } from "./line-actions";

// The wiring of Activity filtered by a line (activity.md § Filtered by a
// line): what its overflow items, the override sheet's save and the move
// sheet's callbacks do. The screen renders `sheet` and passes these through.
const LINE = "l-courses" as Id;
const DEC = "2026-12" as MonthKey;

function setup(over: { online?: boolean } = {}) {
  let sheet: LineSheet | null = null;
  const deps = {
    lineId: LINE,
    online: over.online ?? true,
    moveAmount: 4250 as Cents,
    api: {
      lineOverridesPut: vi.fn().mockResolvedValue({}),
      linesPatch: vi.fn().mockResolvedValue({}),
    },
    refresh: vi.fn().mockResolvedValue(undefined),
    show: vi.fn(),
    edit: vi.fn(),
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

  it("saving puts an override for that month and never patches the line", async () => {
    const t = setup();
    await t.actions.saveOverride(DEC, 30000 as Cents);
    expect(t.deps.api.lineOverridesPut).toHaveBeenCalledWith({
      params: { id: LINE, month: DEC },
      body: { amount: 30000 },
    });
    expect(t.deps.api.linesPatch).not.toHaveBeenCalled();
    expect(t.deps.refresh).toHaveBeenCalledTimes(1);
  });

  it("a refused write throws, so the sheet keeps the form and says why", async () => {
    const t = setup();
    t.deps.api.lineOverridesPut.mockRejectedValueOnce(new Error("refused"));
    await expect(t.actions.saveOverride(DEC, 30000 as Cents)).rejects.toThrow(
      "refused",
    );
    expect(t.deps.refresh).not.toHaveBeenCalled();
  });

  it("a failed refresh after the write doesn't fail the save", async () => {
    const t = setup();
    t.deps.refresh.mockRejectedValueOnce(new Error("offline"));
    await expect(
      t.actions.saveOverride(DEC, 30000 as Cents),
    ).resolves.toBeUndefined();
  });
});

describe("offline", () => {
  it("this month only says Disponible en ligne and opens nothing", () => {
    const t = setup({ online: false });
    t.actions.onMenu({ kind: "overrideMonth", month: DEC });
    expect(t.sheet()).toBeNull();
    expect(t.deps.show).toHaveBeenCalledWith({
      message: "Disponible en ligne",
    });
  });

  it("Prendre sur une autre ligne says Disponible en ligne and opens nothing", () => {
    const t = setup({ online: false });
    t.actions.onMenu({ kind: "move" });
    expect(t.sheet()).toBeNull();
    expect(t.deps.show).toHaveBeenCalledWith({
      message: "Disponible en ligne",
    });
  });

  it("Modifier la ligne still opens the editor (read only offline)", () => {
    const t = setup({ online: false });
    t.actions.onMenu({ kind: "edit" });
    expect(t.deps.edit).toHaveBeenCalledTimes(1);
    expect(t.deps.show).not.toHaveBeenCalled();
  });
});

describe("moving money", () => {
  it("Prendre sur une autre ligne opens the move sheet for the line's overspend", () => {
    const t = setup();
    t.actions.onMenu({ kind: "move" });
    expect(t.sheet()).toEqual({ kind: "move", amount: 4250 });
  });

  it("not over plan: nothing to take, nothing opens", () => {
    const t = setup();
    const actions = lineActivityActions({ ...t.deps, moveAmount: null });
    actions.onMenu({ kind: "move" });
    expect(t.sheet()).toBeNull();
  });

  it("a move that may have landed closes the sheet, refreshes and says so", () => {
    const t = setup();
    t.actions.onMenu({ kind: "move" });
    // MoveSheet's contract: it hides itself (onClose once hidden), then onUncertain.
    t.actions.closeSheet();
    t.actions.onUncertain("Le serveur ne répond pas.");
    expect(t.sheet()).toBeNull();
    expect(t.deps.refresh).toHaveBeenCalledTimes(1);
    expect(t.deps.show).toHaveBeenCalledWith({
      message: "Le serveur ne répond pas.",
    });
  });

  it("a failed refresh after an uncertain move is swallowed", async () => {
    const t = setup();
    t.deps.refresh.mockRejectedValueOnce(new Error("offline"));
    t.actions.onUncertain("Le serveur ne répond pas.");
    await Promise.resolve();
    expect(t.deps.show).toHaveBeenCalledTimes(1);
  });
});
