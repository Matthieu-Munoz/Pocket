// The relay's rows, read back under a key: what a rotation sent, and whether
// a saved rotation's key is the Pocket's.
import type { ApiClient } from "../api/client";
import type { SealedRecordWire } from "../api/relay";
import { base64urlToBytes } from "../crypto/bytes";
import { openRecord } from "../crypto/envelope";
import {
  CryptoError,
  type CryptoProvider,
  type PocketKeys,
} from "../crypto/types";
import type { Id } from "../domain/primitives";

/** Every row of the relay, page after page, until `each` answers false. */
export async function eachRow(
  api: Pick<ApiClient, "syncPull">,
  each: (row: SealedRecordWire) => Promise<boolean>,
): Promise<void> {
  let after = 0;
  for (;;) {
    const page = await api.syncPull({ query: { after } });
    for (const row of page.records) if (!(await each(row))) return;
    if (!page.more || page.seq <= after) return;
    after = page.seq;
  }
}

/** A relay row opened under `keys`, or null. */
export async function openWire(
  deps: { provider: CryptoProvider; pocketId: Id },
  keys: PocketKeys,
  row: SealedRecordWire,
): Promise<unknown> {
  if (row.epoch !== keys.epoch) return null;
  const slot = base64urlToBytes(row.slot);
  const ctx = { pocketId: deps.pocketId, slot, hlc: row.hlc };
  try {
    return await openRecord(
      deps.provider,
      keys,
      ctx,
      base64urlToBytes(row.blob),
    );
  } catch (error) {
    if (error instanceof CryptoError) return null;
    throw error;
  }
}
