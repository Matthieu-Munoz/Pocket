import {
  type IsoDate,
  type MonthKey,
  parseIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import type { Reminders } from "../domain/settings";
import { capitalize, monthName, weekDayName } from "../format/dates";
import { NARROW_NBSP } from "../format/money";
import { frenchClock } from "../format/time";
import { dayOrdinal, plural } from "../format/words";

/** A notification's two lines. */
export type NotificationText = { title: string; body: string };

/** The reminders' fixed strings: channels, the permission flow and Réglages. */
export const NOTIFICATIONS_COPY = {
  /** Android notification channels, created at first launch. */
  channels: { reminders: "Rappels", close: "Clôture du mois" },
  /** The explanation dialog when setup finishes on Android (never at first launch). */
  permission: {
    title: `Des rappels${NARROW_NBSP}?`,
    body: "Un rappel le soir si tu n’as rien noté, le point du dimanche et la clôture du mois. Tu peux les régler dans Réglages.",
    enable: "Activer les rappels",
    later: "Pas maintenant",
  },
  /** The permission row in Réglages, above the switches. */
  denied: "Les notifications sont désactivées pour Pocket.",
  /** Its action while the permission is undecided. */
  allow: "Autoriser",
  /** Its action once refused (the app's system notification settings). */
  openSettings: "Ouvrir les réglages",
  /** Réglages' section. */
  section: "Rappels",
  rows: {
    daily: "Rappel du soir",
    weekly: "Point de la semaine",
    close: "Clôture du mois",
  },
  /** The daily row's time picker. */
  timePicker: "Heure du rappel",
  /** The weekly row's sheet: its two fields. */
  day: "Jour",
  time: "Heure",
  /** Réglages on the web. */
  web: "Les rappels se règlent dans l’appli Android.",
} as const;

/** _Rappel du soir_, only on a day nothing was logged. Opens Add. */
export function dailyReminder(): NotificationText {
  return {
    title: `Une dépense aujourd’hui${NARROW_NBSP}?`,
    body: "Note-la en 5 secondes.",
  };
}

/**
 * The weekly check-in's notification: _Le point de la semaine_ / _Fais le
 * point sur ta semaine. Des dépenses hors plan sont à ranger._ No amount
 * and no count, so a lock screen shows nothing private. Opens the check-in.
 */
export function weeklyReminder(review: {
  unplanned: readonly unknown[];
}): NotificationText {
  let body = "Fais le point sur ta semaine.";
  if (review.unplanned.length > 0) {
    body += " Des dépenses hors plan sont à ranger.";
  }
  return { title: "Le point de la semaine", body };
}

/** The month that just ended: _Novembre est terminé_ / _Clôture-le en 10 secondes._ Opens its close. */
export function closeReminder(month: MonthKey): NotificationText {
  const [, m] = parseMonthKey(month);
  return {
    title: `${capitalize(monthName(m, "long"))} est terminé`,
    body: "Clôture-le en 10 secondes.",
  };
}

/** _4 janvier_, _1er février_. */
function _dayMonth(date: IsoDate): string {
  const [, month, day] = parseIsoDate(date);
  return `${dayOrdinal(day)} ${monthName(month, "long")}`;
}

export type ReminderKind = "daily" | "weekly" | "close";

/**
 * A reminder row's subtitle: _À 20:30, si rien n’est noté_, _Dimanche à
 * 19:00_, _Le lendemain de la fin du mois_.
 */
export function reminderRowText(
  kind: ReminderKind,
  reminders: Reminders,
): string {
  switch (kind) {
    case "daily":
      return `À ${frenchClock(reminders.dailyTime)}, si rien n’est noté`;
    case "weekly":
      return `${capitalize(weekDayName(reminders.weeklyDay))} à ${frenchClock(reminders.weeklyTime)}`;
    case "close":
      return "Le lendemain de la fin du mois";
  }
}

/** _20 heures 30_, _19 heures_, _1 heure 5_. */
function spokenTime(time: string): string {
  const [h = 0, m = 0] = time.split(":").map(Number);
  const hours = `${h} ${plural(h, "heure")}`;
  return m === 0 ? hours : `${hours} ${m}`;
}

/**
 * A reminder row, spoken: _Rappel du soir, activé, à 20 heures 30, si rien
 * n’est noté._, _Point de la semaine, activé, dimanche à 19 heures._,
 * _Clôture du mois, activé, le lendemain de la fin du mois._; off, the same
 * with _désactivé_ (ledger MF-2: the row still shows its time).
 */
export function reminderRowSpoken(
  kind: ReminderKind,
  reminders: Reminders,
): string {
  const name = NOTIFICATIONS_COPY.rows[kind];
  const enabled =
    kind === "daily"
      ? reminders.dailyEnabled
      : kind === "weekly"
        ? reminders.weeklyEnabled
        : reminders.closeEnabled;
  // Off, the row still shows its time: the name keeps it (label in name).
  const state = enabled ? "activé" : "désactivé";
  switch (kind) {
    case "daily":
      return `${name}, ${state}, à ${spokenTime(reminders.dailyTime)}, si rien n’est noté.`;
    case "weekly":
      return `${name}, ${state}, ${weekDayName(reminders.weeklyDay)} à ${spokenTime(reminders.weeklyTime)}.`;
    case "close":
      return `${name}, ${state}, le lendemain de la fin du mois.`;
  }
}
