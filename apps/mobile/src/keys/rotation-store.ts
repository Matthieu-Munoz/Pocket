// A key rotation in progress on this phone (devices.md § Key rotation: it
// resumes if the app is closed, from where it stopped): the shared
// `RotationState`, new key included, in one SecureStore item beside the
// data key's. Those set aside (another Pocket's, or nobody can say whose)
// are kept in an item of their own, written before the one under way goes:
// such a state may hold the only copy of a key.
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

type Stored = Omit<RotationState, "dataKey"> & { key: string };

const toStored = ({ dataKey, ...rest }: RotationState): Stored => ({
  ...rest,
  key: bytesToBase64url(dataKey),
});

/** The state, or null when the value isn't one. */
function fromStored(v: Stored): RotationState | null {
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
    };
  } catch {
    return null;
  }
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

  async function read(): Promise<RotationState | null> {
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
    states: RotationState[];
    kept: unknown[];
  }> {
    const raw = await secure.getItemAsync(ROTATION_ASIDE_ITEM, OPTIONS);
    if (raw === null) return { states: [], kept: [] };
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) throw new Error("rotation: aside unreadable");
    const states: RotationState[] = [];
    const kept: unknown[] = [];
    for (const v of list) {
      const state = fromStored(v as Stored);
      if (state) states.push(state);
      // Written by another version: kept as it is.
      else kept.push(v);
    }
    return { states, kept };
  }

  const writeAside = (states: readonly RotationState[], kept: unknown[]) =>
    states.length + kept.length === 0
      ? secure.deleteItemAsync(ROTATION_ASIDE_ITEM, OPTIONS)
      : secure.setItemAsync(
          ROTATION_ASIDE_ITEM,
          JSON.stringify([...kept, ...states.map(toStored)]),
          OPTIONS,
        );

  const write = (state: RotationState | null) =>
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
    save: (state: RotationState | null) =>
      serial(async () => {
        if (state !== null) await keepUnread();
        await write(state);
      }),
    aside: () => serial(async () => (await readAside()).states),
    /**
     * The one under way goes to the list, then stops being under way.
     * `pocketId`: its Pocket, when it didn't name one and the caller knows.
     */
    setAside: (state: RotationState, options: { pocketId?: Id | null } = {}) =>
      serial(async () => {
        const { states, kept } = await readAside();
        const named = {
          ...state,
          pocketId: state.pocketId ?? options.pocketId ?? null,
        };
        await writeAside(setRotationAside(states, named), kept);
        await write(null);
      }),
    /** One of the list goes on (`recognisedRotation`): under way first, then off the list. */
    takeBack: (found: { state: RotationState }) =>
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
