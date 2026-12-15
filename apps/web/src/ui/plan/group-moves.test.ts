import type { Group, Id, LineKind } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { bandNeighbour, groupMovePatches } from "./group-moves";

const base = exampleWorld.groups[0] as Group;
const group = (name: string, sortOrder: number): Group => ({
  ...base,
  id: `group-${name}` as Id,
  name,
  sortOrder,
});

// The owner's order interleaves the bands: Logement and Abonnements are both
// _Dépenses à date fixe_, with Courses (_Dépenses au fil du mois_) between them.
const logement = group("Logement", 0);
const courses = group("Courses", 1);
const abonnements = group("Abonnements", 2);
const loisirs = group("Loisirs", 3);
const groups = [loisirs, abonnements, courses, logement];
const bandOf = new Map<string, LineKind>([
  [logement.id, "bill"],
  [courses.id, "spending"],
  [abonnements.id, "bill"],
  [loisirs.id, "spending"],
]);

describe("a group moves among its band's groups (plan.md)", () => {
  it("Monter is absent on a band's first group", () => {
    expect(bandNeighbour(groups, bandOf, logement, -1)).toBeNull();
    expect(bandNeighbour(groups, bandOf, courses, -1)).toBeNull();
  });

  it("Descendre is absent on a band's last group", () => {
    expect(bandNeighbour(groups, bandOf, abonnements, 1)).toBeNull();
    expect(bandNeighbour(groups, bandOf, loisirs, 1)).toBeNull();
  });

  it("the neighbour is the next group of the same band, not the next in the owner's order", () => {
    expect(bandNeighbour(groups, bandOf, logement, 1)).toBe(abonnements);
    expect(bandNeighbour(groups, bandOf, loisirs, -1)).toBe(courses);
  });

  it("a group in no band has no neighbour", () => {
    expect(bandNeighbour(groups, bandOf, group("Seul", 9), 1)).toBeNull();
  });

  it("Descendre swaps Logement with Abonnements, two places on: no other group's sortOrder changes", () => {
    expect(groupMovePatches(groups, bandOf, logement, 1)).toEqual([
      { id: logement.id, sortOrder: 2 },
      { id: abonnements.id, sortOrder: 0 },
    ]);
  });

  it("Monter swaps with the band's group before it", () => {
    expect(groupMovePatches(groups, bandOf, loisirs, -1)).toEqual([
      { id: loisirs.id, sortOrder: 1 },
      { id: courses.id, sortOrder: 3 },
    ]);
  });

  it("at the band's edge, nothing to write", () => {
    expect(groupMovePatches(groups, bandOf, logement, -1)).toEqual([]);
  });

  it("two groups on one sortOrder: renumbered in order so the swap shows", () => {
    const a = group("A", 0);
    const b = group("B", 0);
    const c = group("C", 1);
    const bands = new Map<string, LineKind>([
      [a.id, "bill"],
      [b.id, "bill"],
      [c.id, "spending"],
    ]);
    expect(groupMovePatches([a, b, c], bands, a, 1)).toEqual([
      { id: a.id, sortOrder: 1 },
      { id: c.id, sortOrder: 2 },
    ]);
  });
});
