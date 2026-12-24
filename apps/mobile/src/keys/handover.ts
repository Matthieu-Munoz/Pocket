// A key that came to this phone (a pairing code or the 12 words): the store
// opens with it, or, open under an older epoch of the same Pocket (another
// device rotated the key) or under this phone's own key whose first envelope
// the relay refused (another device's first run made the Pocket's key at the
// same moment), everything it holds goes up under the new key first
// (`moveToNewKey`). Words this phone keeps that don't open the Pocket's
// envelope are marked as to check, so _Mots de récupération_ never shows them
// as noted; they go only when the person has just typed the ones that do.
// A stopped copy (sync went off with another home: the store's mark or the
// server's `stoppedAt`) never moves: as on the stopped screen, its old
// budget never reaches the new one. It goes aside, its unsent changes kept
// for the export and the sign-out's count, and the key's store starts empty
// (the relay refills it). A stopped device reads nothing of the Pocket: the
// relay lets it back in first, with the key that came (`comeBack`), and
// nothing changes here or there when that key isn't the Pocket's.
// The whole of it runs as key work (`key-work.ts`): the move wipes the store
// and opens it again, and the launch hook must not redirect meanwhile.
import {
  type ApiClient,
  ApiError,
  base64urlToBytes,
  type CarriedRows,
  CryptoError,
  type CryptoProvider,
  deriveKeys,
  forgetWordsThatDontOpen,
  type HeldKey,
  type Id,
  keyProofOf,
  type LocalRecord,
  moveToNewKey,
  openRecord,
  refuseOlderKey,
  type StoreSeed,
} from "@pocket/shared";
import type { KeyWork } from "./key-work";
import { handoverPath } from "./launch";
import type { PhraseVault } from "./phrase-vault";

export type HandoverDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "syncPush" | "syncPull" | "keysEnvelopeGet">;
  /** Throws once a sign-out began: nothing is kept or sent after. */
  check?(): void;
  /** The 12 words that just opened the envelope, when the key came by them. */
  opened?: readonly string[] | null;
  /** The key opens the Pocket's rows (`keyReadsPocket`), asked before it is kept. */
  reads?(key: {
    pocketId: Id;
    dataKey: Uint8Array;
    epoch: number;
  }): Promise<boolean | null>;
  /** Changes kept here that a key opens nothing of (`LocalController.keptUnread`). */
  keptUnread?(entry: KeyEntry): Promise<number>;
  work: KeyWork;
  /** This phone registered as a device of the Pocket; `stopped`: the server stopped it when sync went off. */
  device(): Promise<{ pocketId: Id; deviceId: Id; stopped?: boolean }>;
  /** A stopped device let back in with this key; its copy here, if any, marked stopped first. */
  comeBack?(key: { dataKey: Uint8Array; epoch: number }): Promise<void>;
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
  vault: Pick<PhraseVault, "read" | "forget" | "doubt">;
  /** The store replaced by the same records under the new key (`seed`), then opened. */
  switchStore(entry: KeyEntry, seed: StoreSeed | null): Promise<void>;
  /** The store opened with the key. */
  startWithKey(entry: KeyEntry): Promise<void>;
};

type KeyEntry = {
  pocketId: Id;
  deviceId: Id;
  dataKey: Uint8Array;
  epoch: number;
};

/** The key that came opens none of the Pocket's rows: it isn't kept. */
export class WrongKeyError extends Error {
  constructor() {
    super("keys: this key doesn't open the Pocket");
    this.name = "WrongKeyError";
  }
}

/**
 * The Pocket holds nothing under the key that came, while this phone keeps
 * changes another key sealed: the key isn't taken over them, as if the
 * budget were empty. They stay, and the page says so.
 */
export class KeptUnreadError extends Error {
  constructor(readonly count: number) {
    super("keys: a copy kept here is under another key");
    this.name = "KeptUnreadError";
  }
}

/** Whether two entries are one key at one epoch. */
export const opensSameKey = (
  a: { dataKey: Uint8Array; epoch: number },
  b: { dataKey: Uint8Array; epoch: number },
): boolean => a.epoch === b.epoch && sameBytes(a.dataKey, b.dataKey);

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);

/**
 * Whether `key` opens one of the relay's rows of its epoch; null with none
 * to try (a Pocket with nothing in it yet).
 */
export async function keyReadsPocket(
  provider: CryptoProvider,
  api: Pick<ApiClient, "syncPull">,
  key: { pocketId: Id; dataKey: Uint8Array; epoch: number },
): Promise<boolean | null> {
  const keys = await deriveKeys(provider, key.dataKey, key.epoch);
  let after = 0;
  let tried = 0;
  for (;;) {
    const page = await api.syncPull({ query: { after } });
    for (const row of page.records) {
      if (row.epoch !== key.epoch) continue;
      tried++;
      const slot = base64urlToBytes(row.slot);
      try {
        await openRecord(
          provider,
          keys,
          { pocketId: key.pocketId, slot, hlc: row.hlc },
          base64urlToBytes(row.blob),
        );
        return true;
      } catch (error) {
        if (!(error instanceof CryptoError)) throw error;
      }
    }
    if (!page.more || page.seq <= after) return tried === 0 ? null : false;
    after = page.seq;
  }
}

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
    const { pocketId, deviceId, stopped } = await deps.device();
    const words = async () => (await deps.vault.read(pocketId))?.words ?? null;
    const forgetWords = () => deps.vault.forget();
    const kept = await deps.currentKey();
    if (kept?.pocketId === pocketId) refuseOlderKey(kept, handover);
    deps.check?.();
    if (stopped) {
      try {
        await deps.comeBack?.(handover);
      } catch (error) {
        if (error instanceof ApiError && error.code === "key_refused")
          throw new WrongKeyError();
        throw error;
      }
    }
    const reads = await deps.reads?.({ pocketId, ...handover });
    if (reads === false) throw new WrongKeyError();
    if (reads === null && deps.openRecords() === null) {
      const entry = { pocketId, deviceId, ...handover };
      const unread = (await deps.keptUnread?.(entry)) ?? 0;
      if (unread > 0) throw new KeptUnreadError(unread);
    }
    deps.check?.();
    const doubtWords = () => deps.vault.doubt(pocketId, true);
    const { opened } = deps;
    const open = deps.openRecords() !== null && kept ? kept : null;
    const refused = deps.firstEnvelopeRefused();
    if (
      open?.pocketId === pocketId &&
      (stopped || (await deps.copyStopped()))
    ) {
      await forgetWordsThatDontOpen({
        provider: deps.provider,
        api: deps.api,
        words,
        opened,
        forgetWords,
        doubtWords,
      });
      await deps.setAside({ pocketId, deviceId, ...handover });
      return;
    }
    if (
      handoverPath({
        open,
        pocketId,
        epoch: handover.epoch,
        refused,
        sameKey: open ? sameBytes(open.dataKey, handover.dataKey) : false,
      }) === "move"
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
          opened,
          forgetWords,
          doubtWords,
          switchKey: (key, seed) =>
            deps.switchStore({ pocketId, deviceId, ...key }, seed),
        },
        handover,
      );
      return;
    }
    await forgetWordsThatDontOpen({
      provider: deps.provider,
      api: deps.api,
      words,
      opened,
      forgetWords,
      doubtWords,
    });
    await deps.startWithKey({ pocketId, deviceId, ...handover });
  });
}
