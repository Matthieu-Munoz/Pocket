// The month close's strings only Android says (09-content § Month close,
// § Screen copy; month-close.md § Copy). Every other close label is
// `@pocket/shared`'s `CLOSE_COPY`, the one both apps read (wave 5d,
// decision 7).
export const CLOSE_ANDROID_COPY = {
  close: "Clôture",
  online: "Disponible en ligne",
  offline: "Pas de connexion. La clôture se fera en ligne.",
  /**
   * The _Modifié après clôture_ button's TalkBack hint: it opens Activity on
   * _Ajoutée après clôture_ (09-content's _Voir les opérations_ with that
   * filter's words).
   */
  lateChangeHint: "Voir les opérations ajoutées après clôture",
  /**
   * _Hors plan_'s plan in step 2 (09-content § Screen copy: _rien de
   * prévu_, month close; audit C3). The web says it too: it belongs in
   * `CLOSE_COPY` (asked for in the audit round's report).
   */
  nothingPlanned: "rien de prévu",
} as const;
