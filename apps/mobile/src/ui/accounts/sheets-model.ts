import { ApiError, ERROR_MESSAGES } from "@pocket/shared";

/**
 * A failed correction: the server's words (_Le serveur ne répond pas.
 * Réessaie dans un moment._ when a queued op may already be on the server:
 * nothing was written), else the network's.
 */
export function correctWriteMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : ERROR_MESSAGES.network;
}
