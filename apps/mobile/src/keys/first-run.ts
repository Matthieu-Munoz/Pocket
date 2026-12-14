// The Android first run's work (sign-in.md § First run, _Où garder ton
// budget ?_; local-first design §6.3): this phone registered as a device, a
// new data key, the store opened with it; synced, the 12 words and their
// envelope; on this phone only, no words and Cloud Sync off. Safe to run
// again after a failure (offline at the upload): the key and the words
// already kept are reused, never made twice.
import {
  type ApiClient,
  bytesToBase64url,
  type CryptoProvider,
  envelopeForWords,
  type Id,
  newDataKey,
  newPhrase,
  type SyncMode,
} from "@pocket/shared";
import type { DataKeyEntry } from "@/data/local-store/key-store";
import type { PhraseVault } from "./phrase-vault";
import { ensurePhoneDevice } from "./this-device";

export type FirstRunChoice = "synced" | "thisPhone";

export type FirstRunDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "me" | "devicesRegister" | "keysEnvelopePut">;
  /** This phone's label (_Pixel 8_). */
  label: string;
  vault: Pick<PhraseVault, "read" | "keep">;
  /** The key already kept on this phone, if any. */
  currentKey(): Promise<Pick<DataKeyEntry, "dataKey" | "epoch"> | null>;
  startWithKey(entry: DataKeyEntry): Promise<unknown>;
  setSyncMode(mode: SyncMode): Promise<void>;
  choice: FirstRunChoice;
};

export async function startPocket(
  deps: FirstRunDeps,
): Promise<{ pocketId: Id; words: string[] | null }> {
  const { me, deviceId } = await ensurePhoneDevice(deps);
  const pocketId = me.pocket.id;
  let key = await deps.currentKey();
  if (!key) {
    const fresh = {
      dataKey: newDataKey(deps.provider),
      epoch: me.pocket.keyEpoch,
    };
    await deps.startWithKey({ pocketId, deviceId, ...fresh });
    key = fresh;
  }
  if (deps.choice === "thisPhone") {
    await deps.setSyncMode("local");
    return { pocketId, words: null };
  }
  let words = (await deps.vault.read(pocketId))?.words ?? null;
  if (!words) {
    words = newPhrase(deps.provider);
    await deps.vault.keep(pocketId, words);
  }
  const blob = await envelopeForWords(
    deps.provider,
    words,
    key.dataKey,
    key.epoch,
  );
  await deps.api.keysEnvelopePut({
    body: { kind: "recovery", epoch: key.epoch, blob: bytesToBase64url(blob) },
  });
  return { pocketId, words };
}
