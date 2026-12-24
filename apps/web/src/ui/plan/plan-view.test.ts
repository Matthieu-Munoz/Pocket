import {
  type Line,
  type MonthKey,
  type PlanContext,
  planFor,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { rowText } from "./line-meta.testing";
import { buildPlanView, planContext } from "./plan-view";

const DEC = "2026-12" as MonthKey;

/** The example world as a fresh database has it: no Ordinateur, nothing carried. */
function ctx(lines: Line[] = exampleWorld.lines): PlanContext {
  return planContext({
    rules: exampleWorld.rules,
    groups: exampleWorld.groups,
    lines: lines.filter((l) => l.id !== exampleIds.lines.ordinateur),
    overrides: [],
    accounts: exampleWorld.accounts,
  });
}

const logementOf = (view: ReturnType<typeof buildPlanView>) =>
  view.groups.find((g) => g.group.name === "Logement");

describe("buildPlanView", () => {
  it("décembre in a first month: 2 580, 1 997,65, 582,35 (plan.md § Data)", () => {
    const view = buildPlanView({ month: DEC, current: DEC, ctx: ctx() });
    expect(view.summary).toEqual({
      income: 258000,
      expenses: 199765,
      margin: 58235,
    });
    const totals = Object.fromEntries(
      view.groups.map((g) => [g.group.name, g.total]),
    );
    expect(totals).toMatchObject({
      Logement: 84800,
      Courses: 15500,
      Cadeaux: 12000,
      Épargne: 32917,
      Revenus: 258000,
      Prêts: 31100,
    });
  });

  it("lists the groups band by band, in the owner's order inside each band", () => {
    const view = buildPlanView({ month: DEC, current: DEC, ctx: ctx() });
    expect(view.groups.map((g) => g.group.name)).toEqual([
      "Revenus",
      "Logement",
      "Abonnements",
      "Prêts",
      "Courses",
      "Transport",
      "Sorties",
      "Santé",
      "Animaux",
      "Cadeaux",
      "Épargne",
    ]);
  });

  it("lists a last payment that a change of the account's day moved past the stored end", () => {
    const JAN = "2027-01" as MonthKey;
    const base = ctx();
    const own = {
      ...base,
      // 5 until décembre, then 2: décembre has no 3rd, janvier pays it.
      accounts: base.accounts.map((a) =>
        a.id === exampleIds.accounts.compteCourant
          ? { ...a, monthStart: [{ fromMonth: JAN, startDay: 2 }] }
          : a,
      ),
      lines: base.lines.map((l) =>
        l.id === exampleIds.lines.loyer
          ? {
              ...l,
              defaultAccountId: exampleIds.accounts.compteCourant,
              dueDay: 3,
              endMonth: DEC,
            }
          : l,
      ),
    };
    const rentIn = (month: MonthKey, on: PlanContext) =>
      logementOf(buildPlanView({ month, current: DEC, ctx: on }))?.rows.find(
        (r) => r.line.id === exampleIds.lines.loyer,
      )?.amount;
    expect(rentIn(DEC, own)).toBeUndefined();
    expect(rentIn(JAN, own)).toBe(78000);
    const steady = { ...own, accounts: base.accounts };
    expect(rentIn(DEC, steady)).toBe(78000);
    expect(rentIn(JAN, steady)).toBeUndefined();
  });

  it("keeps a yearly line not due this month in its group, counted nowhere (S3)", () => {
    const view = buildPlanView({ month: DEC, current: DEC, ctx: ctx() });
    const abonnements = view.groups.find((g) => g.group.name === "Abonnements");
    expect(
      abonnements?.rows.map((r) => [
        r.line.name,
        r.amount,
        r.occurs,
        r.notDue && [r.notDue.amount, r.notDue.dueMonth],
      ]),
    ).toEqual([
      ["Téléphone", 1599, true, null],
      ["Netflix", 1349, true, null],
      ["Stockage en ligne", 0, false, [2999, "2027-03"]],
    ]);
    expect(abonnements?.total).toBe(2948);
    // plan.md's wireframe: Transport, led by the not-due Assurance auto, then Carburant.
    const transport = view.groups.find((g) => g.group.name === "Transport");
    expect(
      transport?.rows.map((r) => [r.line.name, r.notDue?.dueMonth ?? null]),
    ).toEqual([
      ["Assurance auto", "2027-07"],
      ["Carburant", null],
    ]);
    expect(transport?.total).toBe(8000);
  });

  it("lists lines outside the month at 0 when asked (setup step 5)", () => {
    const all = buildPlanView({
      month: DEC,
      current: DEC,
      ctx: ctx(),
      showOffMonth: true,
    });
    const transport = all.groups.find((g) => g.group.name === "Transport");
    expect(
      transport?.rows.map((r) => [
        r.line.name,
        r.amount,
        r.occurs,
        r.notDue !== null,
      ]),
    ).toEqual([
      ["Assurance auto", 0, false, true],
      ["Carburant", 8000, true, false],
    ]);
  });

  it("the footer counts the lines of the first month to come alone", () => {
    const starts: Record<string, string> = {
      Sorties: "2027-05",
      Coiffeur: "2027-03",
    };
    const view = buildPlanView({
      month: "2027-01" as MonthKey,
      current: DEC,
      ctx: ctx(
        exampleWorld.lines.map((l) => ({
          ...l,
          startMonth: (starts[l.name] ?? l.startMonth) as MonthKey,
        })),
      ),
    });
    expect(view.notStarted).toEqual({ count: 1, month: "2027-03" });
  });

  it("hides lines that start later and counts them for the footer", () => {
    const later = exampleWorld.lines.map((l) =>
      l.name === "Sorties" || l.name === "Coiffeur"
        ? { ...l, startMonth: "2027-03" as MonthKey }
        : l,
    );
    const view = buildPlanView({
      month: "2027-01" as MonthKey,
      current: DEC,
      ctx: ctx(later),
    });
    expect(view.notStarted).toEqual({ count: 2, month: "2027-03" });
    const sorties = view.groups.find((g) => g.group.name === "Sorties");
    expect(sorties?.rows).toEqual([]);

    const shown = buildPlanView({
      month: "2027-01" as MonthKey,
      current: DEC,
      ctx: ctx(later),
      showNotStarted: true,
    });
    expect(
      shown.groups.find((g) => g.group.name === "Sorties")?.rows,
    ).toHaveLength(1);
  });

  it("drops lines that ended, and archived groups", () => {
    const view = buildPlanView({
      month: "2028-01" as MonthKey,
      current: DEC,
      ctx: ctx(),
    });
    const prets = view.groups.find((g) => g.group.name === "Prêts");
    expect(prets?.rows.map((r) => r.line.name)).toEqual(["Prêt auto"]);

    const archived = planContext({
      rules: exampleWorld.rules,
      groups: exampleWorld.groups.map((g) =>
        g.name === "Sorties"
          ? { ...g, archivedAt: "2026-12-01T10:00:00.000Z" }
          : g,
      ),
      lines: [],
      overrides: [],
      accounts: exampleWorld.accounts,
    });
    expect(
      buildPlanView({ month: DEC, current: DEC, ctx: archived }).groups.map(
        (g) => g.group.name,
      ),
    ).not.toContain("Sorties");
  });

  it("an archived group shows in its archive month, so the totals add up", () => {
    const at = "2026-12-08T10:00:00.000Z";
    const sorties = exampleWorld.groups.find((g) => g.name === "Sorties");
    const archived = planContext({
      rules: exampleWorld.rules,
      groups: exampleWorld.groups.map((g) =>
        g.id === sorties?.id ? { ...g, archivedAt: at } : g,
      ),
      lines: exampleWorld.lines.map((l) =>
        l.groupId === sorties?.id ? { ...l, archivedAt: at } : l,
      ),
      overrides: [],
      accounts: exampleWorld.accounts,
    });
    const dec = buildPlanView({ month: DEC, current: DEC, ctx: archived });
    const group = dec.groups.find((g) => g.group.id === sorties?.id);
    expect(group?.rows.length).toBeGreaterThan(0);
    expect(group?.rows.every((r) => r.archived)).toBe(true);
    const shown = dec.groups.reduce((sum, g) => sum + g.total, 0);
    const planned = planFor(DEC, archived).reduce(
      (sum, p) => sum + p.planned + p.carried,
      0,
    );
    expect(shown).toBe(planned);

    const jan = buildPlanView({
      month: "2027-01" as MonthKey,
      current: DEC,
      ctx: archived,
    });
    expect(jan.groups.map((g) => g.group.id)).not.toContain(sorties?.id);
  });

  it("an override shows the month's amount and the usual one", () => {
    const base = ctx();
    const withOverride: PlanContext = {
      ...base,
      overrides: [
        {
          id: exampleIds.settings,
          lineId: exampleIds.lines.loyer,
          month: "2027-01" as MonthKey,
          amount: 0,
          createdAt: "2026-12-08T10:00:00.000Z",
          updatedAt: "2026-12-08T10:00:00.000Z",
        },
      ],
    };
    const jan = buildPlanView({
      month: "2027-01" as MonthKey,
      current: DEC,
      ctx: withOverride,
    });
    const loyer = logementOf(jan)?.rows[0];
    expect([loyer?.line.name, loyer?.amount, loyer?.override]).toEqual([
      "Loyer",
      0,
      0,
    ]);
  });

  it("an archived line still shows in its archive month, marked", () => {
    const archivedLoyer = exampleWorld.lines.map((l) =>
      l.name === "Loyer" ? { ...l, archivedAt: "2026-12-08T10:00:00.000Z" } : l,
    );
    const dec = buildPlanView({
      month: DEC,
      current: DEC,
      ctx: ctx(archivedLoyer),
    });
    const row = logementOf(dec)?.rows.find((r) => r.line.name === "Loyer");
    expect([row?.amount, row?.archived]).toEqual([78000, true]);
    const jan = buildPlanView({
      month: "2027-01" as MonthKey,
      current: DEC,
      ctx: ctx(archivedLoyer),
    });
    expect(logementOf(jan)?.rows.map((r) => r.line.name)).toEqual([
      "Électricité",
    ]);
  });
});

describe("buildPlanView's bands (plan.md § Android layout notes, P2)", () => {
  const seeded = (): PlanContext => ({
    ...ctx(),
    carried: exampleWorld.carried,
  });

  it("décembre: Revenus, Dépenses à date fixe, Dépenses au fil du mois, Épargne (AP-06), adding up to the receipt", () => {
    const view = buildPlanView({ month: DEC, current: DEC, ctx: seeded() });
    expect(view.summary).toEqual({
      income: 258000,
      expenses: 202765,
      margin: 55235,
    });
    expect(
      view.bands.map((b) => [
        b.kind,
        b.subtotal,
        b.groups.map((g) => g.group.name),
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
    const [income, ...expenses] = view.bands;
    expect(income?.subtotal).toBe(view.summary.income);
    expect(expenses.reduce((sum, b) => sum + b.subtotal, 0)).toBe(
      view.summary.expenses,
    );
  });

  it("5 of the 11 groups are one row in décembre", () => {
    const view = buildPlanView({ month: DEC, current: DEC, ctx: seeded() });
    expect(
      view.groups.filter((g) => g.rows.length === 1).map((g) => g.group.name),
    ).toEqual(["Courses", "Sorties", "Santé", "Animaux", "Cadeaux"]);
    const cadeaux = view.groups.find((g) => g.group.name === "Cadeaux");
    expect([cadeaux?.total, cadeaux?.rows[0]?.carried]).toEqual([15000, 3000]);
  });

  it("a closed month's bands take the snapshot's planned totals", () => {
    const NOV = "2026-11" as MonthKey;
    const close = exampleWorld.closes.find((c) => c.month === NOV);
    if (!close) throw new Error("no novembre close");
    const view = buildPlanView({ month: NOV, current: DEC, ctx: ctx(), close });
    const p = close.snapshot.planned;
    expect(view.bands.map((b) => [b.kind, b.subtotal])).toEqual([
      ["income", p.income],
      ["bill", p.bills],
      ["spending", p.spending],
      ["savings", p.savings],
    ]);
    expect(view.groups.map((g) => g.group.id)).toEqual(
      view.bands.flatMap((b) => b.groups.map((g) => g.group.id)),
    );
  });
});

describe("buildPlanView on a closed month (plan.md § States, Closed month selected)", () => {
  const NOV = "2026-11" as MonthKey;
  const stored = exampleWorld.closes.find((c) => c.month === NOV);
  if (!stored) throw new Error("no novembre close");
  // The plan changed since the close: Cadeaux planned differently, Coiffeur
  // not in the snapshot, other planned totals.
  const close = {
    ...stored,
    snapshot: {
      ...stored.snapshot,
      planned: { income: 100000, bills: 20000, savings: 10000, spending: 5000 },
      lines: stored.snapshot.lines
        .filter((l) => l.lineId !== exampleIds.lines.coiffeur)
        .map((l) =>
          l.lineId === exampleIds.lines.cadeaux ? { ...l, planned: 99900 } : l,
        ),
    },
  } as typeof stored;

  it("lines show the snapshot's planned amounts; the summary is the snapshot's plan", () => {
    const view = buildPlanView({ month: NOV, current: DEC, ctx: ctx(), close });
    const rows = view.groups.flatMap((g) => g.rows);
    expect(
      rows.find((r) => r.line.id === exampleIds.lines.cadeaux)?.amount,
    ).toBe(99900);
    expect(rows.some((r) => r.line.id === exampleIds.lines.coiffeur)).toBe(
      false,
    );
    const p = close.snapshot.planned;
    expect(view.summary).toEqual({
      income: p.income,
      expenses: p.bills + p.savings + p.spending,
      margin: p.income - p.bills - p.savings - p.spending,
    });
  });

  it("a line the snapshot doesn't have doesn't show", () => {
    const listed = new Set(close.snapshot.lines.map((l) => l.lineId));
    const view = buildPlanView({ month: NOV, current: DEC, ctx: ctx(), close });
    const rows = view.groups.flatMap((g) => g.rows);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => listed.has(r.line.id))).toBe(true);
    expect(view.notStarted).toBeNull();
  });

  it("a closed month's rollover row says what it carried in: dont 30 € reportés de novembre", () => {
    // Décembre closed in its turn: Cadeaux carried 30 € in from novembre
    // (the example world's rollover entry), beside the late change's −12 €.
    const JAN = "2027-01" as MonthKey;
    // Its snapshot plans Cadeaux at 150 € (a spending line's planned
    // includes the carry in, as closePreview stores it).
    const decClose = {
      ...stored,
      month: DEC,
      snapshot: {
        ...stored.snapshot,
        lines: stored.snapshot.lines.map((l) =>
          l.lineId === exampleIds.lines.cadeaux ? { ...l, planned: 15000 } : l,
        ),
      },
    } as typeof stored;
    const view = buildPlanView({
      month: DEC,
      current: JAN,
      ctx: { ...ctx(), carried: exampleWorld.carried },
      close: decClose,
    });
    const cadeaux = view.groups
      .flatMap((g) => g.rows)
      .find((r) => r.line.id === exampleIds.lines.cadeaux);
    expect(cadeaux?.carried).toBe(3000);
    if (!cadeaux) throw new Error("no Cadeaux row");
    const { meta, label } = rowText(cadeaux, { month: DEC, current: JAN });
    const plain = (t: string) => t.replace(/[\u00a0\u202f]/g, " ");
    // The row's `redo` marker, and its spoken label (plan.md § Data).
    expect(meta.icons).toContain("redo");
    // Seen from janvier 2027, the months carry their year.
    expect(plain(label)).toBe(
      "Cadeaux, 150 euros prévus en décembre 2026, dont 30 reportés de novembre 2026.",
    );
  });
});
