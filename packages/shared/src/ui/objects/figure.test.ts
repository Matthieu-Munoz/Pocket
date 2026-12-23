import { describe, expect, it } from "vitest";
import type { PaceView } from "../home-forecast";
import { type FigureInput, figureView } from "./figure";

const pace = { day: "19,53 €" } as PaceView;
const plain = (s: string) => s.replace(/[  ]/g, " ");
const view = (over: Partial<FigureInput>) => {
  const v = figureView({
    kind: "current",
    month: "2026-12",
    range: { start: "2026-12-05", end: "2027-01-04" },
    figures: { forecast: 50785, leftToSpend: 78565 },
    plannedMargin: 58235,
    close: null,
    lateChange: null,
    pots: [{ id: "p", name: "Voyage" }],
    pace,
    ...over,
  } as FigureInput);
  return {
    ...v,
    text: plain(v.text),
    under: v.under.map(plain),
    spoken: plain(v.spoken),
  };
};

describe("figureView", () => {
  it("leads with the forecast, not the available amount", () => {
    expect(view({})).toMatchObject({
      label: "Reste à dépenser",
      text: "507,85 €",
      look: "swipe",
      under: [],
      pace,
      opens: "rest",
      spoken: "Reste à dépenser, 507 euros 85. Voir le calcul.",
    });
  });
  it("says a zero without a stroke or a pace", () => {
    expect(
      view({ figures: { forecast: 0, leftToSpend: 27780 } }),
    ).toMatchObject({
      text: "0,00 €",
      look: "plain",
      under: ["Ton plan utilise tout le budget."],
      pace: null,
    });
  });
  it("says what is missing, with no minus sign", () => {
    expect(
      view({ figures: { forecast: -5215, leftToSpend: 22565 } }),
    ).toMatchObject({
      label: "Il manque",
      amount: -5215,
      text: "52,15 €",
      look: "short",
      under: ["pour tenir ton plan jusqu’au 4 janvier"],
      pace: null,
      spoken: "Il manque 52 euros 15. Voir le calcul.",
    });
  });
  it("shows a month ahead in pencil, not a button", () => {
    expect(view({ kind: "future" })).toMatchObject({
      label: "Reste prévu",
      text: "582,35 €",
      look: "pencil",
      opens: null,
      pace,
    });
    expect(view({ kind: "future", plannedMargin: -100 }).label).toBe(
      "Il manquerait",
    );
  });
  it("says what a past month left, and where it went", () => {
    expect(
      view({
        kind: "pastOpen",
        figures: { forecast: 0, leftToSpend: -4800 },
      }),
    ).toMatchObject({ label: "Il a manqué", text: "48,00 €", opens: null });
    const closed = {
      snapshot: { leftover: 12640 },
      leftoverChoice: { kind: "pot", potId: "p" },
    } as unknown as FigureInput["close"];
    expect(
      view({ kind: "closed", close: closed, lateChange: -1200 }),
    ).toMatchObject({
      label: "Il restait",
      text: "126,40 €",
      look: "past",
      under: ["Partis dans la poche Voyage", "Modifié après clôture : −12 €"],
      opens: "close",
    });
  });
  it("names the sentence that opens what changed after the close", () => {
    const close = {
      snapshot: { leftover: 12640 },
      leftoverChoice: { kind: "pot", potId: "p" },
    } as unknown as FigureInput["close"];
    const changed = view({ kind: "closed", close, lateChange: -1200 });
    expect(plain(changed.late?.text ?? "")).toBe(
      "Modifié après clôture : −12 €",
    );
    expect(changed.under.at(-1)).toBe(plain(changed.late?.text ?? ""));
    expect(plain(changed.late?.spoken ?? "")).toBe(
      "Modifié après clôture : moins 12 euros",
    );
    expect(view({ kind: "closed", close }).late).toBeNull();
    expect(view({}).late ?? null).toBeNull();
  });
  it("a shared leftover says both amounts (D14)", () => {
    const shared = {
      snapshot: { leftover: 12640 },
      leftoverChoice: { kind: "pot", potId: "p", amount: 8000 },
      leftoverSplit: { pot: 8000, nextMonth: 4640 },
    } as unknown as FigureInput["close"];
    expect(view({ kind: "closed", close: shared }).under).toEqual([
      "Partis dans la poche Voyage : 80 €",
      "Reporté sur janvier : +46,40 €",
    ]);
    const over = {
      snapshot: { leftover: -7360 },
      leftoverChoice: { kind: "pot", potId: "p", amount: -5000 },
      leftoverSplit: { pot: -5000, nextMonth: -2360 },
    } as unknown as FigureInput["close"];
    expect(view({ kind: "closed", close: over }).under).toEqual([
      "Couverts par la poche Voyage : 50 €",
      "Reporté sur janvier : −23,60 €",
    ]);
  });
});
