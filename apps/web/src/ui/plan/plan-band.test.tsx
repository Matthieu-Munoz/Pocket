import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BandHeading, NoLineSelected } from "./plan-band";

const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("BandHeading (plan.md § Android layout notes, P2)", () => {
  const out = plain(
    renderToStaticMarkup(
      <BandHeading id="bande-bill" band={{ kind: "bill", subtotal: 118848 }} />,
    ),
  );

  it("is an h2: the band's name in titleMedium and its subtotal, pencil amount.title", () => {
    expect(out).toMatch(/^<h2 id="bande-bill"/);
    expect(out).toMatch(/text-title-medium[^>]*>Charges</);
    expect(out).toMatch(/text-amount-title[^"]*num-pencil[^>]*>1 188,48 €</);
  });

  it("speaks one sentence: _Charges, 1188 euros 48 prévus._", () => {
    expect(out).toContain(
      '<span class="sr-only">Charges, 1188 euros 48 prévus.</span>',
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
