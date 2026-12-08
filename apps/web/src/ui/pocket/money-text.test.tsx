import { MINUS, NBSP } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MoneyText } from "./money-text";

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
