import {
  formWithKind,
  formWithType,
  type Id,
  type Line,
  lineTypeOf,
  type MonthKey,
  startingKind,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  duplicateLineForm,
  emptyLineForm,
  formChanged,
  formWithFrequency,
  type LineForm,
  lineBody,
  lineFormFromLine,
  lineMonthOptions,
  loanEndMonthOptions,
  monthOptions,
  overrideMonthOptions,
  targetMonthOptions,
  validateLineForm,
  yearlyAnchor,
} from "./line-form";

const DEC = "2026-12" as MonthKey;
const G = exampleIds.groups;
const byName = (name: string): Line => {
  const line = exampleWorld.lines.find((l) => l.name === name);
  if (!line) throw new Error(`No line ${name}`);
  return line;
};

const draft = (patch: Partial<LineForm>): LineForm => ({
  ...emptyLineForm({ groupId: G.logement, kind: "bill", startMonth: DEC }),
  name: "Loyer",
  amount: 78000,
  dueDay: "5",
  ...patch,
});

describe("emptyLineForm", () => {
  it("starts monthly from the given month, automatic only for bills", () => {
    const bill = emptyLineForm({
      groupId: G.logement,
      kind: "bill",
      startMonth: DEC,
    });
    expect(bill).toMatchObject({
      name: "",
      kind: "bill",
      amount: null,
      frequency: "monthly",
      dueDay: "",
      startMonth: DEC,
      endMonth: null,
      automatic: true,
    });
    expect(
      emptyLineForm({ groupId: G.revenus, kind: "income", startMonth: DEC })
        .automatic,
    ).toBe(false);
    expect(bill.subscription).toBe(false);
  });

  it("a new line in Abonnements starts à date fixe, _Abonnement_ on", () => {
    expect(
      emptyLineForm({
        groupId: G.abonnements,
        ...startingKind({ name: "Abonnements" }),
        startMonth: DEC,
      }),
    ).toMatchObject({ kind: "bill", subscription: true, automatic: true });
  });
});

describe("validateLineForm", () => {
  it("builds the create body; fields the kind doesn't use are cleared", () => {
    const result = validateLineForm(
      draft({ kind: "spending", rollover: true, subscription: true }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.body).toMatchObject({
      name: "Loyer",
      kind: "spending",
      amount: 78000,
      frequency: "monthly",
      anchorMonth: null,
      dueDay: null,
      automatic: false,
      subscription: false,
      rollover: true,
      startMonth: DEC,
    });
  });

  it("the messages come from the shared schema, on their field", () => {
    const result = validateLineForm(
      draft({ name: " ", amount: null, frequency: "weekly", dueDay: "" }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual({
      name: "Donne un nom à cette ligne",
      amount: "Indique un montant",
      frequency: "Seule une dépense au fil du mois peut se prévoir par semaine",
      dueDay: "Choisis un jour entre 1 et 31",
    });
  });

  it("a day out of range, a savings line without pot, an end before the start", () => {
    const result = validateLineForm(
      draft({
        kind: "savings",
        dueDay: "32",
        potId: null,
        endMonth: "2026-10" as MonthKey,
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual({
      dueDay: "Choisis un jour entre 1 et 31",
      potId: "Choisis la poche",
      endMonth: "La fin doit être après le début",
    });
  });

  it("keeps the amount field's own message (too many decimals)", () => {
    const result = validateLineForm(
      draft({
        amount: null,
        amountError: "Deux chiffres après la virgule au maximum",
      }),
    );
    expect(!result.ok && result.errors.amount).toBe(
      "Deux chiffres après la virgule au maximum",
    );
  });

  it("yearly: the month of the year becomes the next such month from the start", () => {
    const result = validateLineForm(
      draft({ frequency: "yearly", yearMonth: 7, dueDay: "30" }),
    );
    expect(result.ok && result.body.anchorMonth).toBe("2027-07");
    expect(yearlyAnchor(DEC, 12)).toBe("2026-12");
    expect(yearlyAnchor(DEC, 3)).toBe("2027-03");
  });

  it("once: the month is the start and the anchor", () => {
    const result = validateLineForm(
      draft({ frequency: "once", onceMonth: "2027-09" as MonthKey }),
    );
    expect(
      result.ok && [result.body.anchorMonth, result.body.startMonth],
    ).toEqual(["2027-09", "2027-09"]);
  });
});

describe("lineFormFromLine", () => {
  it("round-trips a stored line", () => {
    for (const name of [
      "Assurance auto",
      "Courses",
      "Voyage",
      "Prêt auto",
      "Salaire",
    ]) {
      const line = byName(name);
      const result = validateLineForm(lineFormFromLine(line));
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      const { id: _id, ...body } = result.body as typeof result.body & {
        id?: Id;
      };
      expect(body).toMatchObject({
        name: line.name,
        kind: line.kind,
        amount: line.amount,
        frequency: line.frequency,
        dueDay: line.dueDay,
        endMonth: line.endMonth,
        potId: line.potId,
        paidFromPotId: line.paidFromPotId,
        loanAccountId: line.loanAccountId,
        defaultAccountId: line.defaultAccountId,
      });
    }
    const yearly = lineFormFromLine(byName("Assurance auto"));
    expect(yearly.yearMonth).toBe(7);
  });

  // One _Dépense_ converts no line (owner round 3): opening and saving any
  // line of the example world changes nothing the line stores.
  it("round-trips every line of the example world, field by field", () => {
    for (const line of exampleWorld.lines) {
      const body = lineBody(lineFormFromLine(line));
      // A monthly or weekly line has no anchor of its own: the fixture's is
      // its start month, which no calculation reads.
      const anchored = !["monthly", "weekly"].includes(line.frequency);
      const stored: Record<string, unknown> = {
        ...line,
        anchorMonth: anchored ? line.anchorMonth : null,
        // No icon stored reads as the group's (D14.6).
        icon: line.icon ?? null,
        // Not one: the command leaves the flag out.
        undated: line.undated ?? false,
      };
      expect(body, line.name).toEqual(
        Object.fromEntries(Object.keys(body).map((k) => [k, stored[k]])),
      );
    }
  });

  it("à date fixe and back keeps the amount, the name and the day typed", () => {
    const loyer = lineFormFromLine(byName("Loyer"));
    const typed = {
      ...loyer,
      name: "Loyer et box",
      amount: 81000,
      dueDay: "7",
    };
    const flowing = formWithKind(typed, "spending", null);
    expect(lineBody(flowing)).toMatchObject({
      kind: "spending",
      name: "Loyer et box",
      amount: 81000,
      dueDay: null,
    });
    expect(lineBody(formWithKind(flowing, "bill", null))).toEqual(
      lineBody(typed),
    );
    const courses = lineFormFromLine({ ...byName("Courses"), weekDay: 3 });
    const back = formWithKind(
      formWithKind(courses, "bill", null),
      "spending",
      null,
    );
    expect(formChanged(courses, back)).toBe(false);
  });

  it("a line's own icon (D14.6): null is its group's, and the body carries it", () => {
    const courses = byName("Courses");
    const { icon: _, ...old } = courses;
    expect(lineFormFromLine(old as Line).icon).toBeNull();
    expect(lineFormFromLine({ ...courses, icon: null }).icon).toBeNull();
    const own = lineFormFromLine({ ...courses, icon: "bakery_dining" });
    expect(own.icon).toBe("bakery_dining");
    expect(lineBody(own).icon).toBe("bakery_dining");
    expect(lineBody(lineFormFromLine(old as Line)).icon).toBeNull();
    const start = lineFormFromLine(courses);
    expect(formChanged(start, { ...start, icon: "bakery_dining" })).toBe(true);
    expect(
      emptyLineForm({ groupId: G.logement, kind: "spending", startMonth: DEC })
        .icon,
    ).toBeNull();
  });

  it("formChanged ignores a value typed back to the original", () => {
    const start = lineFormFromLine(byName("Loyer"));
    expect(formChanged(start, { ...start })).toBe(false);
    expect(formChanged(start, { ...start, name: "Loyer " })).toBe(true);
  });
});

describe("a weekly line's day (owner round, Task WW1)", () => {
  const courses = byName("Courses");
  const weekly = (patch: Partial<LineForm>): LineForm =>
    draft({
      name: "Courses",
      kind: "spending",
      amount: 3500,
      frequency: "weekly",
      dueDay: "",
      ...patch,
    });

  it("a new line has no day", () => {
    expect(
      emptyLineForm({ groupId: G.courses, kind: "spending", startMonth: DEC })
        .weekDay,
    ).toBeNull();
  });

  it("lineFormFromLine copies the stored day, and no day as null", () => {
    expect(lineFormFromLine({ ...courses, weekDay: 3 }).weekDay).toBe(3);
    expect(lineFormFromLine(courses).weekDay).toBeNull();
  });

  it("lineBody sends the day for a weekly line", () => {
    expect(lineBody(weekly({ weekDay: 3 })).weekDay).toBe(3);
    expect(lineBody(weekly({ weekDay: null })).weekDay).toBeNull();
    const result = validateLineForm(weekly({ weekDay: 3 }));
    expect(result.ok && result.body.weekDay).toBe(3);
  });

  it("lineBody sends null for any other frequency", () => {
    for (const frequency of [
      "monthly",
      "every2",
      "every3",
      "every6",
      "yearly",
      "once",
    ] as const) {
      expect(lineBody(weekly({ frequency, weekDay: 3 })).weekDay).toBeNull();
    }
  });

  it("a form switched from weekly with a day to monthly sends null and is valid", () => {
    const start = lineFormFromLine({ ...courses, weekDay: 3 });
    const now: LineForm = { ...start, frequency: "monthly" };
    const result = validateLineForm(now);
    expect(result.ok).toBe(true);
    expect(result.ok && result.body.weekDay).toBeNull();
  });

  it("formChanged sees a change of day, not a day kept behind another frequency", () => {
    const start = lineFormFromLine(courses);
    expect(formChanged(start, { ...start, weekDay: 3 })).toBe(true);
    const monthly = { ...start, frequency: "monthly" as const };
    expect(formChanged(monthly, { ...monthly, weekDay: 3 })).toBe(false);
  });
});

describe("monthOptions", () => {
  it("labels months in French, capitalised, the year always shown", () => {
    const options = monthOptions("2026-12" as MonthKey, 1, 2);
    expect(options).toEqual([
      { value: "2026-11", label: "Novembre 2026" },
      { value: "2026-12", label: "Décembre 2026" },
      { value: "2027-01", label: "Janvier 2027" },
      { value: "2027-02", label: "Février 2027" },
    ]);
  });
});

describe("loanEndMonthOptions (a loan's _Jusqu’à_: setup and Comptes)", () => {
  it("offers 30 years from this month: décembre 2026 to décembre 2056, 361 months", () => {
    const options = loanEndMonthOptions(DEC);
    expect(options).toHaveLength(361);
    expect(options[0]).toEqual({ value: "2026-12", label: "Décembre 2026" });
    expect(options.at(-1)).toEqual({
      value: "2056-12",
      label: "Décembre 2056",
    });
    // A mortgage until décembre 2040 is among them.
    expect(options.some((o) => o.value === "2040-12")).toBe(true);
  });
});

describe("month pickers don't depend on the day they open (review: E2E run date)", () => {
  const values = (options: { value: MonthKey }[]) =>
    options.map((o) => o.value);

  it("_Changer pour un mois_ offers past open months too, in order", () => {
    // Opened in juin 2027 for a line viewed in février 2027.
    const options = values(
      overrideMonthOptions("2027-06" as MonthKey, "2027-02" as MonthKey),
    );
    expect(options).toContain("2027-01");
    expect(options).toContain("2027-02");
    expect(options).toContain("2028-06");
    expect(options).toEqual([...options].sort());
    expect(new Set(options).size).toBe(options.length);
  });

  it("_Changer pour un mois_ keeps a far month it was opened on", () => {
    const options = values(
      overrideMonthOptions("2026-12" as MonthKey, "2031-05" as MonthKey),
    );
    expect(options).toContain("2031-05");
    expect(options).toEqual([...options].sort());
  });

  it("a pot's target month keeps its stored month once that month has passed", () => {
    // Voyage targets juin 2027; setup resumed in septembre 2027.
    const options = values(
      targetMonthOptions("2027-09" as MonthKey, "2027-06" as MonthKey),
    );
    expect(options[0]).toBe("2027-06");
    expect(options[1]).toBe("2027-09");
    expect(values(targetMonthOptions("2027-09" as MonthKey, null))[0]).toBe(
      "2027-09",
    );
  });
});

// Wave 5d (plan-week nit): the day doesn't outlive the weekly frequency.
describe("formWithFrequency", () => {
  const weekly: LineForm = {
    ...emptyLineForm({
      groupId: G.logement,
      kind: "spending",
      startMonth: DEC,
    }),
    frequency: "weekly",
    weekDay: 3,
  };
  it("clears the day when leaving weekly", () => {
    const monthly = formWithFrequency(weekly, "monthly");
    expect(monthly.frequency).toBe("monthly");
    expect(monthly.weekDay).toBeNull();
    // Back to weekly: Pas de jour fixe, nothing remembered.
    expect(formWithFrequency(monthly, "weekly").weekDay).toBeNull();
  });
  it("keeps the day while weekly stays", () => {
    expect(formWithFrequency(weekly, "weekly").weekDay).toBe(3);
  });
});

describe("lineMonthOptions (PL-47: a loan's real end can be entered)", () => {
  const reach = (form: LineForm) =>
    lineMonthOptions(DEC, form).map((o) => o.value);

  it("goes two years back and ten ahead, thirty for a loan's payment", () => {
    const months = reach(draft({}));
    expect(months[0]).toBe("2024-12");
    expect(months.at(-1)).toBe("2036-12");
    expect(reach(draft({ loanAccountId: "loan" })).at(-1)).toBe("2056-12");
  });

  it("reaches a stored month outside", () => {
    const months = reach(
      draft({
        startMonth: "2020-03" as MonthKey,
        endMonth: "2040-01" as MonthKey,
      }),
    );
    expect(months[0]).toBe("2020-03");
    expect(months.at(-1)).toBe("2040-01");
  });
});

describe("duplicateLineForm (Dupliquer)", () => {
  it("copies the line from the month shown, and drops an end already past", () => {
    const loyer = { ...byName("Loyer"), endMonth: "2026-06" as MonthKey };
    expect(duplicateLineForm(loyer, DEC)).toMatchObject({
      name: "Loyer",
      amount: loyer.amount,
      dueDay: String(loyer.dueDay),
      groupId: loyer.groupId,
      startMonth: DEC,
      endMonth: null,
    });
    const later = { ...loyer, endMonth: "2027-06" as MonthKey };
    expect(duplicateLineForm(later, DEC).endMonth).toBe("2027-06");
  });

  it("keeps the rhythm of a line every three months", () => {
    const quarterly = {
      ...byName("Loyer"),
      frequency: "every3" as const,
      anchorMonth: "2026-01" as MonthKey,
    };
    expect(duplicateLineForm(quarterly, DEC).firstMonth).toBe("2027-01");
  });

  it("is no second payment of the same loan or purchase", () => {
    const loan = {
      ...byName("Loyer"),
      loanAccountId: "loan" as Id,
      instalmentTotal: 120000,
      instalmentCount: 4,
    };
    expect(duplicateLineForm(loan, DEC)).toMatchObject({
      loanAccountId: null,
      instalmentTotal: null,
      instalmentCount: null,
    });
  });
});

describe("sans date fixe", () => {
  const JAN = "2027-01" as MonthKey;
  const barbier = (patch: Partial<LineForm> = {}): LineForm => ({
    ...emptyLineForm({
      groupId: G.logement,
      kind: "spending",
      undated: true,
      startMonth: JAN,
    }),
    name: "Barbier",
    amount: 2500,
    ...patch,
  });

  it("a new one is Une seule fois, in the month shown", () => {
    const form = barbier();
    expect(lineTypeOf(form)).toBe("undated");
    expect(form.frequency).toBe("once");
    const result = validateLineForm(form);
    expect(result.ok && result.body).toMatchObject({
      kind: "spending",
      undated: true,
      frequency: "once",
      startMonth: JAN,
      amount: 2500,
      dueDay: null,
      rollover: false,
      automatic: false,
    });
  });

  it("a saved Une seule fois envelope becomes one in one choice", () => {
    const saved = {
      ...byName("Courses"),
      frequency: "once",
      anchorMonth: DEC,
    } as Line;
    const start = lineFormFromLine(saved);
    expect(lineTypeOf(start)).toBe("spending");
    const next = formWithType(start, "undated", null, { isNew: false });
    expect(formChanged(start, next)).toBe(true);
    expect(lineBody(next)).toMatchObject({ undated: true, frequency: "once" });
  });

  it("changed back, it no longer is one", () => {
    const saved = {
      ...byName("Courses"),
      frequency: "once",
      anchorMonth: DEC,
      undated: true,
    } as Line;
    const start = lineFormFromLine(saved);
    expect(start.undated).toBe(true);
    const back = formWithType(start, "spending", null, { isNew: false });
    expect(lineBody(back).undated).toBe(false);
    const bill = formWithType(start, "bill", null, { isNew: false });
    expect(lineBody(bill)).toMatchObject({ kind: "bill", undated: false });
  });
});
