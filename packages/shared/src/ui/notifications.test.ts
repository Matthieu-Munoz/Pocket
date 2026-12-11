// check-in lane (Phase 6): the three reminders' words and the reminder rows
// of Réglages (09-content § Notifications, § Settings; patterns.md §
// Notifications).
import { describe, expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { DEFAULT_REMINDERS } from "../domain/settings";
import { NARROW_NBSP, NBSP } from "../format/money";
import {
  closeReminder,
  dailyReminder,
  NOTIFICATIONS_COPY,
  reminderRowSpoken,
  reminderRowText,
  weeklyReminder,
} from "./notifications";

const eur = (s: string) => s.replace(/ €/g, `${NBSP}€`);
const month = {
  month: "2026-12" as MonthKey,
  leftToSpend: 76575,
  perDay: 3329,
  monthEnd: "2027-01-04" as IsoDate,
};
const review = (spent: number, unplanned: number, left = 76575) => ({
  spent,
  unplanned: Array.from({ length: unplanned }, () => ({})),
  monthReminder: { ...month, leftToSpend: left },
});

describe("the reminders' words", () => {
  it("the daily reminder", () => {
    expect(dailyReminder()).toEqual({
      title: "Une dépense aujourd’hui ?".replace(" ?", `${NARROW_NBSP}?`),
      body: "Note-la en 5 secondes.",
    });
  });

  it("the weekly reminder with hors plan: the design's example", () => {
    expect(weeklyReminder(review(18900, 2))).toEqual({
      title: "Le point de la semaine",
      body: eur(
        "189 € dépensés cette semaine, 765,75 € restent jusqu’au 4 janvier. 2 dépenses hors plan à ranger.",
      ),
    });
  });

  it("the weekly reminder: one hors plan, then none (the second sentence dropped)", () => {
    expect(weeklyReminder(review(18900, 1)).body).toBe(
      eur(
        "189 € dépensés cette semaine, 765,75 € restent jusqu’au 4 janvier. 1 dépense hors plan à ranger.",
      ),
    );
    expect(weeklyReminder(review(18900, 0)).body).toBe(
      eur("189 € dépensés cette semaine, 765,75 € restent jusqu’au 4 janvier."),
    );
  });

  it("the weekly reminder with nothing left: no remaining clause", () => {
    expect(weeklyReminder(review(18900, 0, -1200)).body).toBe(
      eur("189 € dépensés cette semaine."),
    );
    expect(weeklyReminder(review(18900, 0, 0)).body).toBe(
      eur("189 € dépensés cette semaine."),
    );
  });

  it("the close reminder names the month that ended", () => {
    expect(closeReminder("2026-11" as MonthKey)).toEqual({
      title: "Novembre est terminé",
      body: "Clôture-le en 10 secondes.",
    });
  });

  it("the fixed strings: channels, permission, rows", () => {
    expect(NOTIFICATIONS_COPY).toMatchObject({
      channels: { reminders: "Rappels", close: "Clôture du mois" },
      permission: {
        title: "Des rappels ?".replace(" ?", `${NARROW_NBSP}?`),
        body: "Un rappel le soir si tu n’as rien noté, le point du dimanche et la clôture du mois. Tu peux les régler dans Réglages.",
        enable: "Activer les rappels",
        later: "Pas maintenant",
      },
      denied: "Les notifications sont désactivées pour Pocket.",
      allow: "Autoriser",
      openSettings: "Ouvrir les réglages",
      section: "Rappels",
      rows: {
        daily: "Rappel du soir",
        weekly: "Point de la semaine",
        close: "Clôture du mois",
      },
      timePicker: "Heure du rappel",
      day: "Jour",
      time: "Heure",
      web: "Les rappels se règlent dans l’appli Android.",
    });
  });
});

describe("Réglages' reminder rows", () => {
  it("their subtitles", () => {
    expect(reminderRowText("daily", DEFAULT_REMINDERS)).toBe(
      "À 20:30, si rien n’est noté",
    );
    expect(reminderRowText("weekly", DEFAULT_REMINDERS)).toBe(
      "Dimanche à 19:00",
    );
    expect(
      reminderRowText("weekly", {
        ...DEFAULT_REMINDERS,
        weeklyDay: 1,
        weeklyTime: "08:15",
      }),
    ).toBe("Lundi à 08:15");
    expect(reminderRowText("close", DEFAULT_REMINDERS)).toBe(
      "Le lendemain de la fin du mois",
    );
  });

  it("spoken, on and off", () => {
    expect(reminderRowSpoken("daily", DEFAULT_REMINDERS)).toBe(
      "Rappel du soir, activé, à 20 heures 30, si rien n’est noté.",
    );
    expect(reminderRowSpoken("weekly", DEFAULT_REMINDERS)).toBe(
      "Point de la semaine, activé, dimanche à 19 heures.",
    );
    expect(
      reminderRowSpoken("daily", { ...DEFAULT_REMINDERS, dailyTime: "01:05" }),
    ).toBe("Rappel du soir, activé, à 1 heure 5, si rien n’est noté.");
    expect(reminderRowSpoken("close", DEFAULT_REMINDERS)).toBe(
      "Clôture du mois, activé, le lendemain de la fin du mois.",
    );
    expect(
      reminderRowSpoken("weekly", {
        ...DEFAULT_REMINDERS,
        weeklyEnabled: false,
      }),
    ).toBe("Point de la semaine, désactivé.");
  });
});
