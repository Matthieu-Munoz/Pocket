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
import { WordsUnsureError } from "./words-change";

const OLDER_KEY =
  "C’est une ancienne clé de ton budget. Ajoute cet appareil avec un autre, ou avec tes 12 mots les plus récents.";
/** Proposed (security round, the web's words): /phrase, while a key change waits for its new words. */
export const WORDS_TO_NOTE =
  "Note ces nouveaux mots : ils remplaceront les anciens. D’ici là, garde les deux.";
/** Proposed (security round, the web's words): /phrase, words that don't open the Pocket's envelope. */
export const WORDS_MAY_BE_OLD =
  "Ces mots n’ouvrent peut-être plus ton budget. Change-les dans Réglages.";
/** Proposed (security round, the web's words): new words sent, and no answer says which count. */
const WORDS_UNSURE =
  "Pocket ne sait pas encore si tes mots ont changé. Garde les anciens et les nouveaux, puis réessaie.";
const WORDS_AS_BEFORE =
  "Tes mots n’ont pas changé\u00a0: les anciens ouvrent toujours ton budget.";
/** Proposed (security round, the web's words): they turned out to be in place, or went up at a later opening. */
export const WORDS_REPLACED = "Tes nouveaux mots remplacent les anciens.";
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

/** What _C’est noté_ says when new words couldn't take the others' place. */
export function newWordsNote(error: unknown): string {
  if (error instanceof WordsUnsureError) return WORDS_UNSURE;
  const why =
    error instanceof ApiError && error.code === "key_unconfirmed"
      ? error.message
      : "Réessaie.";
  return `${WORDS_AS_BEFORE} ${why}`;
}

/** Why a key change stopped; `saved`: it goes on by itself at the next opening. */
export function keyChangeNote(error: unknown, saved: boolean): string {
  const passing =
    error instanceof ApiError &&
    (error.status === 0 || error.status === 429 || error.status >= 500);
  return saved && passing ? CHANGE_UNFINISHED : keysErrorNote(error);
}

export function keysErrorNote(error: unknown): string {
  return (
    keyRefusedNote(error) ??
    (error instanceof ApiError && error.status !== 0 ? error.message : C.online)
  );
}
