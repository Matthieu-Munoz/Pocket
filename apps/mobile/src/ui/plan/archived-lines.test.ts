// _Lignes archivées_ (plan.md § Archive and delete; patterns § Archive
// versus delete; 09-content: _Archivée_, _Aucune ligne archivée._).
import type { Group, Id, Line, MonthKey, Transaction } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  archivedLineItems,
  endedLineItems,
  lastOperationMonth,
} from "./archived-lines";

const ARCHIVED = "2026-11-20T10:00:00.000Z";
const group = (id: string, archived = false, sortOrder = 0) =>
  ({
    id,
    name: id,
    icon: "home",
    color: "ardoise",
    sortOrder,
    archivedAt: archived ? ARCHIVED : null,
  }) as unknown as Group;
const line = (id: string, groupId: string, archived: boolean) =>
  ({
    id,
    name: id,
    groupId,
    archivedAt: archived ? ARCHIVED : null,
  }) as unknown as Line;

describe("archivedLineItems", () => {
  const groups = [group("Logement"), group("Sorties", true)];
  const lines = [
    line("Sport", "Sorties", true),
    line("Loyer", "Logement", false),
    line("Box", "Logement", true),
  ];

  it("lists archived lines only, in Plan's group order", () => {
    const items = archivedLineItems(lines, groups);
    expect(items.map((i) => i.line.name)).toEqual(["Box", "Sport"]);
  });

  it("orders the groups by their sort order, not as the cache lists them", () => {
    const items = archivedLineItems(lines, [
      group("Sorties", true, 1),
      group("Logement", false, 0),
    ]);
    expect(items.map((i) => i.line.name)).toEqual(["Box", "Sport"]);
  });

  it("gives each its group, the meta and the spoken row", () => {
    const [box, sport] = archivedLineItems(lines, groups);
    expect(box).toMatchObject({
      group: { id: "Logement" },
      meta: "Archivée",
      spoken: "Box, archivée.",
      unarchiveLabel: "Désarchiver Box",
    });
    expect(sport?.group?.id).toBe("Sorties");
  });

  it("draws each line's own icon, else its group's (D14.6)", () => {
    const own = [
      { ...line("Box", "Logement", true), icon: "bolt" } as Line,
      line("Sport", "Sorties", true),
    ];
    const [box, sport] = archivedLineItems(own, groups);
    expect(box?.avatar).toEqual({ icon: "bolt", color: "ardoise" });
    expect(sport?.avatar).toEqual({ icon: "home", color: "ardoise" });
    expect(box?.group?.icon).toBe("home");
  });

  it("is empty with nothing archived", () => {
    expect(
      archivedLineItems([line("Loyer", "Logement", false)], groups),
    ).toEqual([]);
  });
});

describe("endedLineItems (PL-16)", () => {
  it("says when the line ended, on its group's colour", () => {
    const [item] = endedLineItems(
      [{ line: line("Box", "Logement", false), last: "2026-06" as MonthKey }],
      [group("Logement")],
      "2026-12" as MonthKey,
    );
    expect(item).toMatchObject({
      avatar: { icon: "home", color: "ardoise" },
      meta: "Terminé en juin",
      spoken: "Box, terminé en juin.",
    });
  });
});

describe("lastOperationMonth", () => {
  const tx = (lineId: string, countsFor: string, deleted = false) =>
    ({
      lineId,
      countsFor,
      deletedAt: deleted ? ARCHIVED : null,
    }) as unknown as Transaction;

  it("is the line's latest month with a live operation", () => {
    const rows = [
      tx("Box", "2026-05"),
      tx("Box", "2026-08"),
      tx("Box", "2026-10", true),
      tx("Loyer", "2026-12"),
    ];
    expect(lastOperationMonth(rows, "Box" as Id)).toBe("2026-08");
    expect(lastOperationMonth(rows, "Sport" as Id)).toBeNull();
  });
});
