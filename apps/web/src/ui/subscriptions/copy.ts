// Abonnements' screen-only words (findings ledger RC14): the lock's
// (docs/design/prototypes/abonnements/app.js) where SUBSCRIPTIONS_COPY has
// no entry. Everything shared lives in SUBSCRIPTIONS_COPY.

export const SCREEN_COPY = {
  /** The open row's text button and the sheet it opens. */
  otherPrice: "Autre prix",
  /** The price slip when a debit came in lower: _Netflix a baissé_. */
  fell: (name: string) => `${name} a baissé`,
  /** The sheet opened on a row that has since ended. */
  unavailable: "Abonnement indisponible.",
} as const;
