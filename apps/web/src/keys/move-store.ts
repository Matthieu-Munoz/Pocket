// The new key came to a browser whose own went stale. Fetched with the
// launch (launch.ts), which found that out: no page waits for it.
import { type Id, webCryptoProvider } from "@pocket/shared";
import { api } from "@/lib/api";
import type { LocalStoreHandle } from "@/local";
import { pendingEnvelopeItem, REFUSED_ENVELOPE } from "@/local/first-envelope";
import {
  saveRotation,
  storeForSwitch,
  switchWebKey,
  wordsFollow,
  wordsHere,
} from "./rotation";
import { wordsWait } from "./rotation-key";
import { heldWords } from "./words-held";

const provider = webCryptoProvider(globalThis.crypto);

/**
 * This browser's key went stale and the new one came (pairing, the 12
 * words): everything its store holds goes up under the new key, the words
 * it keeps are checked against the new key's envelope, then the store starts
 * again under it. A key older than the one it holds is refused before
 * anything is sent (`OlderKeyError`).
 */
export async function moveWebStore(input: {
  pocketId: Id;
  key: { dataKey: Uint8Array; epoch: number };
  remember: boolean;
  opened?: readonly string[];
  read: () => LocalStoreHandle | null;
}): Promise<void> {
  // The store's records go up, then it switches in place (`read`'s store).
  const { moveToNewKey } = await import("./rotation-operations");
  await moveToNewKey(
    {
      provider,
      api,
      pocketId: input.pocketId,
      ...storeForSwitch(input.pocketId, input.read),
      ...heldWords(wordsHere(), input.pocketId, input.opened),
      switchKey: async (key, seed) => {
        await switchWebKey(
          input.pocketId,
          key,
          seed,
          { remember: input.remember },
          input.read(),
        );
      },
    },
    input.key,
  );
  // One of this browser's own that waited for its words was for the key that
  // went: neither goes on.
  if (wordsWait(input.pocketId)) await saveRotation(input.pocketId, null);
  await wordsFollow(input.pocketId, input.remember).catch(() => {});
  // A refused first envelope's hold goes with the old key.
  clearRefusedEnvelope(localStorage, input.pocketId);
}

/**
 * The records moved under the Pocket's key (pairing over a refused first
 * envelope): the push may go again.
 */
export function clearRefusedEnvelope(
  storage: Pick<Storage, "getItem" | "removeItem">,
  pocketId: Id,
): void {
  if (storage.getItem(pendingEnvelopeItem(pocketId)) === REFUSED_ENVELOPE) {
    storage.removeItem(pendingEnvelopeItem(pocketId));
  }
}
