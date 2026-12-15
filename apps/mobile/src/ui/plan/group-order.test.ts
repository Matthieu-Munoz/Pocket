// _Réorganiser les groupes_ (plan.md § Groups): a band's new order as the
// group writes the web sends too (`group.patch`, sortOrder), and where a
// dragged row lands.
import type { Group, Id, Line, LineKind } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  dropIndex,
  type GroupBand,
  groupBands,
  groupOrderWrites,
  movable,
  moved,
  rowShift,
} from "./group-order";

const group = (
  id: string,
  sortOrder: number,
  archivedAt: string | null = null,
) => ({ id, name: id, sortOrder, archivedAt }) as unknown as Group;
const ids = (...all: string[]) => all as unknown as Id[];
const line = (
  groupId: string,
  kind: LineKind,
  archivedAt: string | null = null,
) =>
  ({
    groupId,
    kind,
    archivedAt,
    sortOrder: 0,
    paidFromPotId: null,
  }) as unknown as Line;

const revenus = group("revenus", 0);
const logement = group("logement", 1);
const courses = group("courses", 2);
const abonnements = group("abonnements", 3);
const sante = group("sante", 4);
const all = [revenus, logement, courses, abonnements, sante];

describe("groupBands", () => {
  it("lists every active group under its first line's kind, in order, no empty band", () => {
    expect(
      groupBands({
        groups: [
          abonnements,
          group("vieux", 9, "2026-11-01"),
          ...all.slice(0, 2),
        ],
        lines: [
          line("revenus", "income"),
          line("logement", "bill"),
          line("abonnements", "bill"),
          line("vieux", "savings", "2026-11-01"),
        ],
      }),
    ).toEqual([
      { kind: "income", groups: [revenus] },
      { kind: "bill", groups: [logement, abonnements] },
    ]);
  });

  it("a group with no active line is in Dépenses au fil du mois", () => {
    expect(
      groupBands({
        groups: [sante],
        lines: [line("sante", "bill", "2026-11-01")],
      }),
    ).toEqual([{ kind: "spending", groups: [sante] }]);
  });
});

describe("movable", () => {
  const bands: GroupBand[] = [
    { kind: "income", groups: [revenus] },
    { kind: "bill", groups: [logement, abonnements] },
  ];
  it("is a group with another one in its band", () => {
    expect(movable(bands, logement.id)).toBe(true);
    expect(movable(bands, revenus.id)).toBe(false);
    expect(movable(bands)).toBe(true);
    expect(movable(bands.slice(0, 1))).toBe(false);
  });
});

describe("moved", () => {
  it("takes one out and puts it back at its new place", () => {
    expect(moved(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moved(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moved(["a", "b", "c"], 1, 1)).toEqual(["a", "b", "c"]);
  });
});

describe("groupOrderWrites", () => {
  it("shares the band's own sortOrders again: no other band's group changes", () => {
    expect(
      groupOrderWrites(all, ids("sante", "logement", "abonnements")),
    ).toEqual([
      { id: "sante", sortOrder: 1 },
      { id: "logement", sortOrder: 3 },
      { id: "abonnements", sortOrder: 4 },
    ]);
  });

  it("writes only what changed: one step is the web's swap", () => {
    expect(
      groupOrderWrites(all, ids("logement", "sante", "abonnements")),
    ).toEqual([
      { id: "sante", sortOrder: 3 },
      { id: "abonnements", sortOrder: 4 },
    ]);
  });

  it("writes nothing for the same order", () => {
    expect(
      groupOrderWrites(all, ids("logement", "abonnements", "sante")),
    ).toEqual([]);
  });

  it("two on one sortOrder: the groups are numbered again in the new order", () => {
    const tied = [group("a", 0), group("b", 1), group("x", 1), group("c", 2)];
    expect(groupOrderWrites(tied, ids("x", "b"))).toEqual([
      { id: "b", sortOrder: 2 },
      { id: "c", sortOrder: 3 },
    ]);
  });
});

describe("the dragged row", () => {
  const heights = [56, 56, 80, 56];
  it("takes a neighbour's place once past its middle", () => {
    expect(dropIndex(heights, 0, 27)).toBe(0);
    expect(dropIndex(heights, 0, 29)).toBe(1);
    expect(dropIndex(heights, 0, 95)).toBe(1);
    expect(dropIndex(heights, 0, 97)).toBe(2);
    expect(dropIndex(heights, 0, 9999)).toBe(3);
    expect(dropIndex(heights, 3, -41)).toBe(2);
    expect(dropIndex(heights, 3, -9999)).toBe(0);
  });

  it("the others make room by its height, and it lands in the room", () => {
    // Row 0 (56) dragged to 2: rows 1 and 2 go up, 0 goes down past both.
    expect([0, 1, 2, 3].map((i) => rowShift(heights, i, 0, 2))).toEqual([
      136, -56, -56, 0,
    ]);
    // Row 2 (80) dragged to 0.
    expect([0, 1, 2, 3].map((i) => rowShift(heights, i, 2, 0))).toEqual([
      80, 80, -112, 0,
    ]);
  });
});
