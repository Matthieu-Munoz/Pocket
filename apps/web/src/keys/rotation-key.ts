// Where an unfinished rotation keeps itself on this browser: its new data key
// in the key store, under its own id, and its step in localStorage. Apart
// from rotation.ts so the wipe (local/wipe.ts) clears both without importing
// the rotation itself.
import { type Id, idFor } from "@pocket/shared";

export const rotationKeyId = (pocketId: Id): Id =>
  idFor("meta", ["keys-ux/rotation", pocketId]);

export const rotationStateItem = (pocketId: Id): string =>
  `pocket.rotation.${pocketId}`;

/**
 * Whether a rotation is saved here from its commit on: its key may be the
 * Pocket's, and the last key this browser shows the relay is read as its own.
 * The store then leaves it to the launch to show one (`launch.ts`).
 */
export function rotationCommitted(pocketId: Id): boolean {
  const step = savedStep(pocketId)?.step;
  return step === "commit" || step === "switch";
}

/** New words that aren't surely in place: `unchanged`, the older ones open the budget; `unsure`, nobody can say which do. */
export type WordsPending = "unchanged" | "unsure";

/** Those a rotation saved here made, until the relay says its commit is done; null: none. */
export function rotationWords(pocketId: Id): WordsPending | null {
  const saved = savedStep(pocketId);
  if (!saved?.madeWords || saved.step === "switch") return null;
  return saved.step === "commit" ? "unsure" : "unchanged";
}

/** Whether a rotation saved here made new words and hasn't reached its commit: they don't open the budget yet. */
export const wordsWait = (pocketId: Id): boolean =>
  rotationWords(pocketId) === "unchanged";

function savedStep(
  pocketId: Id,
): { step?: string; madeWords?: boolean } | null {
  try {
    return JSON.parse(
      localStorage.getItem(rotationStateItem(pocketId)) ?? "null",
    );
  } catch {
    return null;
  }
}
