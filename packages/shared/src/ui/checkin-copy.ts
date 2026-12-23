// Point de la semaine's words as locked (D14.1), once for both apps, in the
// prototype's wording (docs/design/prototypes/cloture-point/app.js; 09-content
// § Weekly check-in). `CHECKIN_COPY` (./checkin.ts) keeps what the lock keeps;
// these are the slips, the pocket with its days, the week's lists and the
// correction sheet. Amounts arrive formatted, days and months as words.
import { NARROW_NBSP, NBSP } from "../format/money";
import { dayOrdinal } from "../format/words";

export const POINT_COPY = {
  title: "Point de la semaine",
  /** _Du 7 au 13 décembre_ (a week across two months isn't drawn by the lock). */
  period: (fromDay: number, toDay: number, month: string) =>
    `Du ${dayOrdinal(fromDay)} au ${dayOrdinal(toDay)} ${month}`,
  /** Once done: _Fait dimanche à 19:05_. */
  doneAt: (day: string, time: string) => `Fait ${day} à ${time}`,

  // The balance slip
  balanceSlip: "Compte courant",
  balanceTitle: `Ta banque affiche ce solde${NARROW_NBSP}?`,
  balanceSub: "Compte courant, dans Pocket",
  yes: "Oui",
  fix: "Non, corriger",
  later: "Plus tard",

  // A purchase's slip
  /** _Mercredi 10, pas dans ton plan_; _Samedi 12, en espèces, …_. */
  purchaseSub: (Day: string, date: number, how: string | null) =>
    `${Day} ${dayOrdinal(date)}${how ? `, ${how}` : ""}, pas dans ton plan`,
  /** The chips' group. */
  fileIn: "Ranger dans",
  /** On a chip: what the line has left this month. */
  lineLeft: (amount: string) => `reste ${amount}`,
  lineOver: "dépassé",
  /** The last chip: none of the lines fits (owner, 23 December 2026). */
  newLine: "Nouvelle ligne",
  keep: "Laisser hors plan",

  // The pocket
  spentWeek: "Dépensé cette semaine",
  spentOn: (day: string, date: number) => `Dépensé ${day} ${dayOrdinal(date)}`,
  /** The yellow key: what has no line yet. */
  toSort: (amount: string) => `${amount} à ranger`,
  remaining: "reste à dépenser",
  perDay: "par jour",
  backToWeek: "Revenir à la semaine",
  dayReader: "Jour",
  readerValue: (day: string | null, amount: string) =>
    `${day ?? "toute la semaine"}, ${amount}`,

  // Under the pocket
  dayTitle: (Day: string, date: number, month: string) =>
    `${Day} ${dayOrdinal(date)} ${month}`,
  nothingSpent: "Rien dépensé.",
  toSortTag: "à ranger",
  unplannedTag: "hors plan",
  purchases: "Tes achats",
  weekBudget: "Budget de la semaine",
  ofBudget: (spent: string, budget: string) => `${spent} sur ${budget}`,
  overBy: (amount: string) => `${amount} de plus`,
  left: (amount: string) => `reste ${amount}`,
  nextWeek: "La semaine prochaine",
  automatic: "automatique",
  willRemain: (amount: string) =>
    `Il restera ${amount} sur ton compte courant.`,
  nothingPlanned: "Rien de prévu.",

  // Non, corriger
  fixTitle: "Ta banque affiche",
  inPocket: (amount: string) => `Dans Pocket${NBSP}: ${amount}`,
  diffPocket: (amount: string, less: boolean) =>
    `${amount} de ${less ? "moins" : "plus"} que dans Pocket`,
  same: "Le même que dans Pocket",
  fixButton: "Corriger le solde",

  // Snackbars
  filed: (purchase: string, line: string) => `${purchase} dans ${line}`,
  kept: (purchase: string) => `${purchase} reste hors plan`,
  checked: "Solde vérifié",
  corrected: (amount: string) => `Solde corrigé de ${amount}`,
} as const;
