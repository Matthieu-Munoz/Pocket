import {
  type Group,
  type Id,
  type IsoDate,
  type MonthKey,
  planBundle,
  planFor,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld as W,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { bootstrapFixture } from "@/data/test-fixtures";
import {
  bandAlone,
  buildPlanContext,
  monthBounds,
  type PlanSource,
  planContextOf,
  planSourceFrom,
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

describe("planSourceFrom", () => {
  it("reads the stored plan and its actuals from the phone's cache", () => {
    const b = bootstrapFixture();
    const source = planSourceFrom(b);
    expect(source).toEqual({
      rules: b.rules,
      groups: b.groups,
      lines: b.lines,
      overrides: b.overrides,
      setupDone: true,
      actuals: {
        transactions: b.transactions,
        carried: b.carried,
        pendingTransfers: b.pendingTransfers,
        pots: b.pots,
        accounts: b.accounts,
        closes: b.closes,
      },
    });
  });

  it("knows when setup isn't finished", () => {
    const b = bootstrapFixture();
    const source = planSourceFrom({
      ...b,
      settings: { ...b.settings, setupDoneAt: null, setupStep: "lines" },
    });
    expect(source.setupDone).toBe(false);
  });

  it("plans the month with its transactions", () => {
    const b = bootstrapFixture();
    const ctx = buildPlanContext(planSourceFrom(b), d("2026-12-10"));
    expect(ctx.transactions).toBe(b.transactions);
    expect(ctx.accounts).toBe(b.accounts);
    expect(ctx.closes).toBe(b.closes);
  });
});

describe("buildPlanContext", () => {
  it("without actuals, carries the stored plan alone", () => {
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

  it("lists a yearly line not due this month in its group, counted nowhere (S3)", () => {
    const view = planView(m("2026-12"), ctx);
    const rowsOf = (groupId: string) =>
      view.sections
        .find((s) => s.group.id === groupId)
        ?.rows.map((r) => [r.planned.line.name, r.notDue, r.planned.planned]);
    // Line order: Assurance auto (not due, juillet) before Carburant.
    expect(rowsOf(X.groups.transport)).toEqual([
      ["Assurance auto", { dueMonth: "2027-07" }, 35000],
      ["Carburant", null, 8000],
    ]);
    expect(rowsOf(X.groups.abonnements)).toEqual([
      ["Téléphone", null, 1599],
      ["Netflix", null, 1349],
      ["Stockage en ligne", { dueMonth: "2027-03" }, 2999],
    ]);
    const transport = view.sections.find(
      (s) => s.group.id === X.groups.transport,
    );
    expect(transport?.total).toBe(8000);
    expect(transport?.lines.map((p) => p.line.name)).toEqual(["Carburant"]);
    expect(
      view.sections.find((s) => s.group.id === X.groups.abonnements)?.total,
    ).toBe(2948);
    // The month's figures don't count them either.
    expect(view.summary.expenses).toBe(199765);
  });

  it("shows a yearly line as a due row in its month", () => {
    const juillet = planView(m("2027-07"), ctx);
    const transport = juillet.sections.find(
      (s) => s.group.id === X.groups.transport,
    );
    expect(transport?.rows.map((r) => [r.planned.line.name, r.notDue])).toEqual(
      [
        ["Assurance auto", null],
        ["Carburant", null],
      ],
    );
  });

  it("gives 5 of the 11 groups one row in décembre", () => {
    const view = planView(m("2026-12"), ctx);
    expect(
      view.sections.filter((s) => s.rows.length === 1).map((s) => s.group.name),
    ).toEqual(["Courses", "Sorties", "Santé", "Animaux", "Cadeaux"]);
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

  it("keeps a group whose only line isn't due this month, with its not-due row", () => {
    const yearlyOnly = {
      ...ctx,
      lines: ctx.lines.filter(
        (l) =>
          l.groupId !== X.groups.transport || l.id === X.lines.assuranceAuto,
      ),
    };
    const transport = planView(m("2026-12"), yearlyOnly).sections.find(
      (s) => s.group.name === "Transport",
    );
    expect(transport?.total).toBe(0);
    expect(transport?.lines).toEqual([]);
    expect(transport?.rows.map((r) => r.notDue)).toEqual([
      { dueMonth: "2027-07" },
    ]);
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
      bands: [],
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

describe("planView's bands (audit P2)", () => {
  const ctx = buildPlanContext(
    {
      ...seeded,
      actuals: {
        transactions: [],
        carried: W.carried.filter((c) => c.lineId === X.lines.cadeaux),
        pendingTransfers: [],
        pots: [],
        accounts: [],
        closes: [],
      },
    },
    d("2026-12-10"),
  );
  const view = planView(m("2026-12"), ctx);

  it("bands the groups by kind, in the receipt's order, with their subtotals", () => {
    expect(
      view.bands.map((b) => [
        b.kind,
        b.subtotal,
        b.sections.map((s) => s.group.name),
      ]),
    ).toEqual([
      ["income", 258000, ["Revenus"]],
      ["bill", 118848, ["Logement", "Abonnements", "Prêts"]],
      [
        "spending",
        51000,
        ["Courses", "Transport", "Sorties", "Santé", "Animaux", "Cadeaux"],
      ],
      ["savings", 32917, ["Épargne"]],
    ]);
  });

  it("adds up to the receipt: 2 580 € and 2 027,65 €", () => {
    expect(view.summary).toEqual({
      income: 258000,
      expenses: 202765,
      margin: 55235,
    });
    const [income, ...expenses] = view.bands;
    expect(income?.subtotal).toBe(view.summary.income);
    expect(expenses.reduce((sum, b) => sum + b.subtotal, 0)).toBe(
      view.summary.expenses,
    );
  });

  it("bands each shown group once", () => {
    expect(
      view.bands.flatMap((b) => b.sections.map((s) => s.group.id)).sort(),
    ).toEqual(view.sections.map((s) => s.group.id).sort());
  });
});

// Audit question 8 (decided 15 December): a band whose only group has its
// name shows the band alone, so _Revenus 2 580 €_ reads once.
describe("bandAlone (audit question 8)", () => {
  const view = planView(
    m("2026-12"),
    buildPlanContext(seeded, d("2026-12-10")),
  );
  const band = (kind: string) => {
    const found = view.bands.find((b) => b.kind === kind);
    if (!found) throw new Error(kind);
    return found;
  };

  it("Revenus in Revenus and Épargne in Épargne: the band alone, with its group", () => {
    expect(bandAlone(band("income"))?.group.name).toBe("Revenus");
    expect(bandAlone(band("savings"))?.group.name).toBe("Épargne");
  });

  it("several groups, or one named otherwise: the group headers stay", () => {
    expect(bandAlone(band("bill"))).toBeNull();
    const savings = band("savings");
    const [only] = savings.sections;
    if (!only) throw new Error("no group");
    const renamed = {
      ...savings,
      sections: [{ ...only, group: { ...only.group, name: "Mes économies" } }],
    };
    expect(bandAlone(renamed)).toBeNull();
  });

  it("the name compared without case or spaces around it", () => {
    const savings = band("savings");
    const [only] = savings.sections;
    if (!only) throw new Error("no group");
    const named = (name: string) => ({
      ...savings,
      sections: [{ ...only, group: { ...only.group, name } }],
    });
    expect(bandAlone(named(" épargne "))).not.toBeNull();
  });

  it("a group of one row has no header to leave out: null", () => {
    const savings = band("savings");
    const [only] = savings.sections;
    if (!only) throw new Error("no group");
    const one = {
      ...savings,
      sections: [{ ...only, rows: only.rows.slice(0, 1) }],
    };
    expect(bandAlone(one)).toBeNull();
  });
});

describe("planView over planBundle (local-first, Task RMP1): every month from the store", () => {
  const state = stateFromWorld(W);
  const today = d("2026-12-10");
  const viewOf = (month: MonthKey) =>
    planView(month, planContextOf(planBundle(state, { today, month })));

  it("décembre: receipt 258000 / 202765 / 55235, bands 258000 / 118848 / 51000 / 32917 (AP-06)", () => {
    const view = viewOf(m("2026-12"));
    expect(view.summary).toMatchObject({
      income: 258000,
      expenses: 202765,
      margin: 55235,
    });
    expect(view.bands.map((b) => b.subtotal)).toEqual([
      258000, 118848, 51000, 32917,
    ]);
  });

  it("Cadeaux plans 150 € in décembre, 30 € of it carried from novembre", () => {
    const cadeaux = viewOf(m("2026-12"))
      .sections.flatMap((s) => s.lines)
      .find((p) => p.line.id === X.lines.cadeaux);
    expect(cadeaux).toMatchObject({ planned: 12000, carried: 3000 });
  });

  it("a closed month reads its close's snapshot from the store", () => {
    const b = planBundle(state, { today, month: m("2026-11") });
    expect(b.close?.month).toBe("2026-11");
    const lines = viewOf(m("2026-11")).sections.flatMap((s) => s.lines);
    for (const p of lines)
      expect(p.planned + p.carried).toBe(
        b.close?.snapshot.lines.find((l) => l.lineId === p.line.id)?.planned,
      );
  });

  it("the oldest month is answered from the store too: no server summary", () => {
    const first = W.rules[0]?.fromMonth as MonthKey;
    const view = viewOf(first);
    expect(view.sections.length).toBeGreaterThan(0);
  });
});

describe("a closed month in Plan (Phase 5, Task MC2): its planned amounts from the snapshot", () => {
  const b = bootstrapFixture();
  const nov = b.closes.find((c) => c.month === m("2026-11"));
  if (!nov) throw new Error("no novembre close");
  /** Novembre's snapshot, Courses planned 999 € and Coiffeur left out. */
  const closes = b.closes.map((c) =>
    c === nov
      ? {
          ...c,
          snapshot: {
            ...c.snapshot,
            lines: c.snapshot.lines
              .filter((l) => l.lineId !== X.lines.coiffeur)
              .map((l) =>
                l.lineId === X.lines.courses ? { ...l, planned: 99900 } : l,
              ),
          },
        }
      : c,
  );
  const ctx = {
    ...buildPlanContext(planSourceFrom(b), d("2026-12-10")),
    closes,
  };
  const linesOf = (view: ReturnType<typeof planView>) =>
    view.sections.flatMap((s) => s.lines);

  it("reads each line's planned from the snapshot (carry in included), not today's plan", () => {
    const lines = linesOf(planView(m("2026-11"), ctx));
    const courses = lines.find((p) => p.line.id === X.lines.courses);
    expect(courses?.planned).toBe(99900);
    expect(courses?.carried).toBe(0);
    const cadeaux = lines.find((p) => p.line.id === X.lines.cadeaux);
    const snap = nov.snapshot.lines.find((l) => l.lineId === X.lines.cadeaux);
    expect((cadeaux?.planned ?? 0) + (cadeaux?.carried ?? 0)).toBe(
      snap?.planned,
    );
  });

  it("a line absent from the snapshot doesn't show", () => {
    const lines = linesOf(planView(m("2026-11"), ctx));
    expect(lines.map((p) => p.line.id)).not.toContain(X.lines.coiffeur);
  });

  it("a reopened month reads today's plan again", () => {
    const reopened = {
      ...ctx,
      closes: closes.map((c) =>
        c.month === m("2026-11")
          ? { ...c, reopenedAt: "2026-12-09T09:00:00.000Z" }
          : c,
      ),
    };
    const lines = linesOf(planView(m("2026-11"), reopened));
    expect(lines.find((p) => p.line.id === X.lines.courses)?.planned).toBe(
      planFor(m("2026-11"), reopened).find((p) => p.line.id === X.lines.courses)
        ?.planned,
    );
    expect(lines.map((p) => p.line.id)).toContain(X.lines.coiffeur);
  });
});
