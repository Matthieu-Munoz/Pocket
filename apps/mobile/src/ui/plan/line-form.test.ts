import type { Id, Line, MonthKey } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import {
  emptyLineForm,
  formChanged,
  type LineForm,
  lineFormFromLine,
  monthOptions,
  overrideMonthOptions,
  targetMonthOptions,
  validateLineForm,
  withDisabled,
  yearlyAnchor,
} from "./line-form";

describe("withDisabled (after wave 3a: every field off while a save runs)", () => {
  const options = [
    { value: "bill", label: "Charge" },
    { value: "income", label: "Revenu", disabled: true },
  ];
  it("turns every option off while read only", () => {
    expect(withDisabled(options, true).map((o) => o.disabled)).toEqual([
      true,
      true,
    ]);
  });
  it("leaves the options as they were otherwise", () => {
    expect(withDisabled(options, false)).toBe(options);
  });
});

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
      frequency: "Seule une dépense courante peut se prévoir par semaine",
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

  it("formChanged ignores a value typed back to the original", () => {
    const start = lineFormFromLine(byName("Loyer"));
    expect(formChanged(start, { ...start })).toBe(false);
    expect(formChanged(start, { ...start, name: "Loyer " })).toBe(true);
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
