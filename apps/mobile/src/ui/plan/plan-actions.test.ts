import type { Group, Id, Line, Transaction } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import {
  countLineOperations,
  groupArchiveAsk,
  groupDeletable,
  groupLookChanged,
  groupNameError,
  groupSheetStart,
  groupWriteBody,
  lineMenu,
  newGroupLook,
  recreateLineBody,
} from "./plan-actions";

const group = (id: string, color: Group["color"], archived = false): Group =>
  ({
    id: id as Id,
    name: id,
    icon: "cottage",
    color,
    sortOrder: 0,
    archivedAt: archived ? "2026-12-01T00:00:00.000Z" : null,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  }) as Group;

describe("countLineOperations (the delete dialog's count)", () => {
  const tx = (id: string, lineId: string | null, deleted = false) =>
    ({
      id,
      lineId,
      deletedAt: deleted ? "2026-12-01T00:00:00.000Z" : null,
    }) as Transaction;

  it("counts the line's live transactions, every month (the whole store)", () => {
    const rows = [
      tx("t1", "l1"),
      tx("t2", "l1"),
      tx("t3", "l2"),
      tx("t4", "l1", true),
      tx("t5", null),
    ];
    expect(countLineOperations(rows, "l1" as Id)).toBe(2);
  });

  it("no operation: 0", () => {
    expect(countLineOperations([], "l1" as Id)).toBe(0);
  });
});

describe("recreateLineBody (undo of a delete)", () => {
  it("keeps the id and the fields, not the timestamps", () => {
    const line = {
      id: "l1",
      name: "Loyer",
      amount: 78000,
      createdAt: "x",
      updatedAt: "y",
      archivedAt: null,
    } as unknown as Line;
    expect(recreateLineBody(line)).toEqual({
      id: "l1",
      name: "Loyer",
      amount: 78000,
    });
  });
});

describe("group editor drafts (plan.md § Group editor)", () => {
  it("a new group takes the next unused color", () => {
    expect(newGroupLook([group("a", "ardoise"), group("b", "bleuet")])).toEqual(
      { name: "", icon: "cottage", color: "ciel" },
    );
  });

  it("archived groups don't hold a color", () => {
    expect(
      newGroupLook([group("a", "ardoise"), group("b", "bleuet", true)]).color,
    ).toBe("bleuet");
  });

  // Ledger Y11: a sync while the sheet is open keeps it as it was. The
  // look it compares with is the one it opened on: a group another device
  // added (taking the next color) doesn't make an untouched sheet ask
  // _Abandonner les modifications ?_, nor a rename elsewhere.
  it("a sync keeps the look the sheet opened on (Y11)", () => {
    const groups = [group("a", "ardoise"), group("b", "bleuet")];
    const opened = groupSheetStart(null, null, groups);
    expect(opened.color).toBe("ciel");
    const synced = [...groups, group("c", "ciel")];
    expect(groupSheetStart(opened, null, synced)).toBe(opened);
    const logement = { ...group("a", "ardoise"), name: "Logement" };
    const editing = groupSheetStart(null, logement, groups);
    expect(editing).toEqual({
      name: "Logement",
      icon: "cottage",
      color: "ardoise",
    });
    expect(
      groupSheetStart(editing, { ...logement, name: "Maison" }, groups),
    ).toBe(editing);
  });

  it("asks for a name", () => {
    expect(groupNameError("  ")).toBe("Donne un nom à ce groupe");
    expect(groupNameError("Vacances")).toBeNull();
  });

  it("knows when nothing changed", () => {
    const look = {
      name: "Logement",
      icon: "cottage",
      color: "ardoise" as const,
    };
    expect(groupLookChanged(look, { ...look })).toBe(false);
    expect(groupLookChanged(look, { ...look, name: "Logement " })).toBe(true);
    expect(groupLookChanged(look, { ...look, color: "lagon" })).toBe(true);
  });

  it("writes the trimmed name; a new group goes last", () => {
    const look = {
      name: " Vacances ",
      icon: "flight",
      color: "lagon" as const,
    };
    expect(
      groupWriteBody(look, [group("a", "ardoise"), group("b", "olive")]),
    ).toEqual({
      name: "Vacances",
      icon: "flight",
      color: "lagon",
      sortOrder: 2,
    });
  });

  it("a group can be deleted only with no lines at all", () => {
    const lines = [
      { groupId: "a", archivedAt: "2026-11-01T00:00:00.000Z" },
    ] as unknown as Line[];
    expect(groupDeletable("a" as Id, lines)).toBe(false);
    expect(groupDeletable("b" as Id, lines)).toBe(true);
  });

  it("archiving a group asks only when it has active lines (plan.md § Group editor)", () => {
    const loisirs = group("loisirs", "lilas");
    const lines = [
      { groupId: "loisirs", archivedAt: "2026-11-01T00:00:00.000Z" },
      { groupId: "autre", archivedAt: null },
    ] as unknown as Line[];
    // No active line (an archived one doesn't count): archived directly.
    expect(groupArchiveAsk(loisirs, lines)).toBeNull();
    expect(groupArchiveAsk(loisirs, [])).toBeNull();
    const withLines = [
      ...lines,
      { groupId: "loisirs", archivedAt: null },
      { groupId: "loisirs", archivedAt: null },
    ] as unknown as Line[];
    expect(groupArchiveAsk(loisirs, withLines)).toEqual({
      group: loisirs,
      lines: 2,
    });
  });
});

describe("lineMenu (the editor's more_vert and a one-line group's long-press, P4)", () => {
  const labels = (sections: ReturnType<typeof lineMenu>) =>
    sections.map((s) => ({
      title: s.title ?? null,
      items: s.items.map((i) => `${i.label}${i.danger ? " (error)" : ""}`),
    }));
  const noop = () => {};

  it("archive, then the delete last after a divider", () => {
    expect(
      labels(lineMenu({ archiveLine: noop, deleteLine: noop, group: null })),
    ).toEqual([
      { title: null, items: ["Archiver la ligne"] },
      { title: null, items: ["Supprimer la ligne (error)"] },
    ]);
  });

  it("a one-line group adds its actions under Groupe, before the divider", () => {
    const edit = vi.fn();
    const move = vi.fn();
    const archive = vi.fn();
    const sections = lineMenu({
      archiveLine: noop,
      deleteLine: noop,
      group: { edit, move, archive },
    });
    expect(labels(sections)).toEqual([
      { title: null, items: ["Archiver la ligne"] },
      {
        title: "Groupe",
        items: ["Modifier le groupe", "Déplacer", "Archiver le groupe"],
      },
      { title: null, items: ["Supprimer la ligne (error)"] },
    ]);
    sections[1]?.items[0]?.onPress();
    sections[1]?.items[1]?.onPress();
    sections[1]?.items[2]?.onPress();
    expect(edit).toHaveBeenCalledOnce();
    expect(move).toHaveBeenCalledOnce();
    expect(archive).toHaveBeenCalledOnce();
  });

  it("this month's actions first, then the line's own; null ones left out", () => {
    const open = vi.fn();
    const sections = lineMenu({
      operations: noop,
      addExpense: noop,
      takeFrom: noop,
      skip: null,
      places: [{ name: "Voyage", open }],
      rename: noop,
      duplicate: noop,
      moveUp: null,
      moveDown: noop,
      archiveLine: noop,
      deleteLine: noop,
      group: { edit: noop, addLine: noop, move: null, archive: noop },
    });
    expect(labels(sections)).toEqual([
      {
        title: null,
        items: [
          "Voir les opérations",
          "Ajouter une dépense",
          "Prendre sur une autre ligne",
          "Voir Voyage",
        ],
      },
      {
        title: null,
        items: ["Renommer", "Dupliquer", "Descendre", "Archiver la ligne"],
      },
      {
        title: "Groupe",
        items: [
          "Modifier le groupe",
          "Ajouter une ligne",
          "Archiver le groupe",
        ],
      },
      { title: null, items: ["Supprimer la ligne (error)"] },
    ]);
    sections[0]?.items[3]?.onPress();
    expect(open).toHaveBeenCalledOnce();
  });

  it("an archived line comes back instead (B7)", () => {
    expect(
      labels(
        lineMenu({
          archiveLine: null,
          unarchiveLine: noop,
          deleteLine: noop,
          group: null,
        }),
      )[0]?.items,
    ).toEqual(["Désarchiver"]);
  });

  it("no Déplacer for the only group of its band", () => {
    const sections = lineMenu({
      archiveLine: noop,
      deleteLine: noop,
      group: { edit: noop, move: null, archive: noop },
    });
    expect(labels(sections)[1]?.items).toEqual([
      "Modifier le groupe",
      "Archiver le groupe",
    ]);
  });
});
