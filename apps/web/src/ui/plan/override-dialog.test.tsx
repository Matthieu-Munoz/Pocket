import type { IsoDate, Line, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OverrideDialog, overrideMonthChoices } from "./overrides-section";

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
