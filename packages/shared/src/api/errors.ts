// The API error body and the client-side error (roadmap §2.4: errors are
// `{ error: { code, message } }`, message in French from docs/design/09-content.md).
import { z } from "zod";

export const ERROR_CODES = [
  /** No session, or it expired (401). */
  "unauthorized",
  /** Login with the wrong password (401). */
  "bad_password",
  /** Too many login attempts (429, with Retry-After). */
  "rate_limited",
  /** The request failed its zod schema (400); message is the first issue's. */
  "invalid",
  "not_found",
  /** The request conflicts with the stored state, e.g. a closed month (409). */
  "conflict",
  /** A cookie-authenticated write from another origin (403). Developer-only, no French message. */
  "forbidden",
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
  unauthorized: "Ta session a expiré. Reconnecte-toi.",
  bad_password: "Mot de passe incorrect",
  not_found: "Cet élément n’existe plus",
  server: SERVER_DOWN,
  network: SERVER_DOWN,
  bad_response: SERVER_DOWN,
} as const satisfies Partial<Record<ErrorCode, string>>;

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
} as const;

/** _Trop d’essais. Réessaie dans [n] minutes._ (09-content, the only rate-limit message). */
export function rateLimitedMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Trop d’essais. Réessaie dans ${minutes} minute${minutes > 1 ? "s" : ""}.`;
}

/** Thrown by the API client. `status` is 0 when the request never reached the server. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSeconds: number | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
