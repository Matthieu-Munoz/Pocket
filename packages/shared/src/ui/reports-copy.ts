// Rapports' words, once for both apps (D14.1, D14.2), in the locked
// prototype's wording (docs/design/prototypes/rapports/app.js; 09-content
// § Screen copy, Rapports). Amounts arrive formatted (integer cents through
// formatMoney); months arrive as words (_juillet_). The sentences built from
// the months themselves are the view model's, from these words.
import { NBSP } from "../format/money";
import { plural } from "../format/words";
import { withDe } from "./schedule";

/** _2 156 € dépensés_ for a closed month, _par mois_ over several, _jusqu’ici_ for one still open. */
export type SpentMode = "average" | "closed" | "open";

export const REPORTS_COPY = {
  title: "Rapports",
  /** The compact header's arrow (Rapports opens from Plan). */
  back: "Retour au plan",
  /** The columns' slider. */
  reader: "Mois",
  /** The × that comes back to every month. */
  backToAll: "Revenir à tous les mois",

  // The pocket
  /** _Épargné de juillet à novembre_, _Épargné d’août à novembre_. */
  savedRange: (from: string, to: string) => `Épargné ${withDe(from)} à ${to}`,
  /** _Épargné en octobre_, while a month is read. */
  savedIn: (month: string) => `Épargné en ${month}`,
  /** _400 € par mois, 16 % de tes revenus_. */
  perMonthShare: (amount: string, percent: number) =>
    `${amount} par mois, ${percent}${NBSP}% de tes revenus`,
  /** A closed month read: _19 % de tes revenus, ton meilleur mois_. */
  monthShare: (percent: number, best: boolean) =>
    `${percent}${NBSP}% de tes revenus${best ? ", ton meilleur mois" : ""}`,
  /** The month in progress, read: _En cours, 300 € prévus_. */
  current: (planned: string) => `En cours, ${planned} prévus`,
  /** A month still to close, read. */
  notClosed: (planned: string) => `Pas encore clôturé, ${planned} prévus`,
  /** The yellow key under the columns: _dont 592,40 € de restes du mois_ (one month: _de reste du mois_). */
  leftovers: (amount: string, several: boolean) =>
    `dont ${amount} ${several ? "de restes du mois" : "de reste du mois"}`,
  /** The slider's value text. */
  readerValue: (month: string | null, saved: string) =>
    `${month ?? "tous les mois clôturés"}, ${saved} épargnés`,

  // A month to close, the first month
  /** _Novembre est à clôturer_ (capitalised month). */
  toClose: (Month: string) => `${Month} est à clôturer`,
  countsAfter: "Il comptera ensuite ici",
  close: "Clôturer",
  /** _Ton premier rapport arrive quand tu clôtures décembre_. */
  firstReport: (month: string) =>
    `Ton premier rapport arrive quand tu clôtures ${month}`,
  seeCurrent: "Voir le mois en cours",

  // Où sont passés tes 2 580 €
  where: (income: string) => `Où sont passés tes ${income}`,
  perMonth: "par mois",
  /** The four bars, by their kind. */
  bars: {
    fixed: "À date fixe",
    everyday: "Au fil du mois",
    unplanned: "Hors plan",
    saved: "Épargné",
  },
  /** Beside a bar more than 10 % away from the average. */
  usual: (amount: string) => `d’habitude ${amount}`,
  /** A bar's spoken name: _Hors plan, 484 € par mois_, _…, d’habitude 484 €_. */
  barLabel: (
    name: string,
    amount: string,
    perMonth: boolean,
    usual: string | null,
  ) =>
    `${name}, ${amount}${perMonth ? " par mois" : ""}${usual ? `, d’habitude ${usual}` : ""}`,
  spent: (amount: string, mode: SpentMode) =>
    `${amount} dépensés${mode === "average" ? " par mois" : mode === "open" ? " jusqu’ici" : ""}`,
  /** _30 € gardés pour décembre_. */
  keptFor: (amount: string, month: string) => `${amount} gardés pour ${month}`,
  /** The same when a part of it went further: _31,02 € gardés_. */
  kept: (amount: string) => `${amount} gardés`,
  /** On its own line, a late change past the next month: _1,02 € ajoutés à décembre_. */
  lateInto: (amount: string, month: string, added: boolean) =>
    added
      ? `${amount} ajoutés à ${month}`
      : `${amount} retirés ${withDe(month)}`,
  /** _60 € venaient de septembre_: a month that went over took last month's. */
  cameFrom: (amount: string, month: string) =>
    `${amount} venaient ${withDe(month)}`,
  /** A month that went over, with nothing kept from the one before. */
  overIncome: (amount: string) => `${amount} dépensés de plus que tes revenus`,
  /** The sentence under the bars: its parts, joined, with a full stop. */
  foot: (parts: readonly string[]) => `${parts.join(", ")}.`,
  /** Under Épargné's opened bar: what months left and went to a pot. */
  leftoverRow: "Restes du mois",
  /** A line's plan beside its amount, when they differ. */
  planned: (amount: string) => `sur ${amount}`,
  seeOperations: "Voir les opérations",
  seeMonth: (month: string) => `Voir ${month} dans Activité`,

  // Ce qui n’était pas prévu
  unplannedTitle: "Ce qui n’était pas prévu",
  /** _**83 % de ta marge** y passe._; over 100: one plain sentence. */
  marginShare: (percent: number): { bold: string; rest: string } =>
    percent > 100
      ? { bold: "", rest: "Plus que toute ta marge y passe." }
      : { bold: `${percent}${NBSP}% de ta marge`, rest: " y passe." },
  oneOffs: "Achats ponctuels",
  /** _21 en 5 mois_. */
  oneOffsMeta: (count: number, months: number) => `${count} en ${months} mois`,
  /** _4 mois sur 5_. */
  habitMeta: (months: number, closed: number) => `${months} mois sur ${closed}`,
  planButton: (amount: string) => `Prévoir ${amount} par mois`,
  /** Once planned: _440 € par mois dans ton plan dès janvier._ */
  inPlanFrom: (amount: string, month: string) =>
    `${amount} par mois dans ton plan dès ${month}.`,
  notPlannedIn: (month: string) => `Pas prévu en ${month}`,
  /** After the four largest: _2 autres_. */
  others: (count: number) => `${count} ${plural(count, "autre")}`,
  lateAdded: (amount: string) => `Dont ${amount} ajoutés après la clôture.`,

  // Prévoir
  planOneOffsTitle: "Prévoir les imprévus",
  planTitle: (name: string) => `Prévoir ${name}`,
  /** The surprises line's name, created by _Prévoir_ on _Achats ponctuels_. */
  surprisesLine: "Imprévus",
  perMonthFrom: (month: string) => `Par mois, dès ${month}`,
  less: "Moins",
  more: "Plus",
  marginMoves: (from: string, to: string) =>
    `Ta marge prévue passe de ${from} à ${to}.`,
  addToPlan: "Ajouter au plan",
  later: "Plus tard",
  closeSheet: "Fermer",
  /** _Imprévus, 440 € par mois dès janvier_. */
  plannedSnack: (name: string, amount: string, month: string) =>
    `${name}, ${amount} par mois dès ${month}`,
  undo: "Annuler",
} as const;
