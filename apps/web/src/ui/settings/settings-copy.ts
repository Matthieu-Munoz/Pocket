// Réglages on the web (settings.md): its strings, from 09-content § Settings
// and § Notifications, export, web, and the pure wording of the start day.
import {
  ACCOUNT_MONTH_COPY,
  ACCOUNT_START_OPTIONS,
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  capitalize,
  changeStartDay,
  type DateRange,
  dayOrdinal,
  formatRange,
  frenchClock,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthName,
  NARROW_NBSP,
  NBSP,
  POCKET_TIME_ZONE,
  parseIsoDate,
  parseMonthKey,
  spokenRange,
} from "@pocket/shared";

export const SETTINGS_COPY = {
  title: "Réglages",
  /** Compact only: back to Accueil (settings.md § Android layout, system-components § Top app bars). */
  back: "Retour",
  sections: { budget: "Budget", reminders: "Rappels", data: "Mes données" },
  startDay: ACCOUNT_MONTH_COPY.label,
  firstOfMonth: "Le 1er du mois",
  otherDay: "Un autre jour",
  defaultAccount: "Compte par défaut",
  remindersWeb: "Les rappels se règlent dans l’appli Android.",
  privacy: "Confidentialité",
  /** Under a row that needs the connection, offline. */
  onlineOnly: "Disponible en ligne",
  /** The phone's row (the sidebar and rail say _App Android_). */
  downloadApp: "Télécharger l’appli Android",
  exportAll: "Exporter toutes tes données",
  exportCsv: "Exporter en CSV",
  exportJson: "Exporter en JSON",
  preparing: "Préparation de l’export…",
  /** Under the exports (backup.md; Android's PlainExportNote): the export isn't encrypted. */
  plainWarning: "Ce fichier est lisible par qui l’ouvre.",
  ready: "Export prêt",
  failed: "L’export n’a pas abouti.",
  retry: "Réessayer",
  save: "Enregistrer",
  cancel: "Annuler",
  confirmTitle: `Changer le début du mois${NARROW_NBSP}?`,
  change: "Changer",
} as const;

/** `1er`, `5`: a day of the month in running text (R23). */
const dayWord = dayOrdinal;

/**
 * _Le 1er du mois_, _Le 2_ … _Le 31_: the start day's select, the accounts'
 * own days (account-month.ts; WP-20) without _Comme le budget_.
 */
export const START_DAY_OPTIONS = ACCOUNT_START_OPTIONS.filter(
  (o) => o.value !== ACCOUNT_START_OPTIONS[0]?.value,
);

/** The day the months start on from now on (the last rule's). */
export function latestStartDay(rules: readonly MonthStartRule[]): number {
  return rules.at(-1)?.startDay ?? 5;
}

/** _Le 5_, _Le 1er_: the start day control's value. */
export function startDayLabel(day: number): string {
  return `Le ${dayWord(day)}`;
}

/** _Début du mois, le 5._ (09-content § Settings, spoken). */
export function startDaySpoken(day: number): string {
  return `${SETTINGS_COPY.startDay}, le ${dayWord(day)}.`;
}

function monthTitle(month: MonthKey): string {
  return capitalize(monthName(parseMonthKey(month)[1], "long"));
}

/** _Décembre : 5 déc. → 4 janv._, under the start day (today's budget month). */
export function startDayRange(rules: MonthStartRule[], today: IsoDate): string {
  const month = budgetMonthOf(today, rules);
  return `${monthTitle(month)}${NBSP}: ${formatRange(budgetMonthRange(month, rules))}`;
}

/**
 * The rules without one that repeats the day of the rule before it, as the
 * server stores them (services/settings.ts): the first rule always stays.
 */
export function withoutRepeats(rules: MonthStartRule[]): MonthStartRule[] {
  return rules.filter(
    (rule, i) => i === 0 || rules[i - 1]?.startDay !== rule.startDay,
  );
}

/** _du 5 au 31 janvier_ within a month, _du 5 décembre au 4 janvier_ across two. */
function rangePhrase(range: DateRange): string {
  const [y1, m1, d1] = parseIsoDate(range.start);
  const [y2, m2, d2] = parseIsoDate(range.end);
  if (y1 === y2 && m1 === m2) {
    return `du ${dayWord(d1)} au ${dayWord(d2)} ${monthName(m2, "long")}`;
  }
  return spokenRange(range);
}

/**
 * The start day dialog's live sentence, pinned above _Enregistrer_ (settings.md
 * § Start day; patterns § Computed results): the day kept, _Décembre ira du 5
 * décembre au 4 janvier._; another day, the confirm dialog's sentence naming
 * the transition month, from the rules `POST settings/start-day` will store.
 */
export function startDayPreview(
  rules: MonthStartRule[],
  today: IsoDate,
  day: number,
): { changed: boolean; sentence: string } {
  const current = budgetMonthOf(today, rules);
  if (day === latestStartDay(rules)) {
    return {
      changed: false,
      sentence: `${monthTitle(current)} ira ${rangePhrase(budgetMonthRange(current, rules))}.`,
    };
  }
  const next = addMonths(current, 1);
  const after = withoutRepeats(changeStartDay(rules, today, day));
  return {
    changed: true,
    sentence: `${monthTitle(current)} garde ses dates. ${monthTitle(next)} ira ${rangePhrase(budgetMonthRange(next, after))}, puis chaque mois commencera le ${dayWord(day)}.`,
  };
}

/** _14:32_: a time of day in Paris (the owner's clock). */
export function parisClock(at: Date): string {
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: POCKET_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("hour")}:${get("minute")}`;
}

/** The web's footer: _Pocket 0.1.0, synchronisé à 14:32_ (settings.md § App update). */
export function footerText(version: string, syncedAt: Date): string {
  return `Pocket ${version}, synchronisé à ${frenchClock(parisClock(syncedAt))}`;
}
