// The backup file saved at step 2 of turning sync off (sync.md § Turning sync
// off: "Step 2 downloads the backup itself", the browser holding the whole
// budget): every record, tombstones included, and the rows this browser
// can't read as they are. The file itself is `@pocket/shared`'s `sealBackup`,
// the one Android saves and restores.
//
// It opens with the 12 words: with those this browser keeps while they open
// the Pocket's envelope, else with those the person types, checked against
// it. The envelope the relay answers never goes in the file unchecked.
import {
  type ApiClient,
  base64urlToBytes,
  type CryptoProvider,
  dataKeyFromWords,
  envelopeForWords,
  envelopeOpens,
  type Id,
  type LocalRecord,
  type LocalState,
  RECORD_KINDS,
  type SealedRow,
  sealBackup,
} from "@pocket/shared";
import type { KeptPhrase } from "@/keys/vault";

/** Every record of the state, tombstones included. */
export function allRecords(state: LocalState): LocalRecord[] {
  return RECORD_KINDS.flatMap((kind) => state.records(kind)) as LocalRecord[];
}

type Key = { dataKey: Uint8Array; epoch: number };

/**
 * The envelope the file carries. `typed`: the words the person typed, null
 * before they were asked for. `ask`: this browser has none it can count on;
 * `wrong`: the typed ones don't open the Pocket; `none`: the Pocket has no
 * words yet.
 */
export async function backupEnvelope(
  d: {
    provider: CryptoProvider;
    api: Pick<ApiClient, "keysEnvelopeGet">;
    held: KeptPhrase | null;
  },
  key: Key,
  typed: readonly string[] | null,
): Promise<Uint8Array | "ask" | "wrong" | "none"> {
  const { provider, held } = d;
  const { envelope } = await d.api.keysEnvelopeGet();
  // At another epoch (another device changed the key), the words are still the
  // Pocket's: the file's own envelope is made for the key it is under.
  const opens = async (words: readonly string[]) => {
    if (!envelope) return false;
    const blob = base64urlToBytes(envelope.blob);
    if (envelope.epoch === key.epoch)
      return envelopeOpens(provider, words, blob, key);
    return dataKeyFromWords(provider, words, blob, envelope.epoch).then(
      () => true,
      () => false,
    );
  };
  const sealed = (words: readonly string[]) =>
    envelopeForWords(provider, words, key.dataKey, key.epoch);
  if (typed === null) {
    if (held && (await opens(held.words))) return sealed(held.words);
    return held || envelope ? "ask" : "none";
  }
  // The same as those kept here: made for this very budget.
  const same = held?.words.every((w, i) => w === typed[i]) ?? false;
  if (same || (await opens(typed))) return sealed(typed);
  // With no envelope, nothing says whether they are the right ones.
  return envelope ? "wrong" : "none";
}

/** The `.pocket` file's bytes. */
export function backupFile(
  provider: CryptoProvider,
  pocketId: Id,
  key: Key,
  envelope: Uint8Array,
  state: LocalState,
  unread: readonly SealedRow[],
): Promise<Uint8Array> {
  return sealBackup(
    provider,
    { pocketId, epoch: key.epoch, dataKey: key.dataKey },
    envelope,
    allRecords(state),
    unread,
  );
}
