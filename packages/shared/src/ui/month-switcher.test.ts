// Ported from apps/web/src/ui/pocket/month-switcher-logic.test.ts and the
// month switcher part of apps/mobile/src/ui/plan/labels.test.ts, with the
// two apps' differences settled (pocket-components-04).
import { describe, expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import type { MonthStartRule } from "../engine/calendar";
import {
  backToNowLabel,
  balancesAsOf,
  monthSwitcherText,
  rangeSyncText,
} from "./month-switcher";

const m = (s: string) => s as MonthKey;
const d = (s: string) => s as IsoDate;
/** Budget months start on the 5th (the example world). */
const FIFTH: MonthStartRule[] = [{ fromMonth: m("2026-07"), startDay: 5 }];
/** Calendar months. */
const FIRST: MonthStartRule[] = [{ fromMonth: m("2026-01"), startDay: 1 }];
const TODAY = d("2026-12-10");

describe("monthSwitcherText (pocket-components § Month switcher)", () => {
  it("titles the month, with the year only outside the current year", () => {
    expect(monthSwitcherText(m("2026-12"), TODAY, FIFTH).title).toBe(
      "Décembre",
    );
    expect(monthSwitcherText(m("2026-07"), TODAY, FIFTH).title).toBe("Juillet");
    expect(monthSwitcherText(m("2027-01"), TODAY, FIFTH).title).toBe(
      "Janvier 2027",
    );
  });

  it("takes the current month from today and the rules", () => {
    // 3 January falls in December's budget month (5 Dec → 4 Jan), so 2026
    // is still the current year.
    const early = monthSwitcherText(m("2026-12"), d("2027-01-03"), FIFTH);
    expect(early).toMatchObject({
      title: "Décembre",
      isCurrent: true,
      isFuture: false,
    });
    expect(
      monthSwitcherText(m("2027-01"), d("2027-01-03"), FIFTH).isFuture,
    ).toBe(true);
  });

  it("shows the dates only when the month isn't the calendar month", () => {
    expect(monthSwitcherText(m("2026-12"), TODAY, FIFTH).range).toBe(
      "5 déc. → 4 janv.",
    );
    expect(monthSwitcherText(m("2026-12"), TODAY, FIRST).range).toBeNull();
  });

  it("counts a month starting on the 1st after a start-day change as not calendar when its length differs", () => {
    // From 5 to 1: December 2026 (transition) runs 5 Dec → 31 Dec.
    const change: MonthStartRule[] = [
      { fromMonth: m("2026-07"), startDay: 5 },
      { fromMonth: m("2027-01"), startDay: 1 },
    ];
    expect(monthSwitcherText(m("2027-01"), TODAY, change).range).toBeNull();
    // Starts on the 1st but runs past the calendar month's end.
    const longer: MonthStartRule[] = [
      { fromMonth: m("2026-07"), startDay: 1 },
      { fromMonth: m("2027-01"), startDay: 5 },
    ];
    expect(monthSwitcherText(m("2026-12"), TODAY, longer).range).toBe(
      "1er déc. → 4 janv.",
    );
  });

  it("speaks the month, its dates when shown, the state, then the action", () => {
    expect(monthSwitcherText(m("2026-12"), TODAY, FIFTH).spoken).toBe(
      "Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois.",
    );
    expect(monthSwitcherText(m("2026-12"), TODAY, FIRST).spoken).toBe(
      "Décembre, en cours. Choisir un mois.",
    );
    expect(monthSwitcherText(m("2027-01"), TODAY, FIFTH).spoken).toBe(
      "Janvier 2027, du 5 janvier au 4 février, à venir. Choisir un mois.",
    );
  });

  it("speaks a closed month and its change after closing", () => {
    expect(
      monthSwitcherText(m("2026-11"), TODAY, FIFTH, { closed: true }).spoken,
    ).toBe("Novembre, du 5 novembre au 4 décembre, clôturé. Choisir un mois.");
    const late = monthSwitcherText(m("2026-11"), TODAY, FIFTH, {
      closed: true,
      lateChange: -1200,
    });
    expect(late.spoken).toBe(
      "Novembre, du 5 novembre au 4 décembre, clôturé, modifié après clôture : moins 12 euros. Choisir un mois.",
    );
    expect(late.note).toBe("Modifié après clôture : −12 €");
  });

  it("drops the action in the static variant (month close flow)", () => {
    expect(
      monthSwitcherText(m("2026-11"), TODAY, FIFTH, {
        closed: true,
        menu: false,
      }).spoken,
    ).toBe("Novembre, du 5 novembre au 4 décembre, clôturé.");
  });

  it("flags the current and future months; a future month gets its note", () => {
    const current = monthSwitcherText(m("2026-12"), TODAY, FIFTH);
    expect(current).toMatchObject({
      isCurrent: true,
      isFuture: false,
      note: null,
    });
    const past = monthSwitcherText(m("2026-10"), TODAY, FIFTH);
    expect(past).toMatchObject({
      isCurrent: false,
      isFuture: false,
      note: null,
    });
    const future = monthSwitcherText(m("2027-02"), TODAY, FIFTH);
    expect(future).toMatchObject({
      isCurrent: false,
      isFuture: true,
      note: "Mois à venir : seulement le plan.",
    });
  });
});

describe("the bars' header words (bars spec 2026-12-09)", () => {
  it("speaks the range line's sync segment after the state", () => {
    expect(
      monthSwitcherText(m("2026-12"), TODAY, FIFTH, { status: "hors ligne" })
        .spoken,
    ).toBe(
      "Décembre, du 5 décembre au 4 janvier, en cours, hors ligne. Choisir un mois.",
    );
  });

  it("names the way back after the current month", () => {
    expect(backToNowLabel(TODAY, FIFTH)).toBe("Revenir à décembre");
    // 3 January is still in December's budget month.
    expect(backToNowLabel(d("2027-01-03"), FIFTH)).toBe("Revenir à décembre");
    expect(backToNowLabel(d("2027-01-05"), FIFTH)).toBe("Revenir à janvier");
  });

  it("dates Comptes' balances", () => {
    expect(balancesAsOf(TODAY)).toBe("Soldes au 10 déc.");
    expect(balancesAsOf(d("2027-01-01"))).toBe("Soldes au 1er janv.");
  });

  it("words each sync state", () => {
    expect(rangeSyncText({ state: "offline", queued: 0 })).toBe("hors ligne");
    expect(rangeSyncText({ state: "offline", queued: 2 })).toBe(
      "hors ligne · 2 pas encore envoyées",
    );
    expect(rangeSyncText({ state: "sending" })).toBe("envoi…");
    expect(rangeSyncText({ state: "failed", failed: 1 })).toBe("1 pas envoyée");
    expect(rangeSyncText({ state: "failed", failed: 3 })).toBe(
      "3 pas envoyées",
    );
  });
});
