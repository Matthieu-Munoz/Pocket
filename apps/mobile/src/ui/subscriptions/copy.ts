// Abonnements' words on Android that the shared `SUBSCRIPTIONS_COPY` doesn't
// hold (AS-12b): the screen's own leftovers, from 09-content § Screen copy,
// Abonnements, and the spoken frequencies. Everything else is shared (RW6).

export const SUBSCRIPTIONS_SCREEN = {
  /** _Netflix a baissé_ (the shared `rose` is the rise). */
  fell: (name: string) => `${name} a baissé`,
  /** _15,49 € le 4 janvier_: the corrected price and its day. */
  priceOn: (amount: string, day: string) => `${amount} le ${day}`,
  /** Every subscription is stopped. */
  noneRunning: "Aucun abonnement en cours.",
  /** The tray, stopping after the next payment: _30 € restent à payer._ */
  leftToPay: (amount: string) => `${amount} restent à payer.`,
  otherPrice: "Autre prix",
  /** The sheet's amount, over the keypad. */
  amount: "Montant",
  /** A bill already in the plan has the name: add another anyway. */
  createAnother: "Créer un autre abonnement",
  /** Without a next date: _24 € de plus par an_. */
  perYearChange: (amount: string, more: boolean) =>
    `${amount} de ${more ? "plus" : "moins"} par an`,
  unavailable: "Abonnement indisponible.",
  /** A bill with no day of its own: the shared `inPlan` without _le 15_. */
  inPlanNoDay: (amount: string) => `Déjà dans ton plan, ${amount}`,
} as const;

/** The frequency after an amount, in words (`spokenFrequency`). */
export const SUBSCRIPTIONS_SPOKEN = {
  perYear: "par an",
  once: "une fois",
  everyMonths: (n: string) => `tous les ${n} mois`,
} as const;
