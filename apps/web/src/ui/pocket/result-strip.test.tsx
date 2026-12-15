import { type Cents, NBSP } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSettler,
  RESULT_STRIP_SETTLE_MS,
  ResultStrip,
  resultStripSpoken,
} from "./result-strip";

const NNBSP = " ";
const cents = (n: number) => n as Cents;
const visible = (html: string) =>
  /<div aria-hidden="true"[^>]*>(.*)<\/div><p aria-live="polite"/.exec(
    html,
  )?.[1] ?? "";
const live = (html: string) =>
  /<p aria-live="polite" class="sr-only">([^<]*)<\/p>/.exec(html)?.[1];

describe("ResultStrip (pocket-components § Result strip)", () => {
  it("shows the label at the start and the planned figure at the end, pencil amount.title", () => {
    const html = renderToStaticMarkup(
      <ResultStrip
        label="À mettre de côté"
        amount={cents(2917)}
        suffix="par mois"
        kind="planned"
      />,
    );
    const shown = visible(html);
    expect(shown).toMatch(
      /<span class="text-body-medium text-on-surface-variant">À mettre de côté<\/span>/,
    );
    expect(shown).toContain(
      `<span class="text-amount-title num-pencil text-pencil font-(--pencil-amount-title-font-weight)`,
    );
    expect(shown).toContain(`">29,17${NBSP}€</span>`);
    // The words after the figure are upright: words are never slanted.
    expect(shown).toMatch(
      /<span class="text-body-medium text-on-surface-variant">par mois<\/span>/,
    );
  });

  it("is a polite live region speaking the result with prévus", () => {
    const html = renderToStaticMarkup(
      <ResultStrip
        label="À mettre de côté"
        amount={cents(2917)}
        suffix="par mois"
        kind="planned"
      />,
    );
    expect(live(html)).toBe(
      `À mettre de côté${NBSP}: 29 euros 17 par mois prévus.`,
    );
  });

  it("draws a real figure in ink, and step 6's large strip label above amount.display", () => {
    const html = renderToStaticMarkup(
      <ResultStrip
        label="Reste à dépenser aujourd’hui"
        amount={cents(27670)}
        kind="real"
        size="display"
      />,
    );
    const shown = visible(html);
    expect(shown).toContain(
      `<span class="text-amount-display num-ink text-ink`,
    );
    expect(html).toContain(`">276,70${NBSP}€</span>`);
    expect(html).toMatch(/<div aria-hidden="true" class="flex flex-col/);
    expect(live(html)).toBe(
      `Reste à dépenser aujourd’hui${NBSP}: 276 euros 70.`,
    );
  });

  it("shows the label alone while the result can't be computed, and says nothing", () => {
    const html = renderToStaticMarkup(
      <ResultStrip label="À mettre de côté" kind="planned" />,
    );
    expect(visible(html)).toBe(
      '<span class="text-body-medium text-on-surface-variant">À mettre de côté</span>',
    );
    // A result gone back to not computable announces nothing, not the bare
    // label (audit round, wave A review).
    expect(live(html)).toBe("");
    expect(
      resultStripSpoken({ label: "À mettre de côté", kind: "planned" }),
    ).toBe("");
  });

  it("draws a sentence in pencil, with its amounts slanted and its words upright", () => {
    const sentence = `4 paiements de 300${NBSP}€, de novembre 2026 à février 2027`;
    const html = renderToStaticMarkup(
      <ResultStrip sentence={sentence} kind="planned" />,
    );
    expect(visible(html)).toContain(
      `<p class="pocket-strip-value text-body-medium text-pencil">4 paiements de <span class="num-pencil">300${NBSP}€</span>, de novembre 2026 à février 2027</p>`,
    );
    expect(live(html)).toBe(`${sentence}.`);
  });

  it("puts the label over the sentence (setup step 5 below zero, audit S4)", () => {
    const html = renderToStaticMarkup(
      <ResultStrip
        label="Marge prévue en décembre"
        sentence={`311${NBSP}€ de plus que les revenus prévus`}
        kind="planned"
      />,
    );
    expect(visible(html)).toMatch(
      /Marge prévue en décembre<\/span><p class="pocket-strip-value/,
    );
    expect(live(html)).toBe(
      `Marge prévue en décembre${NBSP}: 311${NBSP}€ de plus que les revenus prévus.`,
    );
  });

  it("cross-fades the figure: a new value is a new element (no roll)", () => {
    const a = renderToStaticMarkup(
      <ResultStrip label="Marge" amount={cents(58235)} kind="planned" />,
    );
    expect(a).toMatch(/<span class="pocket-strip-value whitespace-nowrap">/);
  });

  it("keeps a thousands amount whole and its separator in the text", () => {
    const html = renderToStaticMarkup(
      <ResultStrip label="Marge" amount={cents(180000)} kind="planned" />,
    );
    expect(visible(html)).toContain(`1${NNBSP}800${NBSP}€`);
  });
});

describe("resultStripSpoken", () => {
  it("agrees prévu with the amount", () => {
    expect(
      resultStripSpoken({
        label: "Marge",
        amount: cents(100),
        kind: "planned",
      }),
    ).toBe(`Marge${NBSP}: 1 euro prévu.`);
    expect(resultStripSpoken({ amount: cents(-4800), kind: "planned" })).toBe(
      "moins 48 euros prévus.",
    );
  });

  it("uses the caller's spoken text when it gives one", () => {
    expect(
      resultStripSpoken({
        label: "Loyer",
        sentence: "…",
        spoken: "Loyer : 820 euros prévus en janvier.",
        kind: "planned",
      }),
    ).toBe("Loyer : 820 euros prévus en janvier.");
  });
});

describe("the live region speaks once typing pauses", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("announces only the last value, once, after the input stops", () => {
    vi.useFakeTimers();
    const said: string[] = [];
    const settler = createSettler("A", (text) => said.push(text));
    settler.push("29 euros");
    vi.advanceTimersByTime(RESULT_STRIP_SETTLE_MS - 1);
    settler.push("291 euros");
    vi.advanceTimersByTime(RESULT_STRIP_SETTLE_MS - 1);
    settler.push("2917 euros");
    expect(said).toEqual([]);
    vi.advanceTimersByTime(RESULT_STRIP_SETTLE_MS);
    expect(said).toEqual(["2917 euros"]);
    vi.advanceTimersByTime(RESULT_STRIP_SETTLE_MS * 3);
    expect(said).toEqual(["2917 euros"]);
  });

  it("doesn't repeat a result that comes back to what was last said", () => {
    vi.useFakeTimers();
    const said: string[] = [];
    const settler = createSettler("A", (text) => said.push(text));
    settler.push("B");
    settler.push("A");
    vi.advanceTimersByTime(RESULT_STRIP_SETTLE_MS);
    expect(said).toEqual([]);
    settler.push("B");
    settler.cancel();
    vi.advanceTimersByTime(RESULT_STRIP_SETTLE_MS);
    expect(said).toEqual([]);
  });
});
