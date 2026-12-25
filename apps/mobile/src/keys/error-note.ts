// What a keys action that failed says: why a key couldn't be used or changed
// (09-content § Keys, proposed in the security round), the server's own words
// when it answered, else _Disponible en ligne_.
import {
  ApiError,
  KEYS_COPY as C,
  OlderKeyError,
  quarantineLine,
  RotationUnsureError,
} from "@pocket/shared";
import { KeptUnreadError } from "./handover";

const OLDER_KEY =
  "C’est une ancienne clé de ton budget. Ajoute cet appareil avec un autre, ou avec tes 12 mots les plus récents.";
/** Proposed (security round, the web's words): /phrase, while a key change waits for its new words. */
export const WORDS_TO_NOTE =
  "Note ces nouveaux mots : ils remplaceront les anciens. D’ici là, garde les deux.";
/** Proposed (security round, the web's words): /phrase, words that don't open the Pocket's envelope. */
export const WORDS_MAY_BE_OLD =
  "Ces mots n’ouvrent peut-être plus ton budget. Change-les dans Réglages.";
const CHANGE_UNFINISHED =
  "Le changement de clé n’est pas terminé. Pocket réessaiera à la prochaine ouverture.";
export const SERVER_BEHIND =
  "Le serveur propose une ancienne clé de ton budget. La synchronisation est en pause, et tout reste sur cet appareil.";

/** The server names an older key than this phone's: nothing is changed until it catches up. */
export class ServerBehindError extends Error {
  constructor() {
    super("keys: the server is behind this phone's key");
    this.name = "ServerBehindError";
  }
}

/** Why a key wasn't taken or changed; null: not for a reason of its own. */
export function keyRefusedNote(error: unknown): string | null {
  if (error instanceof OlderKeyError) return OLDER_KEY;
  if (error instanceof ServerBehindError) return SERVER_BEHIND;
  if (error instanceof RotationUnsureError) return CHANGE_UNFINISHED;
  if (error instanceof KeptUnreadError) return quarantineLine(error.count);
  return null;
}

export function keysErrorNote(error: unknown): string {
  return (
    keyRefusedNote(error) ??
    (error instanceof ApiError && error.status !== 0 ? error.message : C.online)
  );
}
