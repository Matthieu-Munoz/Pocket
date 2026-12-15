// This phone joining a Pocket that already has its key (pairing.md): by a
// code another device approves, or by the 12 words. Either way the phone is
// registered first (`ensurePhoneDevice`, as the first run and the owner's
// migration are): the relay answers keys and pairings to the Pocket's
// devices only.
import {
  type ApiClient,
  base64urlToBytes,
  type CryptoProvider,
  dataKeyFromWords,
  NoEnvelopeError,
  type OpenPairing,
  openPairing,
} from "@pocket/shared";
import {
  type DeviceKeyVault,
  ensurePhoneDevice,
  phonePair,
} from "./this-device";

type JoinDeps<K extends keyof ApiClient> = {
  api: Pick<ApiClient, "me" | "devicesRegister" | K>;
  provider: CryptoProvider;
  label: string;
  deviceKeys: DeviceKeyVault;
};

/** The phone being added: its code, with the pair it keeps, shown as a QR. */
export async function openThisPhonePairing(
  deps: JoinDeps<"pairingsCreate" | "pairingsApprove" | "pairingsPoll"> & {
    /** The server this phone talks to: the code is an address on it. */
    origin: string;
  },
): Promise<OpenPairing> {
  await ensurePhoneDevice(deps);
  const pair = await phonePair(deps.provider, deps.deviceKeys);
  return openPairing(deps.provider, deps.api, deps.origin, pair);
}

/** _J’ai mes 12 mots_: the data key from the Pocket's envelope (WrongWordsError, PhraseError, NoEnvelopeError). */
export async function keyFromWords(
  deps: JoinDeps<"keysEnvelopeGet">,
  words: string[],
): Promise<{ dataKey: Uint8Array; epoch: number }> {
  await ensurePhoneDevice(deps);
  const { envelope } = await deps.api.keysEnvelopeGet();
  if (!envelope) throw new NoEnvelopeError();
  const dataKey = await dataKeyFromWords(
    deps.provider,
    words,
    base64urlToBytes(envelope.blob),
    envelope.epoch,
  );
  return { dataKey, epoch: envelope.epoch };
}
