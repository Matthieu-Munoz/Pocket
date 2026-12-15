import type { Cents, IsoDate, Line, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  OverrideDialog,
  overrideAmounts,
  overrideMonthChoices,
  overrideSheetMonths,
} from "./overrides-section";

const DEC = "2026-12" as MonthKey;
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
const loyer = exampleWorld.lines.find((l) => l.name === "Loyer") as Line;
const sorties = exampleWorld.lines.find((l) => l.name === "Sorties") as Line;

const courses = exampleWorld.lines.find((l) => l.name === "Courses") as Line;

const render = (
  fixed: boolean,
  line: Line = sorties,
  extra: Partial<Parameters<typeof OverrideDialog>[0]> = {},
) =>
  renderToStaticMarkup(
    <OverrideDialog
      open
      fixed={fixed}
      line={line}
      month={DEC}
      current={DEC}
      rules={exampleWorld.rules}
      onClose={() => {}}
      onSave={async () => {}}
      {...extra}
    />,
  );
const footer = (html: string) =>
  plain(/<div data-footer=""[\s\S]*$/.exec(html)?.[0] ?? "");
const monthSelect = (html: string) =>
  /<select[^>]*>[\s\S]*?<\/select>/.exec(html)?.[0] ?? "";

describe("the month override dialog (plan.md § Month overrides)", () => {
  it("from Plan: Changer pour un mois, the month a choice", () => {
    const html = render(false);
    expect(html).toContain("Changer pour un mois<");
    expect(monthSelect(html)).not.toMatch(/\sdisabled=""/);
  });

  it("from anywhere else: Changer pour ce mois seulement, with the month fixed", () => {
    const html = render(true);
    expect(html).toContain("Changer pour ce mois seulement");
    const select = monthSelect(html);
    expect(select).toMatch(/\sdisabled=""/);
    expect(select).toMatch(/<option value="2026-12" selected="">/);
  });

  // Audit P15: Courses' amount is on top of its weekly base, and says so.
  it("a weekly line asks for an extra for that month, signed", () => {
    const html = render(false, courses);
    expect(html).toContain(">En plus ou en moins en décembre<");
    expect(html).toMatch(/placeholder="\+0"/);
    expect(html).not.toMatch(/>Montant</);
  });

  it("a monthly line asks for the month's amount", () => {
    const html = render(false);
    expect(html).toContain(">Montant<");
    expect(html).not.toContain("En plus ou en moins");
  });

  // Audit P15: the sheet ends with what the month becomes, pinned above its
  // buttons; empty, the usual amount alone.
  it("ends with the result strip: the usual amount while the field is empty", () => {
    const html = render(false, loyer);
    expect(footer(html)).toContain("Loyer : 780 € en décembre");
    expect(footer(html)).toMatch(/text-pencil/);
    expect(footer(html)).toContain(">Enregistrer<");
    expect(footer(html)).toMatch(/type="submit"[^>]*form="/);
  });

  it("a weekly line's usual amount is its month base: 155 € in décembre", () => {
    expect(footer(render(false, courses))).toContain(
      "Courses : 155 € en décembre",
    );
  });

  it("without the rules (Activity's line header), calendar months: no throw", () => {
    expect(footer(render(true, courses, { rules: undefined }))).toContain(
      "Courses : 155 € en décembre",
    );
  });

  it("offers the months it is given (P16)", () => {
    const html = render(false, loyer, {
      months: ["2026-12", "2027-01"] as MonthKey[],
    });
    expect(
      [...monthSelect(html).matchAll(/<option value="([^"]+)"/g)].map(
        (m) => m[1],
      ),
    ).toEqual(["2026-12", "2027-01"]);
  });
});

describe("overrideMonthChoices (audit P16)", () => {
  it("décembre and the eleven after it, juillet to novembre closed: no month before", () => {
    const choices = overrideMonthChoices(
      "2026-12-10" as IsoDate,
      exampleWorld.rules,
      exampleWorld.closes.map((c) => c.month),
      DEC,
    );
    expect(choices[0]).toBe("2026-12");
    expect(choices).toHaveLength(12);
    expect(choices).not.toContain("2026-11");
  });
});

// A month the line doesn't fall in: the engine ignores an override there
// (plannedAmount is 0 before it looks), so the sheet neither opens on one
// nor offers one.
describe("the sheet's months: only those the line falls in", () => {
  const assurance = exampleWorld.lines.find(
    (l) => l.name === "Assurance auto",
  ) as Line;
  const today = "2026-12-10" as IsoDate;
  const closed = exampleWorld.closes.map((c) => c.month);

  it("Assurance auto from décembre: opens on juillet 2027, its only month", () => {
    const { months, opensOn } = overrideSheetMonths(
      assurance,
      today,
      exampleWorld.rules,
      closed,
      DEC,
    ) ?? { months: [], opensOn: null };
    expect(opensOn).toBe("2027-07");
    expect(months).toEqual(["2027-07"]);
  });

  // Plan's Section hands the sheet décembre and the open months (P16): the
  // sheet itself opens on juillet 2027 and offers no other month.
  it("its strip reads juillet 2027's 350 €, never 0 € in décembre", () => {
    const html = render(false, assurance, {
      months: overrideMonthChoices(today, exampleWorld.rules, closed, DEC),
    });
    const text = footer(html);
    expect(text).toContain("Assurance auto : 350 € en juillet 2027");
    expect(text).not.toContain("décembre");
    expect(
      [...monthSelect(html).matchAll(/<option value="([^"]+)"/g)].map(
        (m) => m[1],
      ),
    ).toEqual(["2027-07"]);
  });

  it("a monthly line opens on the month shown, all twelve months offered", () => {
    const { months, opensOn } = overrideSheetMonths(
      loyer,
      today,
      exampleWorld.rules,
      closed,
      DEC,
    ) ?? { months: [], opensOn: null };
    expect(opensOn).toBe(DEC);
    expect(months).toHaveLength(12);
  });

  it("without a month list (no rules), the sheet offers due months only", () => {
    const html = render(false, assurance, { rules: undefined });
    const values = [
      ...monthSelect(html).matchAll(/<option value="([^"]+)"/g),
    ].map((m) => m[1]);
    expect(values.every((v) => v?.endsWith("-07"))).toBe(true);
    expect(footer(html)).not.toMatch(/: 0 € en/);
  });
});

// plan.md § Month overrides (Phase 7, audit question 9): _au lieu de_
// compares with what the month plans before the change, carry included,
// and what the month becomes keeps its carry too: the plan adds the carried
// amount on top of an override (plan-bands, planned + carried).
describe("overrideAmounts", () => {
  const cadeaux = { ...sorties, frequency: "monthly", amount: 12000 } as Line;

  it("Cadeaux plans 150 € in décembre (120 € + 30 € carried): 200 € typed, the month becomes 230 €", () => {
    expect(
      overrideAmounts(
        cadeaux,
        20000 as Cents,
        15000 as Cents,
        0 as Cents,
        3000 as Cents,
      ),
    ).toEqual({ amount: 23000, before: 15000 });
  });

  it("Cadeaux: 150 € typed is a change, the month becomes 180 €", () => {
    expect(
      overrideAmounts(
        cadeaux,
        15000 as Cents,
        15000 as Cents,
        0 as Cents,
        3000 as Cents,
      ),
    ).toEqual({ amount: 18000, before: 15000 });
  });

  it("Cadeaux: 120 € typed changes nothing", () => {
    expect(
      overrideAmounts(
        cadeaux,
        12000 as Cents,
        15000 as Cents,
        0 as Cents,
        3000 as Cents,
      ),
    ).toEqual({ amount: 15000, before: 15000 });
  });

  it("nothing typed: the month's plan alone", () => {
    expect(
      overrideAmounts(cadeaux, null, 15000 as Cents, 0 as Cents, 3000 as Cents),
    ).toEqual({ amount: 15000, before: 15000 });
  });

  it("no carry: the typed amount against the month's plan", () => {
    expect(
      overrideAmounts(cadeaux, 20000 as Cents, 12000 as Cents, 0 as Cents),
    ).toEqual({ amount: 20000, before: 12000 });
  });

  it("a weekly line: the typed extra on its month base, plus its carry, against the month's plan", () => {
    // Base 155 €, 30 € carried: the month plans 185 €; +20 € makes 205 €.
    expect(
      overrideAmounts(
        courses,
        2000 as Cents,
        18500 as Cents,
        15500 as Cents,
        3000 as Cents,
      ),
    ).toEqual({ amount: 20500, before: 18500 });
    // Base 155 €, an extra of +10 € already planned: the month plans 165 €.
    expect(
      overrideAmounts(courses, 2000 as Cents, 16500 as Cents, 15500 as Cents),
    ).toEqual({ amount: 17500, before: 16500 });
    expect(
      overrideAmounts(courses, -20000 as Cents, 16500 as Cents, 15500 as Cents),
    ).toEqual({ amount: 0, before: 16500 });
  });
});
