// À venir's words the shared OUTLOOK_COPY doesn't hold (findings ledger
// WM7, RC14): the web screen's own, beside the lock's.

export const AHEAD_WEB_COPY = {
  /** The loading state's spoken line. */
  loading: "Chargement…",
  /** The undo on a saved project's snackbar. */
  undo: "Annuler",
  /** The project sheet's pot account (the lock has one account only). */
  savingsAccount: "Compte d’épargne",
  /** _sur 155 €_: what the current month plans, under what it has spent. */
  of: (amount: string) => `sur ${amount}`,
  /** The bold head of the sheet's lead: _75 € par mois_. */
  perMonth: (amount: string) => `${amount} par mois`,
  /** A spread's margin row: _Marge de mars_. */
  marginOf: (ofMonth: string) => `Marge ${ofMonth}`,
} as const;
