// What the screens say of a key that can't be used here or changed yet
// (09-content § Keys, § Settings, proposed lines).
import { OlderKeyError } from "@pocket/shared";
import { useSyncExternalStore } from "react";
import { apiErrorMessage } from "@/lib/api";
import { LeaderSilentError, OtherStoreKeyError } from "@/local/tabs";

export const KEY_ERRORS = {
  olderKey:
    "C’est une ancienne clé de ton budget. Ajoute cet appareil avec un autre, ou avec tes 12 mots les plus récents.",
  /** The person kept the copy under a key nothing here holds. */
  otherKey:
    "Ce navigateur garde toujours une copie sous une ancienne clé. Ajoute-le à nouveau pour repartir d’une copie à jour.",
  olderServerKey:
    "Le serveur propose une ancienne clé de ton budget. La synchronisation est en pause, et tout reste sur cet appareil.",
  /** The switch's line then, in place of its state. */
  paused: "Chiffrée de bout en bout · en pause",
  rotationUnsure:
    "Le changement de clé n’est pas terminé. Pocket réessaiera à la prochaine ouverture.",
  wordsDoubted: "À vérifier",
  /** /phrase, while a change of key waits for its new words. */
  wordsToNote:
    "Note ces nouveaux mots\u00a0: ils remplaceront les anciens. D’ici là, garde les deux.",
  wordsMayBeOld:
    "Ces mots n’ouvrent peut-être plus ton budget. Change-les dans Réglages.",
} as const;

/** The Pocket's key is older on the server than the one this browser holds: nothing is rotated, sent or replaced. */
export class OlderServerKeyError extends Error {
  constructor() {
    super("keys: the server names an older key");
    this.name = "OlderServerKeyError";
  }
}

/** Why a key didn't open or change anything, in a sentence. */
export function keysErrorMessage(error: unknown): string {
  if (error instanceof OlderKeyError) return KEY_ERRORS.olderKey;
  if (error instanceof OtherStoreKeyError) return KEY_ERRORS.otherKey;
  if (error instanceof OlderServerKeyError) return KEY_ERRORS.olderServerKey;
  // By its name: its module comes with the rotation, never with every page.
  if (error instanceof Error && error.name === "RotationUnsureError") {
    return KEY_ERRORS.rotationUnsure;
  }
  return apiErrorMessage(error);
}

/** An error about this browser's own store, not about the code or the words that were given. */
export const aboutThisBrowser = (error: unknown): boolean =>
  error instanceof OlderKeyError ||
  error instanceof OtherStoreKeyError ||
  error instanceof LeaderSilentError;

// Whether the gate last found the server at an older key than this browser's.
let older = false;
const listeners = new Set<() => void>();

export function noteOlderServerKey(now: boolean): void {
  if (older === now) return;
  older = now;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useOlderServerKey = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => older,
    () => false,
  );
