// A key that came to this phone (a pairing code or the 12 words): the store
// opens with it, or, open under an older epoch of the same Pocket (another
// device rotated the key) or under this phone's own key whose first envelope
// the relay refused (another device's first run made the Pocket's key at the
// same moment), everything it holds goes up under the new key first
// (`moveToNewKey`). Words this phone keeps that don't open the
// Pocket's envelope are forgotten either way: another device's rotation made
// new ones, and _Mots de récupération_ must never show these as noted.
// A stopped copy (sync went off with another home: the store's mark or the
// server's `stoppedAt`) never moves: as on the stopped screen, its old
// budget never reaches the new one. It goes aside, its unsent changes kept
// for the export and the sign-out's count, and the key's store starts empty
// (the relay refills it).
// The whole of it runs as key work (`key-work.ts`): the move wipes the store
// and opens it again, and the launch hook must not redirect meanwhile.
import {
  type ApiClient,
  type CarriedRows,
  type CryptoProvider,
  forgetWordsThatDontOpen,
  type HeldKey,
  type Id,
  keyProofOf,
  type LocalRecord,
  moveToNewKey,
  refuseOlderKey,
} from "@pocket/shared";
import type { KeyWork } from "./key-work";
import { handoverPath } from "./launch";
import type { PhraseVault } from "./phrase-vault";

export type HandoverDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "syncPush" | "syncPull" | "keysEnvelopeGet">;
  work: KeyWork;
  /** This phone registered as a device of the Pocket. */
  device(): Promise<{ pocketId: Id; deviceId: Id }>;
  /** The key the phone keeps, or null. */
  currentKey(): Promise<{
    pocketId: Id;
    epoch: number;
    dataKey: Uint8Array;
  } | null>;
  /** The open store's records, or null when it isn't open. */
  openRecords(): LocalRecord[] | null;
  /** Everything the open store carries to a new key (`LocalStore.carried`), or null. */
  carried(): Promise<CarriedRows | null>;
  /** The open store's first envelope was refused (its key isn't the Pocket's). */
  firstEnvelopeRefused(): boolean;
  /** The open copy was stopped when sync went off with another home. */
  copyStopped(): Promise<boolean>;
  /** The open copy moved aside (never resumed), then the key's store opened empty. */
  setAside(entry: KeyEntry): Promise<void>;
  vault: Pick<PhraseVault, "read" | "forget">;
  /** The store wiped, then opened under the new key. */
  switchStore(entry: KeyEntry): Promise<void>;
  /** The store opened with the key. */
  startWithKey(entry: KeyEntry): Promise<void>;
};

type KeyEntry = {
  pocketId: Id;
  deviceId: Id;
  dataKey: Uint8Array;
  epoch: number;
};

/** `key` as the relay knows it, when it is `pocketId`'s. */
export async function heldKeyOf(
  provider: CryptoProvider,
  key: { pocketId: Id; epoch: number; dataKey: Uint8Array } | null,
  pocketId: Id,
): Promise<HeldKey | null> {
  if (key?.pocketId !== pocketId) return null;
  return {
    epoch: key.epoch,
    proof: await keyProofOf(provider, key.dataKey),
  };
}

export function takeHandover(
  deps: HandoverDeps,
  handover: { dataKey: Uint8Array; epoch: number },
): Promise<void> {
  return deps.work.run(async () => {
    const { pocketId, deviceId } = await deps.device();
    const words = async () => (await deps.vault.read(pocketId))?.words ?? null;
    const forgetWords = () => deps.vault.forget();
    const kept = await deps.currentKey();
    if (kept?.pocketId === pocketId) refuseOlderKey(kept, handover);
    const open = deps.openRecords() !== null && kept ? kept : null;
    const refused = deps.firstEnvelopeRefused();
    if (open?.pocketId === pocketId && (await deps.copyStopped())) {
      await forgetWordsThatDontOpen({
        provider: deps.provider,
        api: deps.api,
        words,
        forgetWords,
      });
      await deps.setAside({ pocketId, deviceId, ...handover });
      return;
    }
    if (
      handoverPath({ open, pocketId, epoch: handover.epoch, refused }) ===
      "move"
    ) {
      await moveToNewKey(
        {
          provider: deps.provider,
          api: deps.api,
          pocketId,
          records: deps.openRecords,
          carried: deps.carried,
          held: () => heldKeyOf(deps.provider, kept, pocketId),
          words,
          forgetWords,
          switchKey: (key) => deps.switchStore({ pocketId, deviceId, ...key }),
        },
        handover,
      );
      return;
    }
    await forgetWordsThatDontOpen({
      provider: deps.provider,
      api: deps.api,
      words,
      forgetWords,
    });
    await deps.startWithKey({ pocketId, deviceId, ...handover });
  });
}
