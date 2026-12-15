import { MINUS, NBSP } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MoneyInText, MoneyText, moneyInTextParts } from "./money-text";

const shown = (html: string) =>
  /<span aria-hidden="true">([^<]*)<\/span>/.exec(html)?.[1];

describe("MoneyText sign modes", () => {
  it("signs below zero only by default (negativeOnly)", () => {
    expect(shown(renderToStaticMarkup(<MoneyText cents={-4800} />))).toBe(
      `${MINUS}48,00${NBSP}€`,
    );
    expect(shown(renderToStaticMarkup(<MoneyText cents={4800} />))).toBe(
      `48,00${NBSP}€`,
    );
  });

  it("leaves expenses unsigned and adds + to income in spending mode", () => {
    const out = renderToStaticMarkup(
      <MoneyText cents={-1290} sign="spending" />,
    );
    expect(shown(out)).toBe(`12,90${NBSP}€`);
    expect(out).toContain(">12 euros 90<");
    const income = renderToStaticMarkup(
      <MoneyText cents={240000} sign="spending" />,
    );
    expect(shown(income)).toContain("+2");
    expect(income).toContain(">plus 2400 euros<");
  });

  it("always signs in ledger mode and never in none", () => {
    expect(
      shown(renderToStaticMarkup(<MoneyText cents={1800} sign="ledger" />)),
    ).toBe(`+18,00${NBSP}€`);
    expect(
      shown(
        renderToStaticMarkup(
          <MoneyText cents={-15500} style="pencil" sign="none" />,
        ),
      ),
    ).toBe(`155${NBSP}€`);
  });
});

describe("MoneyText cents modes", () => {
  it("keeps ,00 on real amounts and drops it on planned ones by default", () => {
    expect(shown(renderToStaticMarkup(<MoneyText cents={3500} />))).toBe(
      `35,00${NBSP}€`,
    );
    expect(
      shown(renderToStaticMarkup(<MoneyText cents={3500} style="pencil" />)),
    ).toBe(`35${NBSP}€`);
  });

  it("rounds to the euro without € in euro mode, and says so", () => {
    const html = renderToStaticMarkup(
      <MoneyText cents={123456} centsMode="euro" />,
    );
    expect(shown(html)).toBe("1\u202F235");
    expect(html).toContain(">1235 euros<");
  });
});

describe("MoneyText display size in pencil (setup step 5 and 6 strips, pot targets)", () => {
  it("is amount.display, slanted, at the pencil weight of display", () => {
    const html = renderToStaticMarkup(
      <MoneyText cents={58235} style="pencil" size="display" />,
    );
    expect(html).toMatch(
      /^<span class="text-amount-display num-pencil text-pencil font-\(--pencil-amount-display-font-weight\)[^"]*">/,
    );
    expect(shown(html)).toBe(`582,35${NBSP}\u20AC`);
    expect(html).toContain(">582 euros 35 pr\u00E9vus<");
  });
});

// 03-typography \u00A7 Money: U+202F measures 0,126 em at bodySmall and 0,121 em
// at bodyMedium in Google Sans Flex's proportional figures (under 0,15 em:
// _1 800,00_ reads _1800,00_), 0,16 em and more with the tabular figures every
// MoneyText uses (0,163 em at amount.display). Amounts inside running text
// get a wider separator on screen; the string keeps U+202F.
describe("MoneyInText: amounts inside running text", () => {
  const NNBSP = "\u202F";
  const meta = `1${NNBSP}800,00${NBSP}\u20AC sur 3${NNBSP}000${NBSP}\u20AC`;

  it("widens each separator with a span around the same character", () => {
    const html = renderToStaticMarkup(<MoneyInText text={meta} />);
    expect(html).toBe(
      `1<span class="money-sep">${NNBSP}</span>800,00${NBSP}\u20AC sur 3<span class="money-sep">${NNBSP}</span>000${NBSP}\u20AC`,
    );
  });

  it("leaves the text itself unchanged (copy, exports and speech read U+202F)", () => {
    const html = renderToStaticMarkup(<MoneyInText text={meta} />);
    expect(html.replace(/<[^>]+>/g, "")).toBe(meta);
    expect(
      moneyInTextParts(meta)
        .map((p) => p.text)
        .join(""),
    ).toBe(meta);
  });

  it("slants the amounts of a pencil sentence, words upright", () => {
    const html = renderToStaticMarkup(
      <MoneyInText
        pencil
        text={`4 paiements de 1${NNBSP}300${NBSP}\u20AC, de novembre 2026 \u00E0 f\u00E9vrier 2027`}
      />,
    );
    expect(html).toBe(
      `4 paiements de <span class="num-pencil">1${NNBSP}300${NBSP}\u20AC</span>, de novembre 2026 \u00E0 f\u00E9vrier 2027`,
    );
  });

  it("finds signed amounts and amounts without cents, not other numbers", () => {
    expect(
      moneyInTextParts(
        `${MINUS}48${NBSP}\u20AC en 2026, 12 jours, 120,50${NBSP}\u20AC`,
      ),
    ).toEqual([
      { text: `${MINUS}48${NBSP}\u20AC`, money: true },
      { text: " en 2026, 12 jours, ", money: false },
      { text: `120,50${NBSP}\u20AC`, money: true },
    ]);
  });
});
