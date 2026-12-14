// The month close's screen strings on the web (month-close.md § Copy, from
// docs/design/09-content.md § Month close, § Screen copy). The labels and
// sentences both apps show come from @pocket/shared's ui/close.ts
// (`CLOSE_COPY`, wave 5d decision 7); this file only names the web's view
// of them.
import {
  CLOSE_COPY,
  capitalize,
  type MonthKey,
  monthName,
} from "@pocket/shared";

/** The close's labels: the shared `CLOSE_COPY`, under the web's older name. */
export const CLOSE_TEXT = CLOSE_COPY;

/**
 * Closing and reopening with Cloud Sync on (09-content § Month close): the
 * device catches up first; offline they wait for the connection.
 */
export const CLOSE_SYNC_TEXT = {
  catchingUp: "Envoi de tes modifications avant la clôture…",
  onlineOnly: "Disponible en ligne",
} as const;

/** _novembre_. */
export function monthWord(month: MonthKey): string {
  return monthName(Number(month.slice(5, 7)), "long");
}

/** _Clôture de novembre_ (h1). */
export function closeTitle(month: MonthKey): string {
  return `Clôture de ${monthWord(month)}`;
}

/** _Clôturer novembre_. */
export function closeAction(month: MonthKey): string {
  return `Clôturer ${monthWord(month)}`;
}

/** _Rouvrir novembre ?_ */
export function reopenTitle(month: MonthKey): string {
  return `Rouvrir ${monthWord(month)} ?`;
}

/** _Novembre_: the closed summary's title. */
export function summaryTitle(month: MonthKey): string {
  return capitalize(monthWord(month));
}
