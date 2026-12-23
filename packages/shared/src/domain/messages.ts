// What a shared schema says when a value fails it: French copy from
// docs/design/09-content.md § Errors (R14, R35), never zod's English. Each
// rule that a person can trip has its own message; anything else (a wrong
// type, a malformed id, an unknown option: only a broken client sends those)
// says _La requête est invalide._, installed below as zod's default message.
import { z } from "zod";

export const SCHEMA_MESSAGES = {
  /** Any check without a message of its own; also a malformed JSON body. */
  invalidRequest: "La requête est invalide.",
  amountMissing: "Indique un montant",
  amountNotPositive: "Le montant doit être supérieur à 0",
  /** An adjustment is signed, never 0. */
  amountZero: "Le montant ne peut pas être 0",
  amountNegative: "Le montant ne peut pas être négatif",
  amountTooLarge: "Montant trop élevé",
  dayOutOfRange: "Choisis un jour entre 1 et 31",
  invalidDate: "Date invalide",
  lineName: "Donne un nom à cette ligne",
  groupName: "Donne un nom à ce groupe",
  accountName: "Donne un nom à ce compte",
  archivedTransfer: "Désarchive le compte ou la poche dans Comptes.",
  archivedDestination:
    "Poche indisponible. Vérifie la poche et son compte dans Comptes.",
  archivedPayer: "Ce compte est archivé. Choisis un autre compte.",
  potName: "Donne un nom à cette poche",
  weeklyNotSpending:
    "Seule une dépense au fil du mois peut se prévoir par semaine",
  weekDayNotWeekly: "Seule une ligne prévue par semaine peut avoir un jour",
  onceWithoutMonth: "Choisis le mois",
  endBeforeStart: "La fin doit être après le début",
  savingsWithoutPot: "Choisis la poche",
  instalmentHalf: "Indique le montant total et le nombre de mois",
  /** _Nombre de mois_ typed as 0 in the instalment form. */
  instalmentCountMin: "Indique au moins 1 mois",
  instalmentNeither: "Indique le nombre de mois ou chaque paiement",
  instalmentSum: "Les paiements doivent faire le montant total",
  transferWithoutDestination: "Choisis le compte de destination",
  transferSameAccount: "Choisis deux comptes différents",
  destinationNotTransfer: "Seul un virement a un compte de destination",
} as const;

/** Description, tag and expense name length limits. */
export const DESCRIPTION_MAX = 200;
export const TAG_MAX = 60;
/** The name of an expense saved with no line (owner round, Decisions). */
export const EXPENSE_NAME_MAX = 60;

/** _200 caractères au maximum_ (R35). */
export function tooLong(max: number): string {
  return `${max} caractères au maximum`;
}

/** Every message the shared schemas can give (the test's allowlist). */
export function schemaMessages(): string[] {
  return [
    ...Object.values(SCHEMA_MESSAGES),
    tooLong(DESCRIPTION_MAX),
    tooLong(TAG_MAX),
  ];
}

// zod's default message, for every check that has none of its own (lowest
// precedence: a schema's own message and a per-parse `error` win).
z.config({ localeError: () => SCHEMA_MESSAGES.invalidRequest });
