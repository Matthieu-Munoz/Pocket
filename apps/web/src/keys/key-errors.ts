// What the screens say of a key that can't be used here or changed yet
// (09-content § Keys, § Settings, proposed lines).
import { OlderKeyError } from "@pocket/shared";
import { useSyncExternalStore } from "react";
import { apiErrorMessage } from "@/lib/api";

export const KEY_ERRORS = {
  olderKey:
    "C’est une ancienne clé de ton budget. Ajoute cet appareil avec un autre, ou avec tes 12 mots les plus récents.",
  olderServerKey:
    "Le serveur propose une ancienne clé de ton budget. La synchronisation est en pause, et tout reste sur cet appareil.",
  rotationUnsure:
    "Le changement de clé n’est pas terminé. Pocket réessaiera à la prochaine ouverture.",
  wordsDoubted: "À vérifier",
  /** /phrase, while a change of key waits for its new words. */
  wordsToNote:
    "Note ces nouveaux mots : ils remplaceront les anciens. D’ici là, garde les deux.",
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
  if (error instanceof OlderServerKeyError) return KEY_ERRORS.olderServerKey;
  // By its name: its module comes with the rotation, never with every page.
  if (error instanceof Error && error.name === "RotationUnsureError") {
    return KEY_ERRORS.rotationUnsure;
  }
  return apiErrorMessage(error);
}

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
