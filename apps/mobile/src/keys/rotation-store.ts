// A key rotation in progress on this phone (devices.md § Key rotation: it
// resumes if the app is closed, from where it stopped): the shared
// `RotationState`, new key included, in one SecureStore item beside the
// data key's. Those set aside (another Pocket's, or nobody can say whose)
// are kept in an item of their own, written before the one under way goes:
// such a state may hold the only copy of a key. Only those whose commit was
// surely never sent are counted (`ASIDE_NEVER_ASKED_MAX`): the others have no
// bound, since any of them may be a Pocket's key, and each took a change that
// reached its commit.
import {
  base64urlToBytes,
  bytesToBase64url,
  type Id,
  ROTATION_STEPS,
  type RotationState,
  setRotationAside,
} from "@pocket/shared";
import type { SecureStoreLike } from "@/data/local-store/key-store";

export const ROTATION_ITEM = "pocket.rotation.v1";
export const ROTATION_ASIDE_ITEM = "pocket.rotation.aside.v1";
const OPTIONS = { requireAuthentication: false };

/**
 * `asked`: whether its commit may ever have been sent, since a request with
 * no answer can still land: true from the first save at `commit` on, whatever
 * step it goes back to; false, never; absent, saved by an app that didn't note it.
 */
export type SavedRotation = RotationState & { asked?: boolean };

type Stored = Omit<SavedRotation, "dataKey"> & { key: string };

/** Changes set aside whose commit was surely never sent, kept at most: their key was never a Pocket's. */
export const ASIDE_NEVER_ASKED_MAX = 5;

const toStored = ({ dataKey, ...rest }: SavedRotation): Stored => ({
  ...rest,
  key: bytesToBase64url(dataKey),
});

/** The state, or null when the value isn't one. */
function fromStored(v: Stored): SavedRotation | null {
  try {
    const dataKey = base64urlToBytes(v.key);
    if (dataKey.length !== 32 || !ROTATION_STEPS.includes(v.step)) return null;
    return {
      pocketId: v.pocketId ?? null,
      epoch: v.epoch,
      dataKey,
      step: v.step,
      uploaded: v.uploaded,
      newWords: v.newWords,
      ...(v.unread ? { unread: v.unread } : {}),
      ...(committing(v.step)
        ? { asked: true }
        : typeof v.asked === "boolean"
          ? { asked: v.asked }
          : {}),
    };
  } catch {
    return null;
  }
}

/** From the commit on, its key may be the Pocket's. */
export const committing = (step: RotationState["step"]): boolean =>
  step === "commit" || step === "switch";

/** `state.asked`, once saved after `before`; `fresh`: that of one saved for the first time. */
function askedOf(
  state: SavedRotation,
  before: SavedRotation | null,
  fresh?: false,
): boolean | undefined {
  if (committing(state.step)) return true;
  const same =
    before !== null &&
    bytesToBase64url(before.dataKey) === bytesToBase64url(state.dataKey);
  if (state.asked || (same && before.asked)) return true;
  if (same) return before.asked;
  return state.asked ?? fresh;
}

/** The oldest never asked for go; every other one stays, however many. */
function bounded(states: readonly SavedRotation[]): SavedRotation[] {
  let over =
    states.filter((s) => s.asked === false).length - ASIDE_NEVER_ASKED_MAX;
  return states.filter((s) => s.asked !== false || over-- <= 0);
}

export type RotationStore = ReturnType<typeof createRotationStore>;

export function createRotationStore(secure: SecureStoreLike) {
  // One at a time: the list is read, then written.
  let turn: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const run = turn.then(work, work);
    turn = run.catch(() => {});
    return run;
  };

  async function read(): Promise<SavedRotation | null> {
    const raw = await secure.getItemAsync(ROTATION_ITEM, OPTIONS);
    if (raw === null) return null;
    try {
      return fromStored(JSON.parse(raw) as Stored);
    } catch {
      return null;
    }
  }

  /** The list, and whether everything in the item was understood. */
  async function readAside(): Promise<{
    states: SavedRotation[];
    kept: unknown[];
  }> {
    const raw = await secure.getItemAsync(ROTATION_ASIDE_ITEM, OPTIONS);
    if (raw === null) return { states: [], kept: [] };
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) throw new Error("rotation: aside unreadable");
    const states: SavedRotation[] = [];
    const kept: unknown[] = [];
    for (const v of list) {
      const state = fromStored(v as Stored);
      if (state) states.push(state);
      // Written by another version: kept as it is.
      else kept.push(v);
    }
    return { states, kept };
  }

  const writeAside = (states: readonly SavedRotation[], kept: unknown[]) =>
    states.length + kept.length === 0
      ? secure.deleteItemAsync(ROTATION_ASIDE_ITEM, OPTIONS)
      : secure.setItemAsync(
          ROTATION_ASIDE_ITEM,
          JSON.stringify([...kept, ...states.map(toStored)]),
          OPTIONS,
        );

  const write = (state: SavedRotation | null) =>
    state === null
      ? secure.deleteItemAsync(ROTATION_ITEM, OPTIONS)
      : secure.setItemAsync(
          ROTATION_ITEM,
          JSON.stringify(toStored(state)),
          OPTIONS,
        );

  /** An item this version can't read gives its place to a new state, never its content. */
  async function keepUnread(): Promise<void> {
    const raw = await secure.getItemAsync(ROTATION_ITEM, OPTIONS);
    if (raw === null || (await read()) !== null) return;
    const { states, kept } = await readAside();
    // Once: the item may already be there, the app closed before the next write.
    if (!kept.includes(raw)) await writeAside(states, [...kept, raw]);
  }

  return {
    read: () => serial(read),
    save: (state: SavedRotation | null) =>
      serial(async () => {
        if (state === null) return write(null);
        await keepUnread();
        await write({ ...state, asked: askedOf(state, await read(), false) });
      }),
    aside: () => serial(async () => (await readAside()).states),
    /**
     * The one under way goes to the list, then stops being under way.
     * `pocketId`: its Pocket, when it didn't name one and the caller knows.
     */
    setAside: (state: SavedRotation, options: { pocketId?: Id | null } = {}) =>
      serial(async () => {
        const { states, kept } = await readAside();
        const named = {
          ...state,
          asked: askedOf(state, await read()),
          pocketId: state.pocketId ?? options.pocketId ?? null,
        };
        await writeAside(bounded(setRotationAside(states, named)), kept);
        await write(null);
      }),
    /** One of the list goes on (`recognisedRotation`): under way first, then off the list. */
    takeBack: (found: { state: SavedRotation }) =>
      serial(async () => {
        if ((await read()) !== null) return;
        await write(found.state);
        // This one alone leaves the list, read again: nothing set aside since
        // it was looked for goes with it.
        const { states, kept } = await readAside();
        const key = bytesToBase64url(found.state.dataKey);
        await writeAside(
          states.filter((s) => bytesToBase64url(s.dataKey) !== key),
          kept,
        );
      }),
  };
}
