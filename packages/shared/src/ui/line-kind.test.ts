import { describe, expect, it } from "vitest";
import {
  EXPENSE_TIMINGS,
  formWithKind,
  genreOfKind,
  kindOfGenre,
  kindOfTiming,
  LINE_GENRES,
  LINE_KIND_LABELS,
  startingKind,
  TIMING_LEGEND,
  timingOfKind,
} from "./line-kind";

const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("startingKind (a new line's Genre, pre-set from its group)", () => {
  const of = (name: string) => startingKind({ name });

  it("Revenus → income, Épargne → savings", () => {
    expect(of("Revenus")).toEqual({ kind: "income", subscription: false });
    expect(of("Épargne")).toEqual({ kind: "savings", subscription: false });
  });

  it("Abonnements → à date fixe, _Abonnement_ on", () => {
    expect(of("Abonnements")).toEqual({ kind: "bill", subscription: true });
  });

  it("Logement → à date fixe", () => {
    expect(of("Logement")).toEqual({ kind: "bill", subscription: false });
  });

  it("anything else → au fil du mois", () => {
    for (const name of ["Courses", "Transport", "Logement et travaux", "", "X"])
      expect(of(name)).toEqual({ kind: "spending", subscription: false });
  });

  it("reads the name whatever its case, accents and spaces", () => {
    expect(of(" epargne ").kind).toBe("savings");
    expect(of("ABONNEMENTS").subscription).toBe(true);
  });
});

describe("one _Dépense_: _Genre_, then _Quand ?_", () => {
  it("_Genre_ offers Revenu, Dépense, Épargne", () => {
    expect(LINE_GENRES).toEqual([
      { value: "income", label: "Revenu" },
      { value: "expense", label: "Dépense" },
      { value: "savings", label: "Épargne" },
    ]);
  });

  it("_Quand ?_ offers the spec's two options with their helpers", () => {
    expect(plain(TIMING_LEGEND)).toBe("Quand ?");
    expect(
      EXPENSE_TIMINGS.map((t) => [t.value, t.label, plain(t.description)]),
    ).toEqual([
      [
        "fixed",
        "À date fixe",
        "Loyer, abonnements : retiré du reste à dépenser dès le début du mois.",
      ],
      [
        "flowing",
        "Au fil du mois",
        "Courses, essence : retiré quand tu dépenses.",
      ],
    ]);
  });

  it("the stored kinds stay bill and spending", () => {
    expect(kindOfTiming("fixed")).toBe("bill");
    expect(kindOfTiming("flowing")).toBe("spending");
    for (const kind of ["income", "bill", "spending", "savings"] as const) {
      const genre = genreOfKind(kind);
      const timing = timingOfKind(kind);
      expect(timing ? kindOfTiming(timing) : genre).toBe(kind);
    }
    expect(timingOfKind("income")).toBeNull();
    expect(timingOfKind("savings")).toBeNull();
  });

  it("an existing line's one row names the kind in full", () => {
    expect(LINE_KIND_LABELS).toEqual({
      income: "Revenu",
      bill: "Dépense à date fixe",
      spending: "Dépense au fil du mois",
      savings: "Épargne",
    });
  });
});

describe("formWithKind (compatible values stay)", () => {
  type Form = Parameters<typeof formWithKind>[0] & {
    name: string;
    dueDay: string;
  };
  const form = (patch: Partial<Form>): Form => ({
    name: "Courses",
    dueDay: "",
    kind: "spending",
    frequency: "monthly",
    weekDay: null,
    automatic: false,
    potId: null,
    ...patch,
  });
  const through = (start: Form, ...kinds: Form["kind"][]) =>
    kinds.reduce((f, kind) => formWithKind(f, kind, null), start);

  it("à date fixe turns _Automatique_ on and drops the week; nothing else moves", () => {
    const bill = formWithKind(
      form({ frequency: "weekly", weekDay: 3, dueDay: "5" }),
      "bill",
      null,
    );
    expect(bill).toMatchObject({
      name: "Courses",
      dueDay: "5",
      kind: "bill",
      frequency: "monthly",
      weekDay: null,
      automatic: true,
    });
  });

  it("there and back gives the week and its day back", () => {
    const start = form({ frequency: "weekly", weekDay: 3 });
    expect(through(start, "bill", "spending")).toMatchObject(start);
    // A frequency picked in between is the person's choice: it stays.
    const yearly = {
      ...formWithKind(start, "bill", null),
      frequency: "yearly" as const,
    };
    expect(formWithKind(yearly, "spending", null)).toMatchObject({
      frequency: "yearly",
      weekDay: null,
    });
  });

  it("there and back gives _Automatique_ back, as it was", () => {
    // Électricité: à date fixe, not automatic.
    const start = form({ kind: "bill", automatic: false, dueDay: "10" });
    expect(through(start, "spending", "bill")).toMatchObject(start);
  });

  it("between dated kinds _Automatique_ stays; income and savings start off", () => {
    // Through every other answer: still off.
    const off = form({ kind: "bill", automatic: false });
    for (const detour of ["income", "savings"] as const)
      expect(
        through(off, "spending", detour, "spending", "bill").automatic,
      ).toBe(false);
    const bill = form({ kind: "bill", automatic: true });
    expect(formWithKind(bill, "income", null).automatic).toBe(true);
    expect(through(bill, "spending", "income").automatic).toBe(false);
  });

  it("_Épargne_ picks the first pot when none is chosen", () => {
    expect(formWithKind(form({}), "savings", "p1").potId).toBe("p1");
    expect(formWithKind(form({ potId: "p2" }), "savings", "p1").potId).toBe(
      "p2",
    );
  });

  it("back to _Dépense_ from another genre: the timing it had, else au fil du mois", () => {
    const loyer = form({ kind: "bill" });
    expect(kindOfGenre("expense", loyer)).toBe("bill");
    expect(kindOfGenre("expense", through(loyer, "income"))).toBe("bill");
    expect(kindOfGenre("expense", through(loyer, "income", "savings"))).toBe(
      "bill",
    );
    expect(kindOfGenre("expense", form({ kind: "income" }))).toBe("spending");
    expect(kindOfGenre("income", loyer)).toBe("income");
    expect(kindOfGenre("savings", loyer)).toBe("savings");
  });
});
