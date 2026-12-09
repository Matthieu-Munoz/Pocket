// The API error body and the client-side error (roadmap §2.4: errors are
// `{ error: { code, message } }`, message in French from docs/design/09-content.md).
import { z } from "zod";
import { SCHEMA_MESSAGES } from "../domain/messages";
import type { MonthKey } from "../domain/primitives";
import { monthName } from "../format/dates";
import { NBSP } from "../format/money";

export const ERROR_CODES = [
  /** The request failed its zod schema (400); message is the first issue's. */
  "invalid",
  "not_found",
  /** The request conflicts with the stored state, e.g. a closed month (409). */
  "conflict",
  "server",
  /** Client only: the server could not be reached. */
  "network",
  /** Client only: the response did not match its schema. */
  "bad_response",
] as const;
export const errorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const apiErrorBodySchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});
export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;

const SERVER_DOWN = "Le serveur ne répond pas. Réessaie dans un moment.";

/** French messages from 09-content, for the codes that have one. */
export const ERROR_MESSAGES = {
  /** A 400 with no message of its own, or a rejected sync op without a reason (R35). */
  invalid: SCHEMA_MESSAGES.invalidRequest,
  not_found: "Cet élément n’existe plus",
  server: SERVER_DOWN,
  network: SERVER_DOWN,
  bad_response: SERVER_DOWN,
} as const satisfies Partial<Record<ErrorCode, string>>;

/** Failures on the phone itself, with no server answer (09-content § Errors). */
export const DEVICE_MESSAGES = {
  /** The phone couldn't read or save its queue of unsent changes. */
  storage: "Le téléphone n’a pas pu l’enregistrer. Réessaie.",
} as const;

/** 400 `invalid` messages the server adds to the schemas' own (09-content § Errors). */
export const VALIDATION_MESSAGES = {
  /** A month override below 0 on a line that isn't weekly (only a weekly extra can be negative). */
  negativeOverride: "Le montant ne peut pas être négatif",
  /** A transaction dated after today (Europe/Paris): a future expense is a plan. */
  futureDate: "La date ne peut pas être dans le futur",
} as const;

/** 409 `conflict` messages (09-content § Errors, the API-only rows). */
export const CONFLICT_MESSAGES = {
  groupHasLines: "Ce groupe a encore des lignes",
  potNeedsSavingsAccount: "Une poche doit être dans un compte épargne",
  /** A write that needs the budget months before setup has chosen a start day. */
  setupNotStarted: "Choisis d’abord le jour de début du mois",
  /** A second live automatic entry for the same line occurrence. */
  automaticEntryExists: "Cette échéance est déjà enregistrée",
  /** Moving an account with transactions between loan and another kind. */
  accountKindLocked:
    "Le type d’un compte avec des opérations ne peut pas changer",
  /** Making the default account a loan. */
  defaultAccountLoan: "Le compte par défaut ne peut pas être un prêt",
} as const;

/**
 * 409 `conflict` for a write that would change a closed month's plan or due
 * items (validate, skip, move money): _[Mois] est clôturé : ses montants ne
 * changeront pas._ (09-content § Errors).
 */
export function monthClosedMessage(month: MonthKey): string {
  const name = monthName(Number(month.slice(5, 7)), "long");
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} est clôturé${NBSP}: ses montants ne changeront pas.`;
}

/** Thrown by the API client. `status` is 0 when the request never reached the server. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Whether a failed write may still have reached the database: no answer
 * (`status` 0, or not an `ApiError` at all) or a server error. A write that
 * isn't idempotent (moving money) must not offer a blind _Réessayer_ then:
 * the screen reloads its figures instead. A refusal (4xx) wrote nothing.
 */
export function mayHaveLanded(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return error.status === 0 || error.status >= 500;
}
