import { describe, expect, it } from "vitest";
import type { IsoDate } from "../domain/primitives";
import { PACE_COPY, paceView } from "./home-forecast";

const plain = (s: string | null | undefined) =>
  s?.replace(/[\u00a0\u202f]/g, " ");
const figures = (
  forecast: number,
  daysLeft = 26,
  daysLeftInWeek = 4,
): Parameters<typeof paceView>[0] => ({
  forecast,
  daysLeft,
  daysLeftInWeek,
  perDay: Math.floor(Math.max(0, forecast) / daysLeft),
  leftThisWeek: Math.floor((Math.max(0, forecast) * daysLeftInWeek) / daysLeft),
});

describe("paceView", () => {
  it("the example: 19,53 € a day, 78,13 € until Sunday, and what each pace leaves", () => {
    const v = paceView(figures(50785));
    expect(plain(v?.day)).toBe("19,53 €");
    expect(plain(v?.week)).toBe("78,13 €");
    expect(v?.dayLabel).toBe("Par jour, pendant 26 jours");
    expect(v?.weekLabel).toBe("Jusqu’à dimanche, 4 jours");
    expect(v?.spoken).toBe(
      "19 euros 53 par jour, 78 euros 13 jusqu’à dimanche. Voir ton rythme.",
    );
    // Half of 19,53 to the nearest 5 €: 10 €, so 507,85 − 260 = 247,85 €.
    expect(
      v?.rows.map((r) => [plain(r.label), plain(r.text), r.left, r.rate]),
    ).toEqual([
      ["à 0 €", "507,85 €", 50785, 0],
      ["à 10 €", "247,85 €", 24785, 1000],
      ["à 19,53 €", "0 €", 0, 1953],
    ]);
    expect(v?.rows.map((r) => r.level)).toEqual([1, 24785 / 50785, 0]);
  });

  it("under 10 € a day, half is down to the cent", () => {
    // 100 € over 26 days: 3,84 € a day, half 1,92 €.
    expect(paceView(figures(10000))?.rows.map((r) => r.rate)).toEqual([
      0, 192, 384,
    ]);
    // Exactly 10 € a day: half is 5 €.
    expect(paceView(figures(26000))?.rows.map((r) => r.rate)).toEqual([
      0, 500, 1000,
    ]);
  });

  it("no pace at zero, below, and on the month's last day or after it", () => {
    expect(paceView(figures(0))).toBeNull();
    expect(paceView(figures(-5215))).toBeNull();
    expect(paceView(figures(50785, 1, 1))).toBeNull();
    expect(paceView({ ...figures(50785), daysLeft: 0 })).toBeNull();
  });

  it("no week on a Sunday, nor when the month ends by Sunday", () => {
    const sunday = paceView(figures(50785, 23, 1));
    expect(sunday).toMatchObject({ week: null, weekLabel: null });
    expect(plain(sunday?.day)).toBe("22,08 €");
    expect(sunday?.spoken).toBe("22 euros 08 par jour. Voir ton rythme.");
    expect(paceView(figures(50785, 3, 3))?.week).toBeNull();
    // The month ends on Monday: Sunday still comes before it.
    expect(plain(paceView(figures(50785, 5, 4))?.week)).toBe("406,28 €");
    // A future month whose first week hasn't started.
    expect(paceView(figures(58235, 31, 0))?.week).toBeNull();
  });

  it("0,10 €: 0,00 € a day, and no pace listed twice", () => {
    const v = paceView(figures(10));
    expect(plain(v?.day)).toBe("0,00 €");
    expect(v?.rows.map((r) => [r.rate, r.left])).toEqual([[0, 10]]);
  });

  it("the sheet's fixed words", () => {
    expect(PACE_COPY).toMatchObject({
      title: "Ton rythme",
      note: "Ce que tu peux dépenser en plus de ton plan, jour après jour.",
      day: "par jour",
      week: "jusqu’à dimanche",
    });
    expect(PACE_COPY.leftOn("2027-01-04" as IsoDate)).toBe(
      "Il te resterait le 4 janvier",
    );
  });
});
