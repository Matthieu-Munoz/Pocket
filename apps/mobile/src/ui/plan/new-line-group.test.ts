import type { Group, Id } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { groupInView, headerTop, newLineGroup } from "./new-line-group";

const group = (id: string, sortOrder: number, archived = false) =>
  ({
    id: id as Id,
    name: id,
    icon: "cottage",
    color: "ardoise",
    sortOrder,
    archivedAt: archived ? "2026-12-01T00:00:00.000Z" : null,
  }) as unknown as Group;

// The cache's order isn't Plan's: Sorties comes back before Logement.
const sorties = group("sorties", 4);
const logement = group("logement", 0);
const courses = group("courses", 1);
const ancien = group("ancien", 2, true);
const GROUPS = [sorties, ancien, courses, logement];

describe("newLineGroup (the group a new line's editor opens on)", () => {
  it("the group it was opened from, when it is active", () => {
    expect(newLineGroup(GROUPS, "sorties")).toBe(sorties);
    expect(newLineGroup(GROUPS, "courses")).toBe(courses);
  });

  it("none named: the first group by sortOrder, not the cache's first", () => {
    expect(newLineGroup(GROUPS, undefined)).toBe(logement);
  });

  it("an archived group, or one not in the cache yet: the first group", () => {
    expect(newLineGroup(GROUPS, "ancien")).toBe(logement);
    expect(newLineGroup(GROUPS, "made-on-the-web")).toBe(logement);
  });

  it("no active group: none", () => {
    expect(newLineGroup([ancien], undefined)).toBeUndefined();
    expect(newLineGroup([], "logement")).toBeUndefined();
  });
});

// Plan's ⋮ › Nouvelle ligne (PG1: the one entry point that differs from
// Settled point 4): it opened on Logement wherever Plan was scrolled to. It
// opens on the group in view: the first header at or below the list's top.
describe("groupInView (Plan's ⋮ › Nouvelle ligne)", () => {
  const headers = [
    { groupId: "logement", y: 300 },
    { groupId: "courses", y: 900 },
    { groupId: "transport", y: 1400 },
    { groupId: "sorties", y: 1900 },
  ];

  it("at the top: the first group's header", () => {
    expect(groupInView(headers, 0)).toBe("logement");
  });

  it("scrolled past Logement and Courses: Transport, the first header still on screen", () => {
    expect(groupInView(headers, 1000)).toBe("transport");
  });

  it("a header exactly at the top counts", () => {
    expect(groupInView(headers, 900)).toBe("courses");
  });

  it("in whatever order the headers were laid out", () => {
    expect(groupInView([...headers].reverse(), 1000)).toBe("transport");
  });

  it("past the last header, or no header: none (the editor takes the first group)", () => {
    expect(groupInView(headers, 2000)).toBeUndefined();
    expect(groupInView([], 0)).toBeUndefined();
  });

  // Review: a header below the bottom of the list isn't on screen either.
  it("the next header below the bottom of the screen: none", () => {
    // Scrolled into Courses' rows (900 → 1400), 400 dp tall: Transport's
    // header at 1400 is under the screen's bottom edge (1000 + 400).
    expect(groupInView(headers, 1000, 400)).toBeUndefined();
    expect(groupInView(headers, 1000, 401)).toBe("transport");
  });
});

// Review: Plan measures each group's section, which starts `space.8` (32 dp)
// above the header row (GroupHeader's top margin). The row is on screen while
// the section's top is up to 32 dp above the list's top.
describe("headerTop (a group header row's top, from its section's)", () => {
  it("the month's top + the section's y + the 32 dp gap above the row", () => {
    expect(headerTop(100, 500)).toBe(632);
  });

  it("décembre, Courses' row 10 dp below the list's top: Courses, not Transport off screen", () => {
    const monthTop = 0;
    const scrollY = 1000;
    // Courses' section starts 22 dp above the list's top, so its row is
    // 10 dp below it; its rows fill the 700 dp screen; Transport is under it.
    const sections = [
      { groupId: "logement", y: 200 },
      { groupId: "courses", y: scrollY - 22 },
      { groupId: "transport", y: 1900 },
    ];
    const tops = sections.map(({ groupId, y }) => ({
      groupId,
      y: headerTop(monthTop, y),
    }));
    expect(groupInView(tops, scrollY, 700)).toBe("courses");
  });
});
