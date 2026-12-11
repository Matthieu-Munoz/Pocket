import type { IsoDate, Line, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  OverrideDialog,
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
