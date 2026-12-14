// What the backup rows and the close's offer say (backup.md § States;
// 09-content § Settings: Synchronisation, § Month close).
import { formatDayMonth, type IsoDate } from "@pocket/shared";
import { SAFETY_COPY as C } from "./copy";

const DAY_MS = 86_400_000;

const dayNumber = (d: IsoDate): number => Date.parse(`${d}T00:00:00Z`) / DAY_MS;

/** _Sauvegarde chiffrée_'s value: _Dernière : le 1er déc._ or _Jamais_. */
export function backupRowValue(savedOn: IsoDate | null): string {
  return savedOn === null
    ? C.never
    : `Dernière : le ${formatDayMonth(savedOn)}`;
}

/**
 * The close's line: _Dernière sauvegarde : il y a 34 jours._, or _Aucune
 * sauvegarde pour l’instant._ Saved today (or on a day the clock is now
 * before): _aujourd’hui_, never _il y a 0 jours_; the day before: _hier_,
 * never _il y a 1 jour_.
 */
export function closeBackupLine(
  savedOn: IsoDate | null,
  today: IsoDate,
): string {
  if (savedOn === null) return C.noBackupYet;
  const days = Math.round(dayNumber(today) - dayNumber(savedOn));
  if (days <= 0) return "Dernière sauvegarde : aujourd’hui.";
  if (days === 1) return "Dernière sauvegarde : hier.";
  return `Dernière sauvegarde : il y a ${days} jours.`;
}
