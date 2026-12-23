// À venir's words, once for both apps (RW6, RC14), in the locked prototype's
// wording (docs/design/prototypes/avenir/app.js; 09-content § Screen copy,
// À venir). The sentences built from the plan (the end of the month, a pot or
// a loan in a month) are in views/outlook.ts, from these words.
import { NARROW_NBSP, NBSP } from "../format/money";

export const OUTLOOK_COPY = {
  title: "À venir",
  /** The compact header's arrow (Android and web at compact). */
  back: "Retour au plan",
  /** The tonal header button; its accessible name and the sheet's title is `projectTitle`. */
  project: "Projet",
  projectTitle: "Prévoir un projet",
  /** Nothing planned (the lock's `.nil`). */
  empty: "Rien de prévu pour l’instant",
  openPlan: "Ouvrir le plan",
  /** _Ouvrir le plan de mars_, _Ouvrir le plan d’avril_ (`ofMonth`). */
  openPlanOf: (ofMonth: string) => `Ouvrir le plan ${ofMonth}`,

  // The pocket
  /** With pots: _De côté fin juin_; without: _Marge d’ici juin_. */
  asideBy: (month: string) => `De côté fin ${month}`,
  marginBy: (month: string) => `Marge d’ici ${month}`,
  /** Under the figure without pots. */
  ifNothingMore: "si tu ne dépenses rien de plus",
  thisMonth: "ce mois-ci",
  /** _820 € de marge d’ici là_. */
  marginUntil: (amount: string) => `${amount} de marge d’ici là`,
  /** _Marge de mars : 552 €_. */
  marginOf: (ofMonth: string, amount: string) =>
    `Marge ${ofMonth}${NBSP}: ${amount}`,
  /** A spread's margin row, its amount in its own column: _Marge de mars_. */
  marginRow: (ofMonth: string) => `Marge ${ofMonth}`,
  /** Under the current month's spent amount in Ligne par ligne: _sur 155 €_. */
  planned: (amount: string) => `sur ${amount}`,
  /** The bold head of the project sheet's lead: _75 € par mois_. */
  perMonth: (amount: string) => `${amount} par mois`,
  /** The project sheet's pot account (the lock has one account only). */
  savingsAccount: "Compte épargne",
  /** The Plan tab's segment back to its lines (Lignes | À venir). */
  lines: "Lignes",
  monthByMonth: "Mois par mois",
  backToAll: "Revenir à tous les mois",
  previousMonth: "Mois précédent",
  nextMonth: "Mois suivant",
  /** Ligne par ligne's month scrubber. */
  linesMonth: "Mois affiché",
  /** Without a pot: where the aside would be. */
  addSavingsAccount: "Ajouter un compte épargne",

  // The short-month slip
  /** _Mars est trop juste_. */
  tooTight: (Month: string) => `${Month} est trop juste`,
  /** _Il manque 120 €_. */
  missing: (amount: string) => `Il manque ${amount}`,
  prepare: "Préparer",
  see: "Voir",
  /** The spread sheet's title: _Préparer Taxe foncière_. */
  prepareTitle: (name: string) => `Préparer ${name}`,
  /** _58 € par mois de janvier à septembre, au lieu de 520 € d’un coup._ */
  spreadLead: (each: string, from: string, to: string, total: string) =>
    `${each} par mois de ${from} à ${to}, au lieu de ${total} d’un coup.`,
  spread: "Étaler",
  later: "Plus tard",
  close: "Fermer",

  // The project sheet
  price: "Prix en euros",
  name: "Nom",
  namePlaceholder: "Canapé",
  howMuch: `Combien ça coûte${NARROW_NBSP}?`,
  /** _Trop pour les douze prochains mois. Tes marges vont jusqu’à 6 600 €._ */
  tooMuch: (most: string) =>
    `Trop pour les douze prochains mois. Tes marges vont jusqu’à ${most}.`,
  earliest: "Au plus tôt",
  ready: "Prêt",
  /** _en mars_. */
  inMonth: (month: string) => `en ${month}`,
  /** The month pressed: the list to choose it from. */
  month: "Mois",
  sooner: "Plus tôt",
  /** _75 € par mois dès janvier. Il te restera au moins 480 € de marge._ */
  projectLead: (each: string, from: string, left: string) =>
    `${each} par mois dès ${from}. Il te restera au moins ${left} de marge.`,
  addToPlan: "Ajouter au plan",
  /** A write the plan refused because it changed meanwhile. */
  planChanged: "Le plan a changé. Vérifie les montants.",
  saveFailed: "Ce n’est pas enregistré. Réessaie.",

  // Ce qui change, Mois après mois, Ligne par ligne
  changes: "Ce qui change",
  months: "Mois après mois",
  /** _le plus serré : mars_. */
  tightest: (month: string) => `le plus serré${NBSP}: ${month}`,
  /** A bar's spoken name: _mars 2027, marge prévue 552 €_ / _il manque 120 €_. */
  plannedMargin: (amount: string) => `marge prévue ${amount}`,
  missingSpoken: (amount: string) => `il manque ${amount}`,
  /** The bar's end when short: _manque 120 €_. */
  short: (amount: string) => `manque ${amount}`,
  byLine: "Ligne par ligne",
  /** _Décembre, en cours_. */
  current: (Month: string) => `${Month}, en cours`,
  offPlan: "Hors plan",

  // A month's detail
  /** The row labels are Plan's band titles (`PLAN_BAND_TITLES`). */
  /** _Taxe foncière, 520 €, est payée par sa poche._ */
  potPays: (name: string, amount: string) =>
    `${name}, ${amount}, est payée par sa poche.`,
  /** _Taxe foncière : sa poche ne couvre pas 120 €._ */
  potShort: (name: string, amount: string) =>
    `${name}${NBSP}: sa poche ne couvre pas ${amount}.`,
  /** _Voyage atteint son objectif._ */
  potTarget: (pot: string) => `${pot} atteint son objectif.`,
  endOfMonth: "À la fin du mois",
  aside: "de côté",
  toRepay: "à rembourser",
  /** A loan paid off that month. */
  nothingToRepay: "plus rien à rembourser",

  // Tickets (Ce qui change)
  reasons: {
    pot: "avec sa poche",
    once: "une fois",
    last: "dernière fois",
    yearly: "une fois par an",
  },
  /** _Prêt auto s’arrête_. */
  stops: (name: string) => `${name} s’arrête`,
} as const;
