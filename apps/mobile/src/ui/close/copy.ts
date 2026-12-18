// The month close's strings only Android says (09-content § Month close,
// § Screen copy; month-close.md § Copy). Every other close label is
// `@pocket/shared`'s `CLOSE_COPY`, the one both apps read (wave 5d,
// decision 7).
export const CLOSE_ANDROID_COPY = {
  close: "Clôture",
  online: "Disponible en ligne",
  offline: "Pas de connexion. Tu pourras clôturer une fois en ligne.",
  /**
   * The _Modifié après clôture_ button's TalkBack hint: it opens Activity on
   * _Ajoutée après clôture_ (09-content's _Voir les opérations_ with that
   * filter's words).
   */
  lateChangeHint: "Voir les opérations ajoutées après clôture",
  /** Point's _Non, corriger_: a bank balance below zero (09-content). */
  negativeBalance: "Solde négatif",
} as const;
