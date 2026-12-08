import type { Group, Line, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LineRow } from "./line-row";
import type { PlanRow } from "./plan-view";

const DEC = "2026-12" as MonthKey;
const loyer = exampleWorld.lines.find((l) => l.name === "Loyer") as Line;
const logement = exampleWorld.groups.find(
  (g) => g.id === loyer.groupId,
) as Group;
const row: PlanRow = {
  line: loyer,
  amount: loyer.amount,
  override: null,
  carried: 0,
  occurs: true,
  archived: false,
};

const html = (props: Partial<Parameters<typeof LineRow>[0]> = {}) =>
  renderToStaticMarkup(
    <LineRow
      row={row}
      group={logement}
      month={DEC}
      current={DEC}
      as="option"
      {...props}
    />,
  );

describe("LineRow, Plan web dense variant (R11)", () => {
  it("is one 56px line with the 32px avatar", () => {
    const out = html();
    expect(out).toContain("min-h-list-one-line");
    expect(out).toContain("size-avatar-dense");
  });

  it("in the listbox: an option with aria-selected and the shared spoken label", () => {
    const out = html({ selected: true });
    expect(out).toMatch(/role="option"/);
    expect(out).toMatch(/aria-selected="true"/);
    // Named from content, so the name holds what is seen (WCAG 2.5.3): the
    // visible parts are hidden from the tree, the sentence is sr-only.
    expect(out).not.toContain("aria-label=");
    expect(out.replace(/[\u00a0\u202f]/g, " ")).toContain(
      '<span class="sr-only">Loyer, 780 euros prévus, tous les mois, prélevé le 5, automatique.</span>',
    );
    expect(out).toMatch(/<span aria-hidden="true" class="contents">/);
  });

  it("puts the mode icon right after the mode words", () => {
    const out = html();
    expect(out.indexOf("automatique")).toBeLessThan(out.indexOf(">bolt<"));
  });

  it("selected: everything on the fill is onSecondaryContainer, the ring too", () => {
    const out = html({ selected: true });
    expect(out).toContain("bg-secondary-container");
    expect(out).toContain("focus-visible:outline-on-secondary-container");
    expect(out).not.toContain("focus-visible:outline-primary");
    expect(out).not.toMatch(/text-body-medium text-pencil/);
    expect(out).toContain("text-on-secondary-container!");
  });

  it("marked after a save takes the same fill and fades with effects.slow", () => {
    const out = html({ marked: true });
    expect(out).toContain("bg-secondary-container");
    expect(out).toContain("ease-effects-slow");
    expect(out).not.toContain("duration-700");
  });

  it("in setup it is a button (no listbox there)", () => {
    const out = html({ as: "button" });
    expect(out).toMatch(/<button[^>]*type="button"/);
    expect(out).not.toContain('role="option"');
  });
});
