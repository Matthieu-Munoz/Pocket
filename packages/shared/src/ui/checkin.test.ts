// check-in lane (Phase 6): the check-in's words, from 09-content § Weekly
// check-in and weekly-check-in.md § Accessibility.
import { describe, expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { NBSP } from "../format/money";
import {
  CHECKIN_COPY,
  checkInAssigned,
  checkInBalanceTitle,
  checkInChipsSpoken,
  checkInDoneText,
  checkInFirstWeekText,
  checkInLateChangeText,
  checkInMonthEnded,
  checkInMonthTitle,
  checkInPerDayText,
  checkInRangeText,
  checkInShortText,
  checkInStraddleText,
  checkInTotalSpoken,
  checkInUnplannedMeta,
  checkInUnplannedSpoken,
  checkInWeekTitle,
} from "./checkin";

const d = (s: string) => s as IsoDate;
const m = (s: string) => s as MonthKey;
const WEEK = { start: d("2026-12-07"), end: d("2026-12-13") };
const eur = (s: string) =>
  s.replace(/ €/g, `${NBSP}€`).replace(/ :/g, `${NBSP}:`);

describe("the check-in's words", () => {
  it("the fixed strings", () => {
    expect(CHECKIN_COPY).toMatchObject({
      title: "Le point de la semaine",
      open: "Faire le point",
      sections: {
        week: "Cette semaine",
        unplanned: "Hors plan à ranger",
        nextWeek: "La semaine prochaine",
      },
      unplannedHint: "Donne-leur une ligne si tu veux.",
      nothingSpent: "Rien dépensé cette semaine.",
      nothingToTidy: "Rien à ranger cette semaine.",
      nothingDue: "Rien de prévu la semaine prochaine.",
      other: "Autre…",
      balanceInPocket: "Solde dans Pocket",
      bankBalance: "Solde affiché par ta banque",
      correct: "Corriger",
      sameBalance: "C’est le même solde",
      balanceChecked: "Solde vérifié",
      onlineOnly: "Disponible en ligne",
      finish: "Terminer",
      close: "Fermer",
      undo: "Annuler",
    });
  });

  it("_Semaine du 7 déc._; the 1st is _1er_", () => {
    expect(checkInWeekTitle(WEEK)).toBe("Semaine du 7 déc.");
    expect(
      checkInWeekTitle({ start: d("2027-02-01"), end: d("2027-02-07") }),
    ).toBe("Semaine du 1er févr.");
  });

  it("_dépensés du lundi 7 au dimanche 13 décembre_, across two calendar months", () => {
    expect(checkInRangeText(WEEK)).toBe(
      "dépensés du lundi 7 au dimanche 13 décembre",
    );
    expect(
      checkInRangeText({ start: d("2026-12-28"), end: d("2027-01-03") }),
    ).toBe("dépensés du lundi 28 décembre au dimanche 3 janvier");
    expect(
      checkInRangeText({ start: d("2027-02-01"), end: d("2027-02-07") }),
    ).toBe("dépensés du lundi 1er au dimanche 7 février");
  });

  it("the week total, spoken", () => {
    expect(checkInTotalSpoken(18900, WEEK)).toBe(
      "Cette semaine, 189 euros dépensés, du lundi 7 au dimanche 13 décembre.",
    );
  });

  it("the month in one line: _Reste à dépenser en décembre_, _21,75 € par jour jusqu’au 4 janvier_", () => {
    expect(checkInMonthTitle(m("2026-12"))).toBe(
      "Reste à dépenser en décembre",
    );
    expect(checkInPerDayText(2175, d("2027-01-04"))).toBe(
      eur("21,75 € par jour jusqu’au 4 janvier"),
    );
    expect(checkInPerDayText(3300, d("2027-02-01"))).toBe(
      eur("33 € par jour jusqu’au 1er février"),
    );
    // Below zero, that line alone.
    expect(checkInShortText(-5215, m("2026-12"))).toBe(
      eur("Il manque 52,15 € en décembre"),
    );
  });

  it("a week straddling two budget months", () => {
    // The 09-content example: the 1st to the 4th in décembre's budget month.
    expect(
      checkInStraddleText([
        { month: m("2026-12"), start: d("2027-01-01"), end: d("2027-01-04") },
        { month: m("2027-01"), start: d("2027-01-05"), end: d("2027-01-07") },
      ]),
    ).toBe("Du 1er au 4 janvier en décembre, du 5 au 7 en janvier.");
    expect(
      checkInStraddleText([
        { month: m("2026-12"), start: d("2027-01-04"), end: d("2027-01-04") },
        { month: m("2027-01"), start: d("2027-01-05"), end: d("2027-01-10") },
      ]),
    ).toBe("Le 4 janvier en décembre, du 5 au 10 en janvier.");
    // Parts in two calendar months name each month.
    expect(
      checkInStraddleText([
        { month: m("2026-12"), start: d("2026-12-28"), end: d("2026-12-31") },
        { month: m("2027-01"), start: d("2027-01-01"), end: d("2027-01-03") },
      ]),
    ).toBe("Du 28 au 31 décembre en décembre, du 1er au 3 janvier en janvier.");
    expect(
      checkInStraddleText([
        { month: m("2026-11"), start: d("2026-11-30"), end: d("2026-12-04") },
        { month: m("2026-12"), start: d("2026-12-05"), end: d("2026-12-06") },
      ]),
    ).toBe("Du 30 novembre au 4 décembre en novembre, du 5 au 6 en décembre.");
    expect(checkInStraddleText(null)).toBeNull();
  });

  it("the first week: _Depuis tes premiers pas, mercredi 9._", () => {
    expect(checkInFirstWeekText(d("2026-12-09"))).toBe(
      "Depuis tes premiers pas, mercredi 9.",
    );
    expect(checkInFirstWeekText(d("2027-02-01"))).toBe(
      "Depuis tes premiers pas, lundi 1er.",
    );
    expect(checkInFirstWeekText(null)).toBeNull();
  });

  it("already done: _Fait dimanche à 19:05_ in Paris time", () => {
    expect(checkInDoneText("2026-12-13T18:05:00.000Z")).toBe(
      "Fait dimanche à 19:05",
    );
    // 23:30 UTC on Sunday is Monday 00:30 in Paris.
    expect(checkInDoneText("2026-12-13T23:30:00.000Z")).toBe(
      "Fait lundi à 00:30",
    );
    expect(checkInDoneText(null)).toBeNull();
  });

  it("an assigned row: _Rangée dans Courses_, announced with a period", () => {
    expect(checkInAssigned("Courses")).toEqual({
      text: "Rangée dans Courses",
      announcement: "Rangée dans Courses.",
    });
  });

  it("the late-change mention", () => {
    expect(
      checkInLateChangeText({
        fromMonth: m("2026-11"),
        intoMonth: m("2026-12"),
        amount: -1200,
      }),
    ).toBe(
      eur("Novembre modifié après clôture : −12 € reportés sur décembre."),
    );
    expect(
      checkInLateChangeText({
        fromMonth: m("2026-11"),
        intoMonth: m("2026-12"),
        amount: 450,
      }),
    ).toBe(
      eur("Novembre modifié après clôture : 4,50 € reportés sur décembre."),
    );
  });

  it("the balance step's title: _Solde du compte courant_", () => {
    expect(checkInBalanceTitle("Compte courant")).toBe(
      "Solde du compte courant",
    );
    expect(checkInBalanceTitle("Boursorama")).toBe("Solde de Boursorama");
  });

  it("a month that ended during the week", () => {
    expect(checkInMonthEnded(m("2026-12"))).toEqual({
      text: "Décembre est terminé.",
      action: "Clôturer décembre",
    });
  });

  it("a hors plan row: its meta, and spoken with its chips", () => {
    expect(checkInUnplannedMeta(d("2026-12-09"), null)).toBe(
      "Mercredi 9 décembre",
    );
    expect(checkInUnplannedMeta(d("2026-12-12"), "Espèces")).toBe(
      "Samedi 12 décembre, Espèces",
    );
    expect(checkInChipsSpoken(["Courses", "Animaux"])).toBe(
      "Ranger dans : Courses, Animaux, Autre.".replace(" :", `${NBSP}:`),
    );
    expect(
      checkInUnplannedSpoken({
        name: "Pharmacie",
        amount: 740,
        date: d("2026-12-09"),
        chips: ["Courses", "Animaux"],
      }),
    ).toBe(
      "Pharmacie, 7 euros 40, mercredi 9 décembre, hors plan. Ranger dans : Courses, Animaux, Autre.".replace(
        " :",
        `${NBSP}:`,
      ),
    );
  });
});
