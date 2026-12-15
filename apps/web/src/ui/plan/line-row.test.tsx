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
  notDue: null,
};
const byName = (name: string) =>
  exampleWorld.lines.find((l) => l.name === name) as Line;
const groupOf = (line: Line) =>
  exampleWorld.groups.find((g) => g.id === line.groupId) as Group;
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");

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
  it("is one 56px line with the 32px avatar from 600px", () => {
    const out = html();
    expect(out).toContain("medium:min-h-list-one-line");
    expect(out).toContain("size-avatar-dense");
  });

  it("below 600px the meta goes under the name, a two-line row (P9)", () => {
    const out = html();
    expect(out).toContain("min-h-list-two-line");
    expect(out).toMatch(/flex-col[^"]*medium:flex-row/);
  });

  it("from 600px the name and the meta are two columns: the names share one width (P9)", () => {
    const out = html();
    // The name's column; a longer name takes two lines, never an ellipsis.
    expect(out).toMatch(/medium:w-52[^"]*large:w-40[^"]*"[^>]*>Loyer</);
    expect(out).toMatch(/medium:line-clamp-2[^"]*"[^>]*>Loyer</);
    expect(out).not.toContain("medium:max-w-1/2");
  });

  it("joins what follows the mode icon to it: no space before the comma (S11)", () => {
    const pret = byName("Prêt auto");
    const out = html({
      row: { ...row, line: pret, amount: pret.amount },
      group: groupOf(pret),
    });
    expect(plain(out)).toMatch(
      />bolt<\/span><span class="[^"]*-ms-1[^"]*">, jusqu’à/,
    );
  });

  it("the narrow bolt glyph is trimmed to its ink, so _automatique ⚡, jusqu’à_ spaces like the clock (S11)", () => {
    const pret = byName("Prêt auto");
    const out = plain(
      html({
        row: { ...row, line: pret, amount: pret.amount },
        group: groupOf(pret),
      }),
    );
    // Prêt auto's meta: _…, automatique ⚡, jusqu’à mars 2028_.
    expect(out).toMatch(/automatique<\/span><span class="icon[^>]*>bolt</);
    expect(out).toMatch(/class="icon [^"]*-mx-\[0\.15em\][^"]*"[^>]*>bolt</);
    const voyage = byName("Voyage");
    const clock = plain(
      html({
        row: { ...row, line: voyage, amount: voyage.amount },
        group: groupOf(voyage),
      }),
    );
    expect(clock).toMatch(/>schedule</);
    expect(clock).not.toContain("-mx-[0.15em]");
  });

  it("a one-line group's row: the group's name, the line's first in the meta (P4)", () => {
    const coiffeur = byName("Coiffeur");
    const sante = groupOf(coiffeur);
    const out = plain(
      html({
        row: { ...row, line: coiffeur, amount: coiffeur.amount },
        group: sante,
        oneLineGroup: true,
      }),
    );
    expect(out).toContain(">Santé<");
    expect(out).toContain("Coiffeur, tous les mois");
    expect(out).toContain(
      '<span class="sr-only">Santé, Coiffeur, 25 euros prévus, tous les mois.</span>',
    );
  });

  it("a yearly line not due: _29,99 € · en mars_ in the amount slot, counted nowhere (S3)", () => {
    const stockage = byName("Stockage en ligne");
    const out = plain(
      html({
        row: {
          ...row,
          line: stockage,
          amount: 0,
          occurs: false,
          notDue: {
            lineId: stockage.id,
            amount: 2999,
            dueMonth: "2027-03" as MonthKey,
          },
        },
        group: groupOf(stockage),
      }),
    );
    expect(out.replace(/<[^>]+>/g, "")).toContain("29,99 € · en mars");
    expect(out).toContain(
      '<span class="sr-only">Stockage en ligne, 29 euros 99 prévus en mars, pas ce mois-ci.</span>',
    );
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
