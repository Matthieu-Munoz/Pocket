// The API error body and the client-side error (roadmap §2.4: errors are
// `{ error: { code, message } }`, message in French from docs/design/09-content.md).
import { z } from "zod";
import { SCHEMA_MESSAGES } from "../domain/messages";
import type { MonthKey } from "../domain/primitives";
import { monthName } from "../format/dates";
import { NBSP } from "../format/money";
import { plural } from "../format/words";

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
  // ---- local-first: accounts, devices, the relay ----
  /** No session, or it expired, was revoked or lost its Pocket (401). */
  "unauthorized",
  /**
   * The session's device was removed from the Pocket (_Retirer cet
   * appareil_, 401): the client shows it was removed, not a sign-in.
   */
  "device_revoked",
  /** A cookie write from another origin, or a route this caller may not use (403). Developer-only. */
  "forbidden",
  /** A write to a legacy domain route after the move to the local store (410). */
  "migrated",
  /** A pushed HLC more than 5 minutes ahead of the server's clock (409, with `serverTime`). */
  "clock_skew",
  /** A push while the Pocket's Cloud Sync is off (409). */
  "sync_off",
  /** A record or envelope under an epoch the Pocket no longer accepts (409). */
  "epoch_stale",
  /** A body over 1 MB, a blob over 64 KB or a push over 500 records (413). */
  "too_large",
  /** Too many sign-in attempts or requests (429, with `Retry-After`). */
  "rate_limited",
  /** Sign-up is at `POCKET_MAX_USERS` (403). */
  "full",
  /** The Google account's email is not in `POCKET_SIGNUP_ALLOWLIST` (403). */
  "not_allowed",
  /** A known account the owner suspended, or whose 30 days before the purge have passed (403). */
  "account_closed",
  /**
   * `POST pocket/sync-mode {local}`: the chosen home hasn't pulled the
   * relay's newest row (409, design §8.3 step 1). The server copy stays.
   */
  "home_not_caught_up",
  /**
   * `POST pocket/sync-mode {local}`: the chosen home's copy froze when sync
   * was turned off with another home (`stoppedAt`); it pairs anew first (409).
   */
  "home_stopped",
  /**
   * The call's key proof is missing or isn't the Pocket's key's (403): this
   * device doesn't hold the current key and gets it by pairing or the words.
   */
  "key_refused",
  /**
   * A change of key, words or data home in a Pocket from before key proofs,
   * whose key the operator hasn't confirmed yet (409). Syncing goes on.
   */
  "key_unconfirmed",
  /**
   * The call names another Pocket or device than its session's (409): the
   * account changed under this page. It stops and keeps its unsent changes.
   */
  "wrong_pocket",
] as const;
export const errorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const apiErrorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    /** `clock_skew` only: the server's time, so the client corrects its offset. */
    serverTime: z.iso.datetime({ offset: true }).optional(),
  }),
});
export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;

const SERVER_DOWN = "Pocket ne répond pas. Réessaie dans un moment.";

/** French messages from 09-content, for the codes that have one. */
export const ERROR_MESSAGES = {
  /** A 400 with no message of its own, or a rejected sync op without a reason (R35). */
  invalid: SCHEMA_MESSAGES.invalidRequest,
  not_found: "Cet élément n’existe plus",
  server: SERVER_DOWN,
  network: SERVER_DOWN,
  bad_response: SERVER_DOWN,
  // local-first: from the approved copy deck (docs/design/screens/local-first/copy.md)
  // until Task K2 moves it into 09-content.
  /** _Session expired, sync on_: the app keeps working, only sending waits. */
  unauthorized:
    "Ta connexion a expiré. Reconnecte-toi pour envoyer tes modifications.",
  /** A removed device (09-content § Errors, proposed, wave LD fixes). */
  device_revoked: "Cet appareil a été retiré de ton Pocket.",
  /** _Sign-up closed (allowlist)_. */
  not_allowed: "Pocket n’accepte pas encore de nouveaux comptes.",
  /** _Account suspended, or past its deletion_: never "no new accounts" to someone who has one. */
  account_closed: "Ce compte est suspendu ou en cours de suppression.",
  /** The accounts plan's cap (`POCKET_MAX_USERS`), once sign-up opens. */
  full: "Pocket est complet pour le moment. Réessaie plus tard.",
  /** The glossary's off state: a push refused because Cloud Sync is off. */
  sync_off: "Synchronisation désactivée",
  /** A legacy write from an old app: the version row's wording (09-content). */
  migrated: "Nouvelle version disponible",
  /** Rare and short: only until the operator confirms the key of an older Pocket (09-content, proposed). */
  key_unconfirmed:
    "Pocket doit d’abord vérifier la clé de ton budget. Réessaie plus tard.",
  // The clients handle these themselves and never show the message: like
  // any check only an out-of-date or broken client trips, they say
  // _La requête est invalide._
  clock_skew: SCHEMA_MESSAGES.invalidRequest,
  epoch_stale: SCHEMA_MESSAGES.invalidRequest,
  too_large: SCHEMA_MESSAGES.invalidRequest,
  key_refused: SCHEMA_MESSAGES.invalidRequest,
  wrong_pocket: SCHEMA_MESSAGES.invalidRequest,
} as const satisfies Partial<Record<ErrorCode, string>>;

/** The HTTP status each code the server sends answers with. */
export const ERROR_STATUS = {
  invalid: 400,
  not_found: 404,
  conflict: 409,
  server: 500,
  unauthorized: 401,
  device_revoked: 401,
  forbidden: 403,
  migrated: 410,
  clock_skew: 409,
  sync_off: 409,
  epoch_stale: 409,
  too_large: 413,
  rate_limited: 429,
  full: 403,
  not_allowed: 403,
  account_closed: 403,
  home_not_caught_up: 409,
  home_stopped: 409,
  key_refused: 403,
  key_unconfirmed: 409,
  wrong_pocket: 409,
} as const satisfies Partial<Record<ErrorCode, number>>;

/** The largest request body the API reads (1 MB); past it, 413 `too_large`. */
export const REQUEST_BODY_MAX_BYTES = 1024 * 1024;

/**
 * _Trop d’essais. Réessaie dans [n] minutes._: the rate limit's only message
 * (09-content before 8 December; Task K2 restores the row).
 */
export function rateLimitedMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Trop d’essais. Réessaie dans ${minutes} ${plural(minutes, "minute")}.`;
}

/**
 * `home_not_caught_up`'s message: _Pixel 8 n’est pas à jour. Ouvre Pocket
 * sur ce téléphone, puis réessaie._ (09-content § Sync mode, proposed).
 */
export function homeNotCaughtUpMessage(label: string): string {
  return `${label} n’est pas à jour. Ouvre Pocket sur ce téléphone, puis réessaie.`;
}

/**
 * `home_stopped`'s message: _Pixel 6 ne peut plus garder ton budget. Choisis
 * un autre téléphone._ (09-content § Sync mode, proposed).
 */
export function homeStoppedMessage(label: string): string {
  return `${label} ne peut plus garder ton budget. Choisis un autre téléphone.`;
}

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
  changedDue: "Cette échéance a changé. Vérifie-la avant de continuer.",
  changedTransfer: "Ce virement a changé. Vérifie-le avant de continuer.",
  /** Between the review and the close; the screen then lists what (`closeChangeTexts`). */
  changedClose: "Le mois a changé. Vérifie-le avant de clôturer.",
  changedRecord: "Les données ont changé : rien n’a été annulé.",
  groupHasLines: "Ce groupe a encore des lignes",
  potNeedsSavingsAccount: "Une poche doit être dans un compte épargne",
  /** A write that needs the budget months before setup has chosen a start day. */
  setupNotStarted: "Choisis d’abord le jour de début du mois",
  /** A second live automatic entry for the same line occurrence. */
  automaticEntryExists: "Cette échéance est déjà enregistrée",
  /** Moving an account with transactions between loan and another kind. */
  accountKindLocked:
    "Le type d’un compte avec des opérations ne peut pas changer",
  /** A star on a loan. */
  loanStar: "Un prêt ne peut pas être à l’accueil",
  /** Making the default account a loan. */
  defaultAccountLoan: "Le compte par défaut ne peut pas être un prêt",
  /** `PUT keys/envelope` over another device's envelope, or one changed since it was read. */
  envelopeChanged:
    "Tes mots de récupération viennent de changer sur un autre appareil.",
  /**
   * A plan move whose id already ran before the store was opened (the app
   * restarted, another tab took over): what undo needs is not kept on disk.
   */
  moveDone: "Ce montant est déjà déplacé",
  /** D14: a second live surprises line (`catchesUnplanned`). Wording to confirm (x-design). */
  surprisesLineExists: "Tes achats hors plan ont déjà leur ligne",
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
  /** `rate_limited`: the `Retry-After` header, in seconds. */
  readonly retryAfterSeconds: number | undefined;
  /** `clock_skew`: the server's time, from the error body. */
  readonly serverTime: string | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    extra: { retryAfterSeconds?: number; serverTime?: string } = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = extra.retryAfterSeconds;
    this.serverTime = extra.serverTime;
  }
}

/**
 * Whether a failed write may still have reached the database: no answer
 * (`status` 0, or not an `ApiError` at all) or a server error. A write that
 * isn't idempotent must not offer a blind _Réessayer_ then: the screen
 * reloads its figures instead. Moving money does the same, though the local
 * store refuses a repeated id (R2): its outcome is shown, not guessed. A refusal (4xx) wrote nothing.
 */
export function mayHaveLanded(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return error.status === 0 || error.status >= 500;
}
