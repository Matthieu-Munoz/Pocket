// The result strip's words (pocket-components § Result strip; patterns §
// Computed results).
import { formatMoney } from "@pocket/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSettler,
  SETTLE_MS,
  sentenceRuns,
  spokenResult,
} from "./result-strip";

const m = (cents: number) => formatMoney(cents);

describe("sentenceRuns", () => {
  it("finds the amounts in a sentence, words around them", () => {
    const sentence = `Loyer : ${m(82000)} en janvier au lieu de ${m(78000)}`;
    expect(sentenceRuns(sentence)).toEqual([
      { text: "Loyer : ", amount: false },
      { text: m(82000), amount: true },
      { text: " en janvier au lieu de ", amount: false },
      { text: m(78000), amount: true },
    ]);
  });

  it("keeps an amount with thousands, cents and a sign whole", () => {
    const amount = formatMoney(-123456);
    expect(sentenceRuns(`Marge prévue en décembre ${amount}`)).toEqual([
      { text: "Marge prévue en décembre ", amount: false },
      { text: amount, amount: true },
    ]);
  });

  it("leaves a sentence with no money as one run (numbers without € are words)", () => {
    const sentence = "Janvier ira du 5 janvier au 31 janvier.";
    expect(sentenceRuns(sentence)).toEqual([{ text: sentence, amount: false }]);
  });
});

describe("spokenResult", () => {
  it("says the label, then the figure, planned with prévus", () => {
    expect(
      spokenResult({
        label: "À mettre de côté",
        amount: 2917,
        kind: "planned",
      }),
    ).toBe("À mettre de côté : 29 euros 17 prévus");
  });

  it("reads a real figure from its cents, digits ungrouped", () => {
    expect(
      spokenResult({
        label: "Reste à dépenser aujourd’hui",
        amount: 178565,
        kind: "real",
      }),
    ).toBe("Reste à dépenser aujourd’hui : 1785 euros 65");
  });

  it("says the label alone while the result can't be computed", () => {
    expect(spokenResult({ label: "À mettre de côté", kind: "planned" })).toBe(
      "À mettre de côté",
    );
  });

  it("says a suffix after the figure's words, before prévu(s)", () => {
    expect(
      spokenResult({
        label: "À mettre de côté",
        amount: 2917,
        suffix: "par mois",
        kind: "planned",
      }),
    ).toBe("À mettre de côté : 29 euros 17 par mois prévus");
    expect(
      spokenResult({
        label: "À mettre de côté",
        amount: 100,
        suffix: "par mois",
        kind: "planned",
      }),
    ).toBe("À mettre de côté : 1 euro par mois prévu");
    expect(
      spokenResult({
        label: "Mensualité",
        amount: 21600,
        suffix: "par mois",
        kind: "real",
      }),
    ).toBe("Mensualité : 216 euros par mois");
  });

  it("says the label, then a sentence figure in words (setup step 5 below zero)", () => {
    expect(
      spokenResult({
        label: "Marge prévue en décembre",
        sentence: `${m(31100)} de plus que les revenus prévus`,
        kind: "planned",
      }),
    ).toBe(
      "Marge prévue en décembre : 311 euros prévus de plus que les revenus prévus",
    );
  });

  it("reads a sentence with each amount in words", () => {
    expect(
      spokenResult({
        sentence: `4 paiements de ${m(30000)}, de novembre 2026 à février 2027`,
        kind: "planned",
      }),
    ).toBe("4 paiements de 300 euros prévus, de novembre 2026 à février 2027");
    expect(spokenResult({ sentence: `Total ${m(120050)}`, kind: "real" })).toBe(
      "Total 1200 euros 50",
    );
    expect(
      spokenResult({
        sentence: "Janvier ira du 5 janvier au 31 janvier.",
        kind: "real",
      }),
    ).toBe("Janvier ira du 5 janvier au 31 janvier.");
  });
});

describe("createSettler", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("hands on the last value once typing pauses for 600 ms", () => {
    vi.useFakeTimers();
    const settled = vi.fn();
    const settler = createSettler(SETTLE_MS, settled);
    expect(SETTLE_MS).toBe(600);
    settler.push("2");
    vi.advanceTimersByTime(300);
    settler.push("29");
    vi.advanceTimersByTime(300);
    settler.push("29,17");
    vi.advanceTimersByTime(599);
    expect(settled).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(settled).toHaveBeenCalledTimes(1);
    expect(settled).toHaveBeenCalledWith("29,17");
  });

  it("hands nothing on once cancelled", () => {
    vi.useFakeTimers();
    const settled = vi.fn();
    const settler = createSettler(SETTLE_MS, settled);
    settler.push("x");
    settler.cancel();
    vi.advanceTimersByTime(1000);
    expect(settled).not.toHaveBeenCalled();
  });
});
