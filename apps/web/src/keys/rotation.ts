// The key rotation on the web (devices.md § Key rotation; the steps are
// shared `rotateKey`'s): the state between steps in localStorage, the new
// key sealed like the data key (`KeyStore`, under the rotation's own id),
// new words in this browser's vault. Switching keeps the new key as the old
// one was kept, removes this browser's store and reloads: the store opens
// empty under the new key and pulls the re-sealed records back.
import {
  type Id,
  idFor,
  type LocalRecord,
  type LocalState,
  RECORD_KINDS,
  ROTATION_STEPS,
  type RotationState,
  type RotationStep,
} from "@pocket/shared";
import { KeyStore, storeDatabaseName } from "@/local";
import { defaultIndexedDb, deleteDatabase } from "@/local/idb";

const stateKey = (pocketId: Id) => `pocket.rotation.${pocketId}`;
const keyIdOf = (pocketId: Id) => idFor("meta", ["keys-ux/rotation", pocketId]);

type Saved = { epoch: number; step: RotationStep; uploaded: number };

export function everyRecord(state: LocalState): LocalRecord[] {
  return RECORD_KINDS.flatMap((kind) => state.records(kind)) as LocalRecord[];
}

export async function saveRotation(
  pocketId: Id,
  state: RotationState | null,
  keys: KeyStore = new KeyStore(),
): Promise<void> {
  if (state === null) {
    localStorage.removeItem(stateKey(pocketId));
    await keys.forget(keyIdOf(pocketId));
    return;
  }
  await keys.keep(
    keyIdOf(pocketId),
    { dataKey: state.dataKey, epoch: state.epoch },
    { remember: true },
  );
  const saved: Saved = {
    epoch: state.epoch,
    step: state.step,
    uploaded: state.uploaded,
  };
  localStorage.setItem(stateKey(pocketId), JSON.stringify(saved));
}

/** A rotation this browser began and didn't finish, or null. */
export async function savedRotation(
  pocketId: Id,
  keys: KeyStore = new KeyStore(),
): Promise<RotationState | null> {
  const raw = localStorage.getItem(stateKey(pocketId));
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Saved;
    if (!ROTATION_STEPS.includes(saved.step)) return null;
    const key = await keys.recall(keyIdOf(pocketId));
    if (!key || key.epoch !== saved.epoch) return null;
    return {
      epoch: saved.epoch,
      dataKey: key.dataKey,
      step: saved.step,
      uploaded: saved.uploaded,
      newWords: null,
    };
  } catch {
    return null;
  }
}

/** The new key in place of the old, this browser's store gone, then a reload. */
export async function switchWebKey(
  pocketId: Id,
  key: { dataKey: Uint8Array; epoch: number },
  keys: KeyStore = new KeyStore(),
): Promise<void> {
  const remembered = (await keys.recall(pocketId)) !== null;
  await keys.keep(pocketId, key, { remember: remembered });
  await deleteDatabase(defaultIndexedDb(), storeDatabaseName(pocketId));
  window.location.reload();
}
