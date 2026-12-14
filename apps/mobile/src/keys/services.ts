// The keys' work on this phone, wired to the real modules: the relay with the
// session's token, SecureStore, the local store's controller and this
// phone's crypto. The screens call these; the logic lives in the shared
// `keys` module and in `first-run.ts` (tested there).
import {
  type ApiClient,
  answerPairing,
  base64urlToBytes,
  createApiClient,
  dataKeyFromWords,
  type Id,
  type LocalRecord,
  type OpenPairing,
  openPairing,
  type PairingPoll,
  pollPairing,
  RECORD_KINDS,
  type RotationState,
  rosterFrom,
  rotateKey,
  startRotation,
} from "@pocket/shared";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { cryptoProvider } from "@/crypto/provider";
import { API_URL } from "@/data/api";
import { getSessionToken } from "@/data/auth";
import { startLocalWithKey } from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import { createKeyStore } from "@/data/local-store/key-store";
import { type FirstRunChoice, startPocket } from "./first-run";
import { createPhraseVault } from "./phrase-vault";
import { createRotationStore } from "./rotation-store";
import { ensurePhoneDevice } from "./this-device";

export const provider = cryptoProvider();

/** The relay with this session's token (the client in `@/data/api` has none). */
export const keysApi: ApiClient = createApiClient({
  baseUrl: API_URL,
  fetch: (url, init) => fetch(url, init),
  getToken: getSessionToken,
});

export const phraseVault = createPhraseVault(SecureStore);
const dataKeys = createKeyStore(SecureStore);

/** _Pixel 8_: the model, as Android names it. */
export const phoneLabel = (): string => Device.modelName ?? "Android";

/** The data key this phone holds, or null. */
export const currentKey = () => dataKeys.read();

/** _Continuer_ on _Où garder ton budget ?_. */
export function startFirstRun(choice: FirstRunChoice) {
  const controller = localController();
  return startPocket({
    provider,
    api: keysApi,
    label: phoneLabel(),
    vault: phraseVault,
    currentKey,
    startWithKey: (entry) => startLocalWithKey(entry),
    setSyncMode: (mode) => controller.setSyncMode(mode),
    choice,
  });
}

/** The phone being added: its code, shown as a QR. */
export const openPhonePairing = (): Promise<OpenPairing> =>
  openPairing(provider, keysApi);

export const pollPhonePairing = (pairing: OpenPairing): Promise<PairingPoll> =>
  pollPairing(provider, keysApi, pairing);

/** The key came (a code or the 12 words): the store opens with it. */
export async function startWithHandover(handover: {
  dataKey: Uint8Array;
  epoch: number;
}): Promise<void> {
  const { me, deviceId } = await ensurePhoneDevice({
    api: keysApi,
    provider,
    label: phoneLabel(),
  });
  await startLocalWithKey({
    pocketId: me.pocket.id as Id,
    deviceId,
    epoch: handover.epoch,
    dataKey: handover.dataKey,
  });
}

/** _J’ai mes 12 mots_: the envelope opened with them (WrongWordsError, PhraseError). */
export async function unlockWithWords(words: string[]): Promise<void> {
  const { envelope } = await keysApi.keysEnvelopeGet();
  if (!envelope) throw new Error("keys: no envelope");
  const dataKey = await dataKeyFromWords(
    provider,
    words,
    base64urlToBytes(envelope.blob),
    envelope.epoch,
  );
  await startWithHandover({ dataKey, epoch: envelope.epoch });
}

/** _Ajouter_ on the scanned code: the key, sealed with the code's secret. */
export async function approveCode(qr: string): Promise<void> {
  const key = await currentKey();
  if (!key) throw new Error("keys: no key on this phone");
  const me = await keysApi.me();
  await answerPairing(provider, keysApi, qr, {
    dataKey: key.dataKey,
    epoch: key.epoch,
    roster: rosterFrom(me.devices),
  });
}

export const rotations = createRotationStore(SecureStore);

/**
 * _Il a été perdu ou volé_ (devices.md § Key rotation): every record sealed
 * again with a new key, the envelope with new words when this phone holds
 * them, then this phone's store opened with the new key (its rows come back
 * from the relay). Resumes a saved rotation. Run once the outbox is empty.
 */
export async function rotateFromPhone(
  onProgress: (fraction: number) => void,
): Promise<{ newWords: string[] | null }> {
  const controller = localController();
  const phase = controller.getPhase();
  if (phase.phase !== "ready") throw new Error("keys: the store is not open");
  const store = phase.store;
  const key = await currentKey();
  if (!key) throw new Error("keys: no key on this phone");
  const { pocketId, deviceId } = key;
  const saved = await rotations.read();
  const from: RotationState =
    saved ?? (await startRotation(provider, { epoch: key.epoch }));
  const out = await rotateKey(
    {
      provider,
      api: keysApi,
      pocketId,
      records: () =>
        RECORD_KINDS.flatMap((kind) =>
          store.state.records(kind),
        ) as LocalRecord[],
      save: (state) => rotations.save(state),
      words: async () => (await phraseVault.read(pocketId))?.words ?? null,
      switchKey: async (next) => {
        await controller.wipe();
        await startLocalWithKey({ pocketId, deviceId, ...next });
      },
      onProgress,
    },
    from,
  );
  if (out.newWords) await phraseVault.keep(pocketId, out.newWords);
  return { newWords: out.newWords };
}
