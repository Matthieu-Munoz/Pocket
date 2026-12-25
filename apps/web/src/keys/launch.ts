// What the gate does each time the store opens, in order:
//
// - a rotation this browser left halfway goes on, before the stale check
//   (which it would trip). Past its commit, the relay may not know which key
//   is the Pocket's: the saved one is shown last when it opens the rows;
// - one whose key went with its tab begins again;
// - a new Pocket's first envelope, or new words, that didn't go up;
// - whether another device changed the key;
// - new words noted here whose answer never came (new-words.ts).
//
// Throws when it couldn't conclude (offline): the gate asks again.
import {
  ApiError,
  type HeldKey,
  type Id,
  type MeResponse,
  ownsKey,
  startRotation,
} from "@pocket/shared";
import { api } from "@/lib/api";
import type { LocalStoreHandle } from "@/local";
import {
  changedElsewhere,
  type EnvelopeDeps,
  uploadPendingEnvelope,
} from "./envelope";
import { staleKey, unanswered } from "./gate-logic";
import { keysErrorMessage, noteOlderServerKey } from "./key-errors";
import {
  lostRotation,
  runWebRotation,
  savedRotation,
  takeDoneLater,
  WordsToNoteError,
} from "./rotation";
import {
  rotationCommitted,
  rotationStateItem,
  wordsWait,
} from "./rotation-key";

/** `RotationOvertakenError`, by its name: its module comes with the rotation, never with every page. */
const OVERTAKEN = "RotationOvertakenError";

type LaunchDeps = {
  pocketId: Id;
  envelope: EnvelopeDeps;
  store: () => LocalStoreHandle;
  /** The relay just refused this browser's key at its own epoch. */
  refused: boolean;
  say(message: string): void;
};

/**
 * `stale`: the account's state when this browser needs the Pocket's new key,
 * null when it holds it, undefined when nothing was asked (a rotation is on
 * its way).
 */
export async function runLaunch(
  d: LaunchDeps,
): Promise<{ stale: MeResponse | null | undefined }> {
  const rotation = await resumeRotation(d);
  if (rotation === "ended") return { stale: undefined };
  const { pocketId, store } = d;
  if (rotation !== "waits") {
    const refusedKey = await uploadPendingEnvelope(d.envelope, pocketId).then(
      () => {
        store().syncNow();
        return false;
      },
      (error: unknown) => changedElsewhere(error),
    );
    if (refusedKey) return { stale: await api.me() };
  }
  const stale = await staleKeyMe(await store().heldKey(), d.refused);
  // Offline, the next opening or Réglages settles them.
  if (!stale && rotation !== "waits") await settleWords(d).catch(() => {});
  return { stale };
}

/** New words sent from here whose answer was lost: in place, or sent now. */
async function settleWords(d: LaunchDeps): Promise<void> {
  if (!(await d.envelope.vault.next(d.pocketId))) return;
  const { settleNewWords } = await import("./new-words");
  const keys = { recall: () => d.store().dataKey() };
  const said = await settleNewWords({ ...d.envelope, keys }, d.pocketId);
  if (said) d.say(said);
}

/** `none`: nothing to resume, or another key passed it; `waits`: for its words to be noted. */
async function resumeRotation(
  d: LaunchDeps,
): Promise<"none" | "ended" | "waits"> {
  const { pocketId, store } = d;
  const saved = await savedRotation(pocketId);
  const held = await store().heldKey();
  const lost = saved ? null : await lostRotation(pocketId);
  if (lost !== null) {
    const { pocket } = await api.me();
    if (held?.epoch !== pocket.keyEpoch || lost !== pocket.keyEpoch + 1) {
      localStorage.removeItem(rotationStateItem(pocketId));
      return "none";
    }
  } else if (!saved) return "none";
  if (saved && !wordsWait(pocketId)) await showKeys(d, saved, held);
  try {
    const switched = await runWebRotation({
      pocketId,
      from:
        saved ??
        startRotation(d.envelope.provider, {
          pocketId,
          epoch: (lost as number) - 1,
        }),
      read: store,
      store,
      doneNote: null,
      resume: saved !== null,
    });
    const note = takeDoneLater();
    if (switched && note) d.say(note);
    return "ended";
  } catch (error) {
    if (error instanceof WordsToNoteError) return "waits";
    // Its key isn't the Pocket's any more: on to the stale check.
    if (error instanceof Error && error.name === OVERTAKEN) return "none";
    // An older Pocket's key still to be confirmed: nothing to do here.
    if (!(error instanceof ApiError && error.code === "key_unconfirmed"))
      d.say(keysErrorMessage(error));
    if (unanswered(error)) throw error;
    return "ended";
  }
}

/**
 * The relay keeps the last key a browser showed as its own. The saved one is
 * it when it opens the Pocket's rows; nothing shows the held one after that,
 * before the switch. Otherwise the held one, as at any launch.
 */
async function showKeys(
  { pocketId, envelope: { provider } }: LaunchDeps,
  saved: NonNullable<Awaited<ReturnType<typeof savedRotation>>>,
  held: HeldKey | null,
): Promise<void> {
  const answer = rotationCommitted(pocketId)
    ? await import("./rotation-operations")
        .then(({ showSavedKey }) =>
          showSavedKey({ provider, api, pocketId }, saved, held),
        )
        .catch(() => null)
    : null;
  if (answer !== "shown" && held) await ownsKey(api, held).catch(() => null);
}

/**
 * `GET me` when the key this browser holds isn't the Pocket's any more (an
 * older epoch's, or refused at the same one), else null. A server at an older
 * epoch than the key's changes nothing here, and that is noted.
 */
async function staleKeyMe(
  held: HeldKey | null,
  refused: boolean,
): Promise<MeResponse | null> {
  if (!held) return null;
  const me = await api.me();
  const { keyEpoch, pendingKeyEpoch } = me.pocket;
  noteOlderServerKey(keyEpoch < held.epoch);
  const stale = staleKey({
    keptEpoch: held.epoch,
    serverEpoch: keyEpoch,
    pending: pendingKeyEpoch,
  });
  return stale || (refused && keyEpoch === held.epoch) ? me : null;
}
