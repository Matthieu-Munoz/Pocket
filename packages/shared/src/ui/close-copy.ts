// Clôture's words as locked (D14.1), once for both apps, in the prototype's
// wording (docs/design/prototypes/cloture-point/app.js; 09-content § Month
// close). `CLOSE_COPY` (./close.ts) keeps what the lock keeps (Clôture
// d’abord, the sync gate, the late change); these are the slips, the pocket,
// the sharing and the month in detail. Amounts arrive formatted, months as
// words (_novembre_).
import { capitalize } from "../format/dates";
import { NARROW_NBSP, NBSP } from "../format/money";
import { dayOrdinal, plural } from "../format/words";
import { joinAnd, withDe } from "./schedule";

/** The leftover slip's name behind the front one. */
export type LeftoverSlip = "over" | "left" | "none";

const LEFTOVER_SLIP: Record<LeftoverSlip, string> = {
  over: "Ce qui manque",
  left: "Le reste du mois",
  none: "Clôturer",
};

export const CLOTURE_COPY = {
  // The header
  title: (month: string) => `Clôturer ${month}`,
  /** _Du 5 novembre au 4 décembre_. */
  period: (
    fromDay: number,
    fromMonth: string,
    toDay: number,
    toMonth: string,
  ) =>
    `Du ${dayOrdinal(fromDay)} ${fromMonth} au ${dayOrdinal(toDay)} ${toMonth}`,
  /** A closed month's title: _Novembre_. */
  closedTitle: (month: string) => capitalize(month),
  closedOn: (day: number, month: string) =>
    `Clôturé le ${dayOrdinal(day)} ${month}`,
  close: "Fermer",
  back: "Retour",
  moreActions: "Plus d’actions",

  // The pocket
  /** In pencil while a bill isn't confirmed. */
  shouldRemain: "Il devrait rester",
  /** In ink: _Reste de novembre_, _Reste d’avril_. */
  remainOf: (month: string) => `Reste ${withDe(month)}`,
  missed: "Il a manqué",
  marginPlanned: (margin: string) => `sur ${margin} de marge prévue`,
  /** Closed, nothing left. */
  allUsed: "Tout a servi",
  /** Closed with a pot: _Mis dans ta poche Voyage, 6,40 € pour décembre_ (over: _Pris dans…, … sur décembre_). */
  putIn: (pot: string, rest: string | null, month: string, over: boolean) =>
    `${over ? "Pris dans" : "Mis dans"} ta poche ${pot}${rest ? `, ${rest} ${over ? "sur" : "pour"} ${month}` : ""}`,
  catchUp: (month: string) => `À rattraper en ${month}`,
  keptFor: (month: string) => `Gardé pour ${month}`,
  /** Plan's bar with what really happened. */
  split: {
    fixed: "À date fixe",
    everyday: "Au fil du mois",
    savings: "Épargne",
    unplanned: "Hors plan",
  },
  /** The income marker when the month went over. */
  income: "tes revenus",
  splitLabel: (parts: readonly string[], income: string) =>
    `${parts.join(", ")}, sur ${income} de revenus`,

  // The slips
  slipBills: (count: number) => `${count} à confirmer`,
  slipLeftover: (kind: LeftoverSlip) => LEFTOVER_SLIP[kind],
  /** _Prévue le 10 novembre, à confirmer_. */
  due: (when: string) => `Prévue ${when}, à confirmer`,
  validate: (amount: string) => `Valider ${amount}`,
  otherAmount: "Autre montant",
  notPaidIn: (month: string) => `Pas payée en ${month}`,
  billsTitle: `Tu as bien payé ça${NARROW_NBSP}?`,
  billsSub: "Décoche ce qui n’est pas passé",
  changeAmount: (name: string, amount: string) =>
    `${name}, ${amount}, changer le montant`,
  /** The several-bills slip's button, by how many stay ticked. */
  validateBills(ticked: number, all: number): string {
    if (ticked === 0) return "Rien n’est passé";
    if (ticked === all) return `Valider les ${ticked}`;
    if (ticked === 1) return "Valider celle-là";
    return `Valider ces ${ticked}`;
  },
  /**
   * _Valider les N_ failed partway and undoing what it wrote failed too:
   * the bills that stay as answered, by name (D14 XV2). _Tout n’a pas pu
   * être annulé : Loyer et Électricité restent validées, Box non payée._
   */
  rollbackFailed(validated: readonly string[], skipped: readonly string[]) {
    const stay = (names: readonly string[], word: string, verb: boolean) =>
      `${joinAnd(names)} ${verb ? `${plural(names.length, "reste", "restent")} ` : ""}${plural(names.length, word)}`;
    const parts = [
      validated.length ? stay(validated, "validée", true) : null,
      skipped.length ? stay(skipped, "non payée", !validated.length) : null,
    ].filter((p) => p !== null);
    return `Tout n’a pas pu être annulé${NBSP}: ${parts.join(", ")}.`;
  },

  // Sharing what is left
  nothingLeft: "Il ne reste rien à répartir",
  closeMonth: (month: string) => `Clôturer ${month}`,
  whereTo: (amount: string) => `Où vont les ${amount}${NARROW_NBSP}?`,
  whereFrom: (amount: string) => `Où prendre les ${amount}${NARROW_NBSP}?`,
  whereToGroup: "Où va le reste",
  whereFromGroup: "Où prendre ce qui manque",
  /** The next month's choice: _En décembre_. */
  inMonth: (month: string) => `En ${month}`,
  /** Under it: _+4 € par jour_ (over: _−4 €_). */
  perDay: (amount: string, over: boolean) =>
    `${over ? "−" : "+"}${amount} par jour`,
  /** Under it once a pot takes part: _6,40 € de plus_. */
  restChange: (amount: string, over: boolean) =>
    `${amount} ${over ? "de moins" : "de plus"}`,
  potLabel: (pot: string, balance: string) => `${pot}, ${balance}`,
  goal: (amount: string) => `sur ${amount}`,
  less: "Moins",
  more: "Plus",
  /** The sheet that takes the share typed: its title, over _sur 126,40 €_. */
  shareTitle: "Montant pour la poche",
  noChoice: "Choisis d’abord une poche ou décembre",

  // Novembre en détail
  detailTitle: (month: string) => `${capitalize(month)} en détail`,
  incomeRow: "Revenus",
  carriedTo: (month: string) => `Reporté sur ${month}`,
  notThisMonth: "pas ce mois-ci",
  carries: (amount: string, month: string) => `${amount} passent en ${month}`,
  toConfirm: "à confirmer",
  /** Over what moved between the review and _Clôturer_ (`closeChangeTexts`). */
  changed: "Ce qui a changé",
  /** One line under the sum: _Pharmacie, 12 €, ajoutée le 8 décembre : comptée en décembre._ */
  late: (name: string, amount: string, date: string, month: string) =>
    `${name}, ${amount}, ajoutée le ${date}${NBSP}: comptée en ${month}.`,

  // The closed month
  toMove: (amount: string, over: boolean) =>
    `${amount} à virer ${over ? "sur ton compte" : "dans la poche"}`,
  done: "C’est fait",
  potGoal: (pot: string, goal: string) => `${pot}, sur ${goal}`,
  seeReports: "Voir dans les rapports",
  /** The month isn't over: back to the one that is lived. */
  seeCurrent: "Voir le mois en cours",
  /** _Rouvre d’abord décembre_, then: to that month's close. */
  seeBlocking: "Voir",
  reopen: (month: string) => `Rouvrir ${month}`,
  reopenTitle: (month: string) => `Rouvrir ${month}${NARROW_NBSP}?`,
  reopenBody: (transfer: string | null) =>
    transfer
      ? `Le virement de ${transfer} est annulé et le reste est recalculé.`
      : "Le reste est recalculé.",
  reopenButton: "Rouvrir",
  cancel: "Annuler",

  // Autre montant
  paidTitle: (name: string) => `Montant payé, ${name}`,
  amountField: "Montant en euros",
  diffPlanned: (amount: string, more: boolean) =>
    `${amount} de ${more ? "plus" : "moins"} que prévu`,
  validateButton: "Valider",
  erase: "Effacer",

  // Snackbars
  closedSnack: (month: string, transfer: string | null) =>
    `${capitalize(month)} clôturé${transfer ? `, ${transfer} à virer` : ""}`,
  paidSnack: (name: string, amount: string) => `${name}, ${amount}`,
  notPaidSnack: (name: string, month: string) => `${name}, pas en ${month}`,
  /** After _C’est fait_: _126,40 € dans ta poche Voyage_, or back to the account. */
  movedSnack: (amount: string, pot: string | null) =>
    pot ? `${amount} dans ta poche ${pot}` : `${amount} sur ton compte courant`,
} as const;
