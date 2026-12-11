// Add's words, from docs/design/09-content.md (§ Copy library, § Flow copy:
// Add and transactions, § Screen copy: Add), written with French
// typography (R1): U+00A0 before `:` and `€`, U+202F inside « » and before ?.
import {
  type MonthKey,
  monthName,
  NARROW_NBSP,
  NBSP,
  parseMonthKey,
} from "@pocket/shared";

export const ADD_COPY = {
  // § Navigation and titles / § Flow copy: content descriptions
  title: {
    expense: "Nouvelle dépense",
    income: "Nouveau revenu",
    transfer: "Nouveau virement",
    refund: "Nouveau remboursement",
  },
  editTitle: {
    expense: "Modifier la dépense",
    income: "Modifier le revenu",
    transfer: "Modifier le virement",
    refund: "Modifier la dépense",
  },
  // § Controls: Add, type switch
  typeGroup: "Type",
  types: { expense: "Dépense", income: "Revenu", transfer: "Virement" },
  close: "Fermer",
  // § Buttons / § Screen copy
  save: "Enregistrer",
  saveEdit: "Enregistrer les modifications",
  // keypad spoken labels
  keys: {
    comma: "Virgule",
    doubleZero: "Double zéro",
    back: "Effacer",
    clear: "Tout effacer",
  },
  maxHelper: "Montant maximum : 99 999,99 €",
  amountNone: "Montant : aucun",
  amountSpoken: (spoken: string) => `Montant : ${spoken}`,
  // Line picker
  lineGroup: "Ligne",
  unplanned: "Hors plan",
  unplannedCaption: "Hors plan si aucune ligne n’est choisie",
  noLines: "Aucune ligne pour l’instant. La dépense sera hors plan.",
  other: "Autre…",
  allLines: "Toutes les lignes",
  searchLine: "Rechercher une ligne",
  noLineFor: (q: string) => `Aucune ligne pour « ${q} »`,
  lineCount: (n: number) => `${n} ligne${n > 1 ? "s" : ""}`,
  selected: "sélectionnée",
  dueToday: "à valider aujourd’hui",
  // Quick add, screen 1 and screen 2 (§ Screen copy: Add)
  next: "Suivant",
  back: "Retour",
  what: `C’était quoi${NARROW_NBSP}?`,
  create: (name: string) => `Créer «${NARROW_NBSP}${name}${NARROW_NBSP}»`,
  lineButton: "Ligne…",
  noName: "Sans nom, hors plan",
  /** A row's trailing text: what's left on its line (_reste 13 €_). */
  left: (amount: string) => `reste ${amount}`,
  /** Spoken over its plan: _20 euros de dépassement_. */
  over: (amount: string) => `${amount} de dépassement`,
  /** The spoken action ending a screen 2 row (a tap saves). */
  rowSave: "enregistrer",
  // The snackbar after a save from screen 2: where the money went.
  savedLeft: (line: string, amount: string) =>
    `${line}${NBSP}: reste ${amount}`,
  savedOver: (line: string, amount: string) =>
    `${line}${NBSP}: ${amount} de dépassement`,
  /** A due line confirmed by the save: _Électricité validée : 71,20 €_ (09-content § Snackbars). */
  savedDue: (line: string, amount: string) =>
    `${line} validée${NBSP}: ${amount}`,
  /** _Boulangerie enregistrée_ (expense, refund) / _Vinted enregistré_ (income). */
  savedName: (name: string, income: boolean) =>
    `${name} enregistré${income ? "" : "e"}`,
  // Emoji (§ Screen copy: Add)
  changeEmoji: "Changer l’émoji",
  emojiTitle: "Émoji",
  noEmoji: "Aucun émoji",
  emojiSearch: "Rechercher un émoji",
  emojiRecent: "Récents",
  emojiNoneFor: (query: string) => `Aucun émoji pour « ${query} »`,
  // Entry options
  account: "Compte",
  date: "Date",
  /** The description, named _Note_ in Add (quick add § Screen 2). */
  description: "Note",
  descriptionPlaceholder: "Ajouter une note",
  tags: "Étiquettes",
  tagPlaceholder: "Ajouter une étiquette",
  moreOptions: "Plus d’options",
  refund: "Remboursement",
  /** § Glossary, Spend from a pot: the switch on Add; its sheet's title. */
  payWithPot: "Payé avec la poche…",
  countsForLabel: "Compte pour",
  // § Flow copy, Forms: _Terminé_ (finish a page) ends the options sheet (D31)
  done: "Terminé",
  countsFor: (month: MonthKey) =>
    `Compte pour ${monthName(parseMonthKey(month)[1], "long")}`,
  today: "Aujourd’hui",
  yesterday: "Hier",
  otherDate: "Autre date…",
  from: "De",
  to: "Vers",
  // § Snackbars
  saved: {
    expense: "Dépense enregistrée",
    income: "Revenu enregistré",
    transfer: "Virement enregistré",
    refund: "Remboursement enregistré",
  },
  savedOffline: "Enregistrée sur le téléphone. Envoi dès que possible.",
  undo: "Annuler",
  // § Confirmation dialogs
  discardTitle: "Abandonner les modifications ?",
  discard: "Abandonner",
  keepEditing: "Continuer l’édition",
  // field labels used as spoken prefixes (_Compte : carte titres-restaurant_)
  spokenField: (field: string, value: string) => `${field} : ${value}`,
  ok: "OK",
} as const;
