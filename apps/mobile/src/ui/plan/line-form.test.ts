import {
  formWithKind,
  formWithType,
  type Id,
  type Line,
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
  LINE_FIELD_ORDER,
  type LineForm,
  lineBody,
  lineFormFromLine,
  loanEndMonthOptions,
  monthOptions,
  potLineForm,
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
        // No icon of its own is the group's (D14.6): sent as null.
        icon: line.icon ?? null,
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

  it("_Sans date fixe_: sent when on, and once more when turned off", () => {
    const saved: Line = {
      ...byName("Courses"),
      frequency: "once",
      weekDay: null,
      rollover: false,
      anchorMonth: DEC,
      startMonth: DEC,
    };
    const start = lineFormFromLine(saved);
    expect("undated" in lineBody(start)).toBe(false);
    // One choice for a saved _Une seule fois_: its rhythm stays.
    const on = formWithType(start, "undated", null, { isNew: false });
    expect(lineBody(on)).toMatchObject({ undated: true, frequency: "once" });
    expect(formChanged(start, on)).toBe(true);

    const stored = lineFormFromLine({ ...saved, undated: true });
    expect(stored.undated).toBe(true);
    const off = formWithType(stored, "spending", null, { isNew: false });
    expect(lineBody(off).undated).toBe(false);
    expect(formChanged(stored, off)).toBe(true);
    expect(
      formChanged(stored, formWithType(off, "undated", null, { isNew: false })),
    ).toBe(false);
    // _Dupliquer_ keeps the type, and has nothing stored to turn off.
    const copy = duplicateLineForm({ ...saved, undated: true }, DEC);
    expect(lineBody(copy).undated).toBe(true);
    expect(
      "undated" in
        lineBody(formWithType(copy, "bill", null, { isNew: true })),
    ).toBe(false);
  });

  it("formChanged ignores a value typed back to the original", () => {
    const start = lineFormFromLine(byName("Loyer"));
    expect(formChanged(start, { ...start })).toBe(false);
    expect(formChanged(start, { ...start, name: "Loyer " })).toBe(true);
  });
});

describe("a line's own icon (D14.6, plan.md § Line editor)", () => {
  it("a new line has none: it shows its group's", () => {
    expect(
      emptyLineForm({ groupId: G.logement, kind: "bill", startMonth: DEC })
        .icon,
    ).toBe(null);
  });

  it("lineFormFromLine copies the stored icon, and its absence", () => {
    const loyer = byName("Loyer");
    expect(lineFormFromLine({ ...loyer, icon: "bolt" }).icon).toBe("bolt");
    expect(lineFormFromLine({ ...loyer, icon: null }).icon).toBe(null);
    const { icon: _icon, ...old } = loyer;
    expect(lineFormFromLine(old as Line).icon).toBe(null);
  });

  it("lineBody sends it, null for the group's; a change is a change", () => {
    const start = lineFormFromLine(byName("Loyer"));
    expect(lineBody({ ...start, icon: "bolt" }).icon).toBe("bolt");
    expect(lineBody(start).icon).toBe(null);
    expect(formChanged(start, { ...start, icon: "bolt" })).toBe(true);
    const own = { ...start, icon: "bolt" };
    expect(formChanged(own, { ...own, icon: null })).toBe(true);
  });
});

describe("a weekly line's day (plan.md § Fields by kind, _Jour_)", () => {
  const courses = byName("Courses");
  const weekly = (patch: Partial<LineForm>): LineForm => ({
    ...lineFormFromLine(courses),
    ...patch,
  });

  it("an empty form has no day", () => {
    expect(
      emptyLineForm({ groupId: G.courses, kind: "spending", startMonth: DEC })
        .weekDay,
    ).toBeNull();
  });

  it("lineFormFromLine copies the stored day, and its absence", () => {
    expect(lineFormFromLine(courses).weekDay).toBeNull();
    expect(lineFormFromLine({ ...courses, weekDay: 3 }).weekDay).toBe(3);
  });

  it("lineBody sends the day of a weekly line", () => {
    expect(lineBody(weekly({ weekDay: 3 }))).toMatchObject({
      frequency: "weekly",
      weekDay: 3,
    });
    expect(lineBody(weekly({ weekDay: null })).weekDay).toBeNull();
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
      expect(lineBody(draft({ frequency, weekDay: 3 })).weekDay).toBeNull();
    }
  });

  it("a form switched from weekly with a day to monthly sends null, and saves", () => {
    const result = validateLineForm(
      weekly({ weekDay: 3, frequency: "monthly" }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.body).toMatchObject({ frequency: "monthly", weekDay: null });
  });

  it("a day the schema refuses lands in _Jour_'s own error slot (wave 5d)", () => {
    const result = validateLineForm(weekly({ weekDay: 9 }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.weekDay).toBeTruthy();
    expect(result.first).toBe("weekDay");
  });

  it("a weekly line on Wednesdays validates with its day", () => {
    const result = validateLineForm(weekly({ weekDay: 3 }));
    expect(result.ok && result.body.weekDay).toBe(3);
  });

  it("choosing a day is a change; a day on a monthly form isn't", () => {
    const start = lineFormFromLine(courses);
    expect(formChanged(start, { ...start, weekDay: 3 })).toBe(true);
    const monthly = draft({});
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

describe("the field order follows what's edited (plan.md § Line editor, audit P11)", () => {
  it("an existing line starts with Montant and Fréquence, a new one with Nom and Groupe", () => {
    expect(LINE_FIELD_ORDER.existing).toEqual([
      "amount",
      "frequency",
      "weekDay",
      "anchorMonth",
      "dueDay",
      "name",
      "groupId",
      "potId",
      "endMonth",
    ]);
    expect(LINE_FIELD_ORDER.new).toEqual([
      "name",
      "groupId",
      "amount",
      "frequency",
      "weekDay",
      "anchorMonth",
      "dueDay",
      "potId",
      "endMonth",
    ]);
  });

  it("the first field to fix is the first in that order", () => {
    const wrong = draft({ name: "", amount: null });
    const existing = validateLineForm(wrong, "existing");
    const fresh = validateLineForm(wrong, "new");
    expect(existing.ok ? null : existing.first).toBe("amount");
    expect(fresh.ok ? null : fresh.first).toBe("name");
  });
});
it("opens Mettre de côté for the selected pot without creating or pricing a line", () => {
  const form = potLineForm(
    exampleWorld,
    exampleIds.pots.voyage,
    DEC,
    exampleIds.accounts.compteCourant,
  );
  expect(form).toMatchObject({
    kind: "savings",
    groupId: G.epargne,
    name: "Voyage",
    potId: exampleIds.pots.voyage,
    defaultAccountId: exampleIds.accounts.compteCourant,
    frequency: "monthly",
    amount: null,
    startMonth: DEC,
    subscription: false,
  });
  expect(potLineForm(exampleWorld, "stale", DEC, null)).toBeNull();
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
