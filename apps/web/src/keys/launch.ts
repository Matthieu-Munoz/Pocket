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
  ownsEpoch,
  ownsKey,
  type RotationState,
  startRotation,
} from "@pocket/shared";
import { api } from "@/lib/api";
import type { KeyStore, LocalStoreHandle } from "@/local";
import {
  changedElsewhere,
  type EnvelopeDeps,
  uploadPendingEnvelope,
} from "./envelope";
import { staleKey, unanswered } from "./gate-logic";
import { keysErrorMessage, noteOlderServerKey } from "./key-errors";
import { NEW_WORDS } from "./new-words-copy";
import {
  hereLock,
  rotationKeys,
  runWebRotation,
  type Saved,
  savedRotation,
  saveRotation,
  takeDoneLater,
  WordsToNoteError,
} from "./rotation";
import {
  rotationCommitted,
  rotationKeyId,
  rotationStateItem,
  rotationWords,
  wordsWait,
} from "./rotation-key";
import { phraseVault } from "./vault";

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

export { holdsKey, watchKey } from "./key-watch";
export { moveWebStore } from "./move-store";

/**
 * `stale`: the account's state when this browser needs the Pocket's new key,
 * null when it holds it, undefined when nothing was asked (a rotation is on
 * its way). `again`: new words sent from here still have no answer.
 */
export async function runLaunch(
  d: LaunchDeps,
): Promise<{ stale: MeResponse | null | undefined; again?: true }> {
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
  if (stale || rotation === "waits") return { stale };
  // The gate asks again, and so does Réglages.
  return settleWords(d).then(
    () => ({ stale }),
    () => ({ stale, again: true as const }),
  );
}

/** New words sent from here whose answer was lost: in place, or sent now. */
async function settleWords(d: LaunchDeps): Promise<void> {
  if (!(await d.envelope.vault.next(d.pocketId))) return;
  const { settleNewWords } = await import("./new-words");
  const keys = { recall: () => d.store().dataKey() };
  const said = await settleNewWords({ ...d.envelope, keys }, d.pocketId);
  if (said) d.say(said);
}

/**
 * The epoch of a rotation begun here whose key went with its tab (_Se
 * souvenir_ unchecked), or null. Its key never came to anything: before the
 * commit no one else has it, and after it the noted words open the budget.
 */
export async function lostRotation(
  pocketId: Id,
  keys: KeyStore = rotationKeys(),
): Promise<number | null> {
  const raw = localStorage.getItem(rotationStateItem(pocketId));
  if (!raw || (await keys.recall(rotationKeyId(pocketId)))) return null;
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  const elsewhere =
    (await locks?.request(
      hereLock(pocketId),
      { ifAvailable: true },
      async (lock) => lock === null,
    )) ?? false;
  if (elsewhere) return null;
  try {
    const { epoch } = JSON.parse(raw) as Saved;
    return Number.isInteger(epoch) ? epoch : null;
  } catch {
    return null;
  }
}

/** `none`: nothing to resume, or another key passed it; `waits`: for its words to be noted. */
async function resumeRotation(
  d: LaunchDeps,
): Promise<"none" | "ended" | "waits"> {
  const { pocketId, store } = d;
  const waited = rotationWords(pocketId) !== null;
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
    const note = takeDoneLater() ?? (waited ? NEW_WORDS.changed : null);
    if (switched && note) d.say(note);
    return "ended";
  } catch (error) {
    if (error instanceof WordsToNoteError)
      return saved ? stillWaiting(d, saved, held) : "waits";
    // Its key isn't the Pocket's any more: on to the stale check.
    if (error instanceof Error && error.name === OVERTAKEN) {
      if (waited) d.say(NEW_WORDS.replaced);
      return "none";
    }
    // Words noted here wait: the pages about them say so, and it is asked again.
    if (unanswered(error) && rotationWords(pocketId)) throw error;
    const code = error instanceof ApiError ? error.code : null;
    // An older Pocket's key still to be confirmed: nothing to do here.
    if (code !== "key_unconfirmed") d.say(keysErrorMessage(error));
    // Put off, not refused: asked again too, once syncs go well.
    if (unanswered(error) || code === "key_unconfirmed" || code === "sync_off")
      throw error;
    return "ended";
  }
}

/**
 * A change of key that waits for its words, once the Pocket is at its epoch
 * or past it. Under its own key, its commit landed unheard: it ends. Under
 * another, it is set aside, and its words are said not to count.
 */
async function stillWaiting(
  d: LaunchDeps,
  saved: RotationState,
  held: HeldKey | null,
): Promise<"none" | "ended" | "waits"> {
  const { pocketId, envelope } = d;
  const { keyEpoch } = (await api.me()).pocket;
  if (keyEpoch < saved.epoch) return "waits";
  if (keyEpoch === saved.epoch) {
    const own = await ownsEpoch(envelope.provider, api, saved);
    if (own) {
      await saveRotation(pocketId, { ...saved, step: "commit" });
      return resumeRotation(d);
    }
    // The last key this browser shows is read as its own.
    if (held) await ownsKey(api, held).catch(() => null);
    if (own === null) return "waits";
  }
  await envelope.vault.doubt(pocketId, true);
  await saveRotation(pocketId, null);
  d.say(NEW_WORDS.replaced);
  return "none";
}

/**
 * _C’est noté_ under the words a change of key made (`shown`): noted, and the
 * change goes on. Null once they open the budget, else which words do. The
 * gate asks again by itself meanwhile.
 */
export async function takeRotationWords(
  d: LaunchDeps,
  shown: readonly string[],
): Promise<string | null> {
  const { pocketId } = d;
  const vault = phraseVault();
  if ((await vault.read(pocketId))?.words.join(" ") === shown.join(" ")) {
    await vault.markNoted(pocketId);
    d.envelope.changed();
  }
  let said: string | null = null;
  const say = (message: string) => {
    said = message;
  };
  await resumeRotation({ ...d, say }).catch(() => {});
  const waits = rotationWords(pocketId);
  if (waits === "unsure") return NEW_WORDS.unsure;
  if (waits) return [NEW_WORDS.notYet, said].filter(Boolean).join(" ");
  const kept = await vault.read(pocketId);
  if (kept?.doubted || kept?.words.join(" ") !== shown.join(" "))
    return NEW_WORDS.replaced;
  if (said && said !== NEW_WORDS.changed) d.say(said);
  return null;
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
