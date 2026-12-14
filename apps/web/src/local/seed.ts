// The example world as sealed rows, as the relay would hold them (design
// §12): what `seedEncrypted` (e2e/world.ts) inserts into a spec's database
// and what the store's tests pull. Test and E2E use only, with the fixed
// test key of the crypto vectors; no app code imports it.
import {
  type CryptoProvider,
  type Id,
  type PocketKeys,
  type SealedRow,
  sealRecord,
  slotOf,
} from "@pocket/shared";
import {
  type ExampleWorld,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { recordsFromWorld } from "@pocket/shared/fixtures/state-from-world";

/** Every live row of `world` (`recordsFromWorld`) sealed for `pocketId`, at the fixture's zero clock. */
export async function sealedWorld(
  provider: CryptoProvider,
  keys: PocketKeys,
  pocketId: Id,
  world: ExampleWorld = exampleWorld,
): Promise<SealedRow[]> {
  const rows: SealedRow[] = [];
  for (const record of recordsFromWorld(world)) {
    const slot = await slotOf(provider, keys, record.kind, record.id);
    const blob = await sealRecord(
      provider,
      keys,
      { pocketId, slot, hlc: record.hlc },
      record,
    );
    rows.push({ slot, epoch: keys.epoch, hlc: record.hlc, blob });
  }
  return rows;
}
