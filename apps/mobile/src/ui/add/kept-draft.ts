// What is typed in Add, kept while the app is in the background: Android may
// close it there, and Add opens again empty (AN-40). It is the owner's
// budget data, so it stays out of any plain file: expo-secure-store, as the
// phone's keys. One draft, for a day, for the Pocket it was typed in; gone
// once saved or abandoned.
import type { Id, IsoDate } from "@pocket/shared";
import type { SecureStoreLike } from "@/data/local-store/key-store";
import type { Draft } from "./draft";

export const KEPT_DRAFT_ITEM = "pocket.addDraft.v1";
/** Later it would be a surprise, not a help. */
export const KEPT_FOR_MS = 24 * 60 * 60 * 1000;
const OPTIONS = { requireAuthentication: false };

/** The draft and the day it was opened on: its default date follows the new one. */
export type KeptDraft = { today: IsoDate; draft: Draft };

function parse(raw: string | null, pocketId: Id, now: number) {
  if (raw === null) return null;
  try {
    const kept = JSON.parse(raw);
    const fits =
      kept?.v === 1 &&
      kept.pocketId === pocketId &&
      typeof kept.at === "number" &&
      now - kept.at <= KEPT_FOR_MS &&
      typeof kept.today === "string" &&
      typeof kept.draft?.amount === "string" &&
      typeof kept.draft.date === "string" &&
      Array.isArray(kept.draft.tags);
    return fits ? (kept as KeptDraft) : null;
  } catch {
    return null;
  }
}

export function createKeptDraft(
  store: SecureStoreLike,
  now: () => number = Date.now,
) {
  // One after the other: a draft saved must not come back from a slower keep.
  // A phone that refuses only loses the help.
  let last: Promise<unknown> = Promise.resolve();
  const after = <T>(run: () => Promise<T>): Promise<T | null> => {
    const next = last.then(run).catch(() => null);
    last = next;
    return next;
  };
  const remove = () => store.deleteItemAsync(KEPT_DRAFT_ITEM, OPTIONS);
  return {
    keep: (p: { pocketId: Id } & KeptDraft) =>
      after(() =>
        store.setItemAsync(
          KEPT_DRAFT_ITEM,
          JSON.stringify({ v: 1, at: now(), ...p }),
          OPTIONS,
        ),
      ),
    clear: () => after(remove),
    /** The sign-out's: after any keep still being written; a refusal is told. */
    forget: async () => {
      await last;
      await remove();
    },
    /** The one kept for this Pocket; any other is dropped. */
    read: (pocketId: Id): Promise<KeptDraft | null> =>
      after(async () => {
        const raw = await store.getItemAsync(KEPT_DRAFT_ITEM, OPTIONS);
        const kept = parse(raw, pocketId, now());
        if (kept === null) {
          if (raw !== null) await remove();
          return null;
        }
        return { today: kept.today, draft: kept.draft };
      }),
  };
}
