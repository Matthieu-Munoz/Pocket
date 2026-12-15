import type { Cents } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BandHeading, NoLineSelected, soleBandGroup } from "./plan-band";
import type { PlanGroupView } from "./plan-view";

const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("BandHeading (plan.md § Android layout notes, P2)", () => {
  const out = plain(
    renderToStaticMarkup(
      <BandHeading id="bande-bill" band={{ kind: "bill", subtotal: 118848 }} />,
    ),
  );

  it("is an h2: the band's name in titleMedium and its subtotal, pencil amount.title", () => {
    expect(out).toMatch(/^<h2 id="bande-bill"/);
    expect(out).toMatch(/text-title-medium[^>]*>Dépenses à date fixe</);
    expect(out).toMatch(/text-amount-title[^"]*num-pencil[^>]*>1 188,48 €</);
  });

  it("speaks one sentence: _Dépenses à date fixe, 1188 euros 48 prévus._", () => {
    expect(out).toContain(
      '<span class="sr-only">Dépenses à date fixe, 1188 euros 48 prévus.</span>',
    );
    expect(out).toContain('aria-hidden="true"');
  });
});

describe("NoLineSelected (plan.md § States, P8)", () => {
  it("a quiet sentence and _Nouvelle ligne_, no figure", () => {
    const out = renderToStaticMarkup(<NoLineSelected onNew={() => {}} />);
    expect(out).toMatch(
      /text-body-large text-on-surface-variant[^>]*>Choisis une ligne pour la modifier</,
    );
    expect(out).toContain("Nouvelle ligne");
    expect(out).not.toContain("€");
  });
});

// plan.md (Phase 7, audit question 8): a band whose only group has its
// name shows the band alone; the band row takes the group's chevron and
// menu, its subtotal the group's total.
describe("soleBandGroup", () => {
  const group = (name: string, rows = 2) =>
    ({
      group: { id: name, name } as never,
      total: 258000 as Cents,
      rows: Array.from({ length: rows }, () => ({}) as never),
    }) as PlanGroupView;

  it("one group named like its band, several lines: the band alone", () => {
    const revenus = group("Revenus");
    expect(
      soleBandGroup({
        kind: "income",
        subtotal: 258000 as Cents,
        groups: [revenus],
      }),
    ).toBe(revenus);
  });

  it("another name, a second group, or a one-line group: the header stays (or none was drawn)", () => {
    const income = { kind: "income" as const, subtotal: 0 as Cents };
    expect(
      soleBandGroup({ ...income, groups: [group("Salaires")] }),
    ).toBeNull();
    expect(
      soleBandGroup({ ...income, groups: [group("Revenus"), group("Autres")] }),
    ).toBeNull();
    expect(
      soleBandGroup({ ...income, groups: [group("Revenus", 1)] }),
    ).toBeNull();
  });
});

describe("BandHeading with its sole group's controls", () => {
  const html = renderToStaticMarkup(
    <BandHeading
      id="bande-income"
      band={{ kind: "income", subtotal: 258000 as Cents }}
      toggle={{ expanded: true, onToggle: () => {} }}
    />,
  );

  it("is a heading whose button collapses the group, named by the band's sentence", () => {
    expect(html).toMatch(
      /<h2 id="bande-income"[^>]*><button type="button" aria-expanded="true"/,
    );
    expect(html).toContain("expand_more");
    expect(html).toContain("Revenus, 2580 euros prévus.");
  });

  it("keeps its subtotal last: the chevron and the menu come before it (X2)", () => {
    const out = renderToStaticMarkup(
      <BandHeading
        id="bande-income"
        band={{ kind: "income", subtotal: 258000 as Cents }}
        toggle={{ expanded: true, onToggle: () => {} }}
        menu={[{ label: "Modifier le groupe" }]}
      />,
    );
    expect(out.indexOf("expand_more")).toBeLessThan(out.indexOf(">Revenus<"));
    expect(out.indexOf("more_vert")).toBeLessThan(
      out.indexOf("text-amount-title"),
    );
  });
});
