// The Android first run's work (sign-in.md § First run, _Où garder ton
// budget ?_; local-first design §6.3): this phone registered as a device, a
// new data key, the store opened with it; synced, the 12 words and their
// envelope; on this phone only, no words and Cloud Sync off, the server
// told (`POST pocket/sync-mode {local, this phone}`), so other devices get
// the data-home screen. Only for a new Pocket (the shared `keyRoute`: no
// words yet and no other live device): any other is joined by pairing
// (`NotNewPocketError`), never given a second key. Safe to run again after
// a failure (offline at the upload): the key and the words already kept are
// reused, never made twice.
import {
  type ApiClient,
  bytesToBase64url,
  type CryptoProvider,
  envelopeForWords,
  type Id,
  type KeyRoute,
  keyRoute,
  newDataKey,
  newPhrase,
  type SyncMode,
} from "@pocket/shared";
import type { DataKeyEntry } from "@/data/local-store/key-store";
import type { PhraseVault } from "./phrase-vault";
import { type DeviceKeyVault, ensurePhoneDevice } from "./this-device";

export type FirstRunChoice = "synced" | "thisPhone";

export type FirstRunDeps = {
  provider: CryptoProvider;
  api: Pick<
    ApiClient,
    | "me"
    | "devicesRegister"
    | "keysEnvelopeGet"
    | "keysEnvelopePut"
    | "pocketSyncMode"
  >;
  /** This phone's label (_Pixel 8_). */
  label: string;
  /** Where this phone keeps its own pair. */
  deviceKeys: DeviceKeyVault;
  vault: Pick<PhraseVault, "read" | "keep">;
  /** The key already kept on this phone, if any. */
  currentKey(): Promise<Pick<DataKeyEntry, "dataKey" | "epoch"> | null>;
  startWithKey(entry: DataKeyEntry): Promise<unknown>;
  setSyncMode(mode: SyncMode): Promise<void>;
  choice: FirstRunChoice;
};

/** The Pocket already exists (its words, another device, or sync off elsewhere): this phone pairs. */
export class NotNewPocketError extends Error {
  readonly route: Exclude<KeyRoute, "newPocket">;
  constructor(route: Exclude<KeyRoute, "newPocket">) {
    super(`keys: not a new Pocket (${route})`);
    this.name = "NotNewPocketError";
    this.route = route;
  }
}

/** Where `/first-run` goes for this Pocket (checked again by `startPocket`). */
export async function firstRunRoute(
  api: Pick<ApiClient, "me" | "keysEnvelopeGet">,
): Promise<KeyRoute> {
  const [me, { envelope }] = await Promise.all([
    api.me(),
    api.keysEnvelopeGet(),
  ]);
  return keyRoute(me, envelope !== null);
}

export async function startPocket(
  deps: FirstRunDeps,
): Promise<{ pocketId: Id; words: string[] | null }> {
  const { me, deviceId } = await ensurePhoneDevice(deps);
  const pocketId = me.pocket.id;
  let key = await deps.currentKey();
  if (!key) {
    // Checked again right before the key is made (the screen's check may
    // be old): a Pocket that has its words or another device pairs.
    const { envelope } = await deps.api.keysEnvelopeGet();
    const route = keyRoute(me, envelope !== null);
    if (route !== "newPocket") throw new NotNewPocketError(route);
    const fresh = {
      dataKey: newDataKey(deps.provider),
      epoch: me.pocket.keyEpoch,
    };
    await deps.startWithKey({ pocketId, deviceId, ...fresh });
    key = fresh;
  }
  if (deps.choice === "thisPhone") {
    await deps.api.pocketSyncMode({
      body: { mode: "local", homeDeviceId: deviceId },
    });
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
