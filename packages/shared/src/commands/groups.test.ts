// Ported from the service's groups.test.ts, plus the audit round's group
// move: inside a band, both groups written by one command (`moveGroup`).
import { beforeEach, describe, expect, it } from "vitest";
import { CONFLICT_MESSAGES, ERROR_MESSAGES } from "../api/errors";
import type { Group } from "../domain/groups";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { archivedFilter, inListOrder } from "../views/support";
import { TestStore } from "../views/testing";
import { moveGroup } from "./groups";

const TODAY = "2026-12-10" as IsoDate;
const unknown = "0193a5b2-7c00-7000-8000-00000000dead" as Id;
const nf = { error: "not_found", message: ERROR_MESSAGES.not_found };

const logement = {
  name: "Logement",
  icon: "cottage",
  color: "ardoise",
} as const;
const courses = {
  name: "Courses",
  icon: "shopping_cart",
  color: "menthe",
} as const;

let s: TestStore;
let n = 0;
beforeEach(() => {
  s = new TestStore(null, TODAY);
});

const groups = (archived?: boolean) =>
  inListOrder(s.all("group").filter(archivedFilter(archived)));

function addLine(group: Group, archived = false) {
  const id =
    `0193a5b2-7c00-7000-8000-0000000a${(n++).toString(16).padStart(4, "0")}` as Id;
  s.put("line", {
    id,
    groupId: group.id,
    name: "Loyer",
    kind: "bill",
    amount: 80_000,
    frequency: "monthly",
    weekDay: null,
    anchorMonth: null,
    dueDay: 5,
    startMonth: "2026-01" as MonthKey,
    endMonth: null,
    automatic: false,
    subscription: false,
    rollover: false,
    defaultAccountId: null,
    potId: null,
    paidFromPotId: null,
    loanAccountId: null,
    instalmentTotal: null,
    instalmentCount: null,
    sortOrder: 0,
    archivedAt: archived ? "2026-11-02T09:00:00.000Z" : null,
    createdAt: s.ctx.now,
    updatedAt: s.ctx.now,
  });
  return id;
}
const lineArchivedAt = (id: Id) => s.get("line", id)?.archivedAt;

describe("groups", () => {
  it("create goes last; list in sort order", () => {
    const a = s.ok({ type: "group.create", body: logement });
    const b = s.ok({ type: "group.create", body: courses });
    expect(a).toMatchObject({ ...logement, sortOrder: 0, archivedAt: null });
    expect(b.sortOrder).toBe(1);
    expect(groups().map((g) => g.name)).toEqual(["Logement", "Courses"]);
    s.ok({ type: "group.patch", id: b.id, body: { sortOrder: 0 } });
    s.ok({ type: "group.patch", id: a.id, body: { sortOrder: 1 } });
    expect(groups().map((g) => g.name)).toEqual(["Courses", "Logement"]);
  });

  it("patch name, icon and color", () => {
    const g = s.ok({ type: "group.create", body: logement });
    const patched = s.ok({
      type: "group.patch",
      id: g.id,
      body: { name: "Maison", icon: "home", color: "lagon" },
    });
    expect(patched).toMatchObject({
      id: g.id,
      name: "Maison",
      icon: "home",
      color: "lagon",
      sortOrder: 0,
    });
    expect(groups()).toEqual([patched]);
  });

  it("an invalid color: 400 invalid", () => {
    expect(
      s.run({
        type: "group.create",
        body: { ...logement, color: "rouge" as never },
      }),
    ).toMatchObject({ error: "invalid" });
  });

  it("deleting an empty group: a tombstone", () => {
    const g = s.ok({ type: "group.create", body: logement });
    expect(s.ok({ type: "group.delete", id: g.id })).toEqual({ ok: true });
    expect(groups()).toEqual([]);
    expect(groups(true)).toEqual([]);
    expect(s.state.record("group", g.id)?.deletedAt).not.toBeNull();
  });

  it("deleting a group with a line, archived or not: 409 Ce groupe a encore des lignes", () => {
    const active = s.ok({ type: "group.create", body: logement });
    addLine(active);
    const archived = s.ok({ type: "group.create", body: courses });
    addLine(archived, true);
    for (const g of [active, archived]) {
      expect(s.run({ type: "group.delete", id: g.id })).toEqual({
        error: "conflict",
        message: CONFLICT_MESSAGES.groupHasLines,
      });
    }
    expect(groups()).toHaveLength(2);
  });

  it("a deleted line doesn't hold its group", () => {
    const g = s.ok({ type: "group.create", body: logement });
    const line = addLine(g);
    s.ok({ type: "line.delete", id: line });
    expect(s.ok({ type: "group.delete", id: g.id })).toEqual({ ok: true });
  });

  it("unknown id: 404", () => {
    expect(s.run({ type: "group.delete", id: unknown })).toEqual(nf);
    expect(
      s.run({ type: "group.patch", id: unknown, body: { name: "X" } }),
    ).toEqual(nf);
  });
});

describe("archive a group", () => {
  it("archives the group and its active lines at one time; a line archived before keeps its date", () => {
    const sorties = s.ok({ type: "group.create", body: courses });
    const a = addLine(sorties);
    const b = addLine(sorties);
    const old = addLine(sorties, true);
    const other = s.ok({ type: "group.create", body: logement });
    const untouched = addLine(other);

    const archived = s.ok({ type: "group.archive", id: sorties.id });
    expect(archived.archivedAt).toBe(s.ctx.now);
    expect(lineArchivedAt(a)).toBe(archived.archivedAt);
    expect(lineArchivedAt(b)).toBe(archived.archivedAt);
    expect(lineArchivedAt(old)).toBe("2026-11-02T09:00:00.000Z");
    expect(lineArchivedAt(untouched)).toBeNull();
    expect(groups().map((g) => g.id)).toEqual([other.id]);
    expect(groups(true).map((g) => g.id)).toEqual([sorties.id]);

    s.at("2026-12-11" as IsoDate);
    expect(s.ok({ type: "group.archive", id: sorties.id }).archivedAt).toBe(
      archived.archivedAt,
    );
  });

  it("archiving an archived group archives a line made active since at the current time, and unarchive brings it back", () => {
    const sorties = s.ok({ type: "group.create", body: courses });
    const a = addLine(sorties);
    const first = s.ok({ type: "group.archive", id: sorties.id });
    s.ok({ type: "line.unarchive", id: a });
    s.at("2026-12-11" as IsoDate);
    const again = s.ok({ type: "group.archive", id: sorties.id });
    expect(again.archivedAt).toBe(first.archivedAt);
    expect(lineArchivedAt(a)).toBe(s.ctx.now);
    expect(Date.parse(lineArchivedAt(a) ?? "")).toBeGreaterThan(
      Date.parse(first.archivedAt ?? ""),
    );
    s.ok({ type: "group.unarchive", id: sorties.id });
    expect(lineArchivedAt(a)).toBeNull();
  });

  it("unarchive brings back the group and the lines archived with it, not the older ones", () => {
    const sorties = s.ok({ type: "group.create", body: courses });
    const a = addLine(sorties);
    const old = addLine(sorties, true);
    s.ok({ type: "group.archive", id: sorties.id });
    const back = s.ok({ type: "group.unarchive", id: sorties.id });
    expect(back.archivedAt).toBeNull();
    expect(lineArchivedAt(a)).toBeNull();
    expect(lineArchivedAt(old)).toBe("2026-11-02T09:00:00.000Z");
    expect(groups(true)).toEqual([]);
  });

  it("restores one line with its group, and leaves the lines archived with it (plan B2)", () => {
    const sorties = s.ok({ type: "group.create", body: courses });
    const a = addLine(sorties);
    const b = addLine(sorties);
    const { archivedAt } = s.ok({ type: "group.archive", id: sorties.id });
    s.at("2026-12-11" as IsoDate);
    const back = s.ok({ type: "group.unarchive", id: sorties.id, only: a });
    expect(back).toMatchObject({ id: sorties.id, archivedAt: null });
    expect(lineArchivedAt(a)).toBeNull();
    expect(lineArchivedAt(b)).toBe(archivedAt);
    // The group already back: the other line alone, and nothing on a repeat.
    const only = { type: "group.unarchive", id: sorties.id, only: b } as const;
    expect(s.run(only)).toMatchObject({ writes: [{ kind: "line", id: b }] });
    expect(lineArchivedAt(b)).toBeNull();
    expect(s.run(only)).toMatchObject({ writes: [] });
  });

  it("restoring one line: 404 for one unknown or in another group, and the surprises line stays unique", () => {
    const sorties = s.ok({ type: "group.create", body: courses });
    const other = s.ok({ type: "group.create", body: logement });
    const a = addLine(sorties);
    for (const only of [unknown, a])
      expect(s.run({ type: "group.unarchive", id: other.id, only })).toEqual(
        nf,
      );
    const surprises = {
      kind: "spending",
      dueDay: null,
      catchesUnplanned: true,
    } as const;
    s.put("line", { ...s.get("line", a), ...surprises });
    s.ok({ type: "group.archive", id: sorties.id });
    s.put("line", { ...s.get("line", addLine(other)), ...surprises });
    expect(s.run({ type: "group.unarchive", id: sorties.id, only: a })).toEqual(
      {
        error: "conflict",
        message: CONFLICT_MESSAGES.surprisesLineExists,
      },
    );
    expect(s.get("group", sorties.id)?.archivedAt).not.toBeNull();
  });

  it("unknown id: 404", () => {
    expect(s.run({ type: "group.archive", id: unknown })).toEqual(nf);
    expect(s.run({ type: "group.unarchive", id: unknown })).toEqual(nf);
  });
});

describe("moveGroup (the audit round's Monter / Descendre)", () => {
  const G = X.groups;
  const bandOf = (st: TestStore) =>
    inListOrder(st.all("group")).map((g) => g.id);

  it("swaps the group with its band neighbour: both groups in one write set", () => {
    const w = new TestStore(exampleWorld, TODAY);
    const before = new Map(w.all("group").map((g) => [g.id, g.sortOrder]));
    const outcome = moveGroup(w.state, G.courses, 1, w.ctx);
    if ("error" in outcome) throw new Error(outcome.message);
    expect(outcome.writes.map((x) => x.kind)).toEqual(["group", "group"]);
    w.apply(outcome.writes);
    const moved = outcome.writes.map((x) => x.id);
    expect(moved).toContain(G.courses);
    const other = moved.find((id) => id !== G.courses) as Id;
    expect(w.get("group", G.courses)?.sortOrder).toBe(before.get(other));
    expect(w.get("group", other)?.sortOrder).toBe(before.get(G.courses));
    // No other group moved.
    for (const g of w.all("group")) {
      if (g.id !== G.courses && g.id !== other) {
        expect(g.sortOrder, g.name).toBe(before.get(g.id));
      }
    }
    expect(bandOf(w)).not.toEqual([...before.keys()]);
  });

  it("at the band's edge: nothing to write", () => {
    const w = new TestStore(exampleWorld, TODAY);
    const outcome = moveGroup(w.state, G.revenus, -1, w.ctx);
    expect(outcome).toMatchObject({ writes: [] });
  });

  it("an unknown group: 404", () => {
    const w = new TestStore(exampleWorld, TODAY);
    expect(moveGroup(w.state, unknown, 1, w.ctx)).toEqual(nf);
  });
});
