import {
  type ApiClient,
  type Group,
  type Id,
  type IsoDate,
  type Line,
  type LineOverride,
  type MonthKey,
  planFor,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld as W,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it, vi } from "vitest";
import {
  buildPlanContext,
  loadPlanSource,
  monthBounds,
  type PlanSource,
  planView,
} from "./plan-data";

const m = (s: string) => s as MonthKey;
const d = (s: string) => s as IsoDate;

const X = exampleIds;

/** The dev seed: the example world without Ordinateur (baselineExcludes). */
const seeded: PlanSource = {
  rules: W.rules,
  groups: W.groups,
  lines: W.lines.filter((l) => !W.baselineExcludes.includes(l.id)),
  overrides: W.overrides,
  setupDone: true,
};

const archived = <T extends { archivedAt: string | null }>(x: T): T => ({
  ...x,
  archivedAt: "2026-11-20T10:00:00.000Z",
});

describe("loadPlanSource", () => {
  it("reads settings, active and archived groups and lines, in one go", async () => {
    const group = W.groups[0] as Group;
    const oldGroup = archived(W.groups[1] as Group);
    const line = W.lines[0] as Line;
    const oldLine = archived(W.lines[1] as Line);
    const override: LineOverride = {
      id: "01939a00-0000-7000-8000-000000000901" as Id,
      lineId: oldLine.id,
      month: m("2026-11"),
      amount: 7000,
      createdAt: "2026-11-01T10:00:00.000Z",
      updatedAt: "2026-11-01T10:00:00.000Z",
    };
    const groupsList = vi.fn(
      async (args?: { query?: { archived?: string } }) =>
        args?.query?.archived === "true"
          ? { groups: [oldGroup] }
          : { groups: [group] },
    );
    const linesList = vi.fn(async (args?: { query?: { archived?: string } }) =>
      args?.query?.archived === "true"
        ? { lines: [oldLine], overrides: [override] }
        : { lines: [line], overrides: [] },
    );
    const client = {
      settingsGet: async () => ({ settings: W.settings, rules: W.rules }),
      groupsList,
      linesList,
    } as unknown as ApiClient;

    const source = await loadPlanSource(client);

    expect(source).toEqual({
      rules: W.rules,
      groups: [group, oldGroup],
      lines: [line, oldLine],
      overrides: [override],
      setupDone: true,
    });
    expect(groupsList).toHaveBeenCalledTimes(2);
    expect(linesList).toHaveBeenCalledTimes(2);
  });

  it("knows when setup isn't finished", async () => {
    const client = {
      settingsGet: async () => ({
        settings: { ...W.settings, setupDoneAt: null, setupStep: "lines" },
        rules: [],
      }),
      groupsList: async () => ({ groups: [] }),
      linesList: async () => ({ lines: [], overrides: [] }),
    } as unknown as ApiClient;
    const source = await loadPlanSource(client);
    expect(source.setupDone).toBe(false);
  });
});

describe("buildPlanContext", () => {
  it("carries the stored plan, with no transactions, carry or closes yet", () => {
    const ctx = buildPlanContext(seeded, d("2026-12-10"));
    expect(ctx).toEqual({
      rules: W.rules,
      groups: W.groups,
      lines: seeded.lines,
      overrides: [],
      transactions: [],
      carried: [],
      pendingTransfers: [],
      pots: [],
      accounts: [],
      closes: [],
    });
  });

  it("plans with months starting on the 1st while no start day is set", () => {
    const ctx = buildPlanContext({ ...seeded, rules: [] }, d("2026-12-10"));
    expect(ctx.rules).toEqual([{ fromMonth: m("2026-12"), startDay: 1 }]);
  });
});

describe("monthBounds", () => {
  it("runs from the first month to 12 months ahead", () => {
    expect(monthBounds(W.rules, d("2026-12-10"))).toEqual({
      current: m("2026-12"),
      first: m("2026-07"),
      last: m("2027-12"),
    });
  });

  it("puts a date before the start day in the previous budget month", () => {
    expect(monthBounds(W.rules, d("2026-12-04")).current).toBe(m("2026-11"));
  });

  it("starts at the current month when there are no rules", () => {
    expect(monthBounds([], d("2026-12-10"))).toEqual({
      current: m("2026-12"),
      first: m("2026-12"),
      last: m("2027-12"),
    });
  });
});

describe("planView", () => {
  const ctx = buildPlanContext(seeded, d("2026-12-10"));

  it("gives décembre's figures without the Cadeaux carry, which Phase 1 doesn't load", () => {
    const view = planView(m("2026-12"), ctx);
    expect(view.summary).toEqual({
      income: 258000,
      expenses: 199765,
      margin: 58235,
    });
    expect(view.empty).toBe(false);
  });

  it("lists groups in order with their totals and the lines that occur", () => {
    const view = planView(m("2026-12"), ctx);
    expect(
      view.sections.map((s) => [
        s.group.name,
        s.total,
        s.lines.map((p) => p.line.name),
      ]),
    ).toEqual([
      ["Logement", 84800, ["Loyer", "Électricité"]],
      ["Courses", 15500, ["Courses"]],
      ["Transport", 8000, ["Carburant"]],
      ["Abonnements", 2948, ["Téléphone", "Netflix"]],
      ["Sorties", 6000, ["Sorties"]],
      ["Santé", 2500, ["Coiffeur"]],
      ["Animaux", 4000, ["Animaux"]],
      ["Cadeaux", 12000, ["Cadeaux"]],
      [
        "Épargne",
        32917,
        ["Voyage", "Épargne générale", "Provision assurance auto"],
      ],
      ["Revenus", 258000, ["Salaire", "Titres-restaurant"]],
      ["Prêts", 31100, ["Prêt auto", "Prêt étudiant"]],
    ]);
  });

  it("keeps planFor's lines and amounts", () => {
    const view = planView(m("2026-12"), ctx);
    expect(view.sections.flatMap((s) => s.lines)).toEqual(
      planFor(m("2026-12"), ctx),
    );
  });

  it("counts a rollover carry in the group total", () => {
    const withCarry = {
      ...ctx,
      carried: W.carried.filter((c) => c.lineId === X.lines.cadeaux),
    };
    const cadeaux = planView(m("2026-12"), withCarry).sections.find(
      (s) => s.group.id === X.groups.cadeaux,
    );
    expect(cadeaux?.total).toBe(15000);
  });

  it("shows a yearly line only in its month", () => {
    const juillet = planView(m("2027-07"), ctx);
    const transport = juillet.sections.find(
      (s) => s.group.id === X.groups.transport,
    );
    expect(transport?.lines.map((p) => p.line.name)).toEqual([
      "Assurance auto",
      "Carburant",
    ]);
  });

  it("keeps an active group with no lines, under its own header", () => {
    const vacancesGroup: Group = {
      ...(W.groups[0] as Group),
      id: "01939a00-0000-7000-8000-0000000003ff" as Id,
      name: "Vacances",
      sortOrder: 11,
    };
    const withEmpty = {
      ...ctx,
      groups: [...ctx.groups, vacancesGroup],
      lines: ctx.lines.filter((l) => l.groupId !== X.groups.transport),
    };
    const sections = planView(m("2026-12"), withEmpty).sections;
    expect(sections.find((s) => s.group.name === "Transport")).toMatchObject({
      total: 0,
      lines: [],
    });
    expect(sections.at(-1)).toMatchObject({
      group: { name: "Vacances" },
      total: 0,
      lines: [],
    });
  });

  it("hides a group whose lines all skip the month", () => {
    const yearlyOnly = {
      ...ctx,
      lines: ctx.lines.filter(
        (l) =>
          l.groupId !== X.groups.transport || l.id === X.lines.assuranceAuto,
      ),
    };
    expect(
      planView(m("2026-12"), yearlyOnly).sections.map((s) => s.group.name),
    ).not.toContain("Transport");
    expect(
      planView(m("2027-07"), yearlyOnly).sections.map((s) => s.group.name),
    ).toContain("Transport");
  });

  it("shows an archived group only in the months its lines still plan", () => {
    const archivedAt = "2026-12-20T10:00:00.000Z"; // budget month décembre
    const withArchived = {
      ...ctx,
      groups: ctx.groups.map((g) =>
        g.id === X.groups.sorties ? { ...g, archivedAt } : g,
      ),
      lines: ctx.lines.map((l) =>
        l.groupId === X.groups.sorties ? { ...l, archivedAt } : l,
      ),
    };
    const names = (month: MonthKey) =>
      planView(month, withArchived).sections.map((s) => s.group.name);
    expect(names(m("2026-12"))).toContain("Sorties");
    expect(names(m("2027-01"))).not.toContain("Sorties");
  });

  const starting = (sorties: MonthKey, coiffeur: MonthKey) => ({
    ...ctx,
    lines: ctx.lines.map((l) =>
      l.id === X.lines.sorties
        ? { ...l, startMonth: sorties }
        : l.id === X.lines.coiffeur
          ? { ...l, startMonth: coiffeur }
          : l,
    ),
  });

  it("counts the lines that start in the first month one starts", () => {
    const later = starting(m("2027-03"), m("2027-03"));
    const janvier = planView(m("2027-01"), later);
    expect(janvier.notStarted).toEqual({ count: 2, from: m("2027-03") });
    expect(janvier.sections.map((s) => s.group.name)).not.toContain("Sorties");
    expect(planView(m("2027-06"), later).notStarted).toBe(null);
  });

  it("counts only the lines starting that first month when others start later", () => {
    // _2 lignes ne commencent qu’en mars_ would be false: Coiffeur starts in mai.
    const later = starting(m("2027-03"), m("2027-05"));
    expect(planView(m("2027-01"), later).notStarted).toEqual({
      count: 1,
      from: m("2027-03"),
    });
    expect(planView(m("2027-04"), later).notStarted).toEqual({
      count: 1,
      from: m("2027-05"),
    });
  });

  it("reveals exactly the lines the footer counts", () => {
    // _1 ligne ne commence qu’en mars_: the button shows Sorties, not Coiffeur.
    const later = starting(m("2027-03"), m("2027-05"));
    const ids = planView(m("2027-01"), later, { reveal: true })
      .sections.flatMap((s) => s.lines)
      .map((p) => p.line.id);
    expect(ids).toContain(X.lines.sorties);
    expect(ids).not.toContain(X.lines.coiffeur);
  });

  it("reveals them in their groups, planning nothing yet", () => {
    const later = {
      ...ctx,
      lines: ctx.lines.map((l) =>
        l.id === X.lines.sorties ? { ...l, startMonth: m("2027-03") } : l,
      ),
    };
    const view = planView(m("2027-01"), later, { reveal: true });
    const sorties = view.sections.find((s) => s.group.name === "Sorties");
    expect(sorties).toMatchObject({ total: 0 });
    expect(sorties?.lines).toEqual([
      {
        line: later.lines.find((l) => l.id === X.lines.sorties),
        month: m("2027-01"),
        planned: 0,
        override: null,
        carried: 0,
        dueDate: null,
      },
    ]);
    // The figures are the month's plan: a line not started adds nothing.
    expect(view.summary).toEqual(planView(m("2027-01"), later).summary);
  });

  it("is empty with no groups and no lines", () => {
    const nothing = buildPlanContext(
      {
        rules: W.rules,
        groups: [],
        lines: [],
        overrides: [],
        setupDone: false,
      },
      d("2026-12-10"),
    );
    expect(planView(m("2026-12"), nothing)).toEqual({
      summary: { income: 0, expenses: 0, margin: 0 },
      sections: [],
      empty: true,
      notStarted: null,
    });
  });

  it("isn't empty with groups that have no lines yet", () => {
    const groupsOnly = { ...ctx, lines: [] };
    const view = planView(m("2026-12"), groupsOnly);
    expect(view.empty).toBe(false);
    expect(view.sections).toHaveLength(11);
    expect(view.sections.every((s) => s.lines.length === 0)).toBe(true);
  });
});
