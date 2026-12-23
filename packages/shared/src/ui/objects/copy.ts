// The fixed strings of the Pocket objects (docs/design/09-content.md § Home),
import { plural } from "../../format/words";
// for both apps. What depends on the data is in each object's view.
export const OBJECTS_COPY = {
  /** The list every slip is in, and the heading over the slips. */
  toDo: "À faire",
  lines: "Dépenses au fil du mois",
  noLines: "Aucune dépense au fil du mois prévue.",
  addLine: "Ajouter une ligne",
  upcoming: "À venir",
  allMonths: "Voir les mois à venir",
  accounts: "Comptes",
  pages: "Pages de la poche",
  operations: "Voir les opérations",
  test: "Tester un achat",
  /** Behind Add, over _Tester un achat_: what else can be added. */
  addIncome: "Revenu",
  addTransfer: "Virement",
  /** Add's description, with a keyboard: how to reach what a hold offers. */
  addMoreHint: "Flèche haut pour d’autres ajouts",
  askPrice: "Combien coûte-t-il ?",
  addToPlan: "Ajouter au plan",
  alreadyBought: "C’est déjà acheté",
  /** The bill sheet's one row: what is already right most of the time. */
  dateAndAccount: "Date et compte",
} as const;

/** _À faire, 2_: the slips' group, and its hidden heading. */
export const toDoLabel = (waiting: number) =>
  `${OBJECTS_COPY.toDo}, ${waiting}`;

/** _et 2 autres_: the last slip, which opens the list. */
export const moreSlips = (rest: number) =>
  `et ${rest} ${plural(rest, "autre")}`;

/** _Comptes, page 2 sur 2_: a dot of the pocket (`page` from 1). */
export const pageLabel = (name: string, page: number, pages: number) =>
  `${name}, page ${page} sur ${pages}`;
