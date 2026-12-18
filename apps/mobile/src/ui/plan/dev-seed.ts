// `pocket://dev/seed-local` (local-first plan, wave LC; development builds
// only): the example world put into the phone's local store by one command
// (`legacy.import`, the store bench's `worldImport`), so Plan, Comptes and
// the other screens can be checked on the emulator before the first run
// (keys-ux) exists. With no key yet it starts a new Pocket on this phone
// (a random data key, epoch 1); a store whose key is missing is left to the
// restore screen. Run twice, nothing changes: the import is zero-clocked.
// `?empty=1` only starts the new Pocket (nothing imported), so setup runs
// from its first step on the local store; a store already open is left as
// it is. `?stress=1` imports the finish round's stress additions too
// (`@pocket/shared/fixtures/stress-world`): new records only, so it merges
// into a store that holds the example world already.
import type { Id, LocalStore } from "@pocket/shared";
import { stressAdditions } from "@pocket/shared/fixtures/stress-world";
import type { LocalPhase } from "@/data/local-store";
import { worldImport } from "@/data/local-store/bench";
import type { DataKeyEntry } from "@/data/local-store/key-store";
import type { CommandRunner } from "./local-api";

export type SeedDeps = {
  /** Opens the store (`localController().open()`). */
  open: () => Promise<LocalPhase>;
  /** Saves a new key and opens its store (`startLocalWithKey`). */
  start: (entry: DataKeyEntry) => Promise<LocalStore>;
  newId: () => Id;
  randomBytes: (n: number) => Uint8Array;
};

export type SeedResult =
  | { ok: true; records: number }
  | { ok: false; reason: "keyMissing" | "failed" | "opening" | string };

export async function seedExampleWorld(
  deps: SeedDeps,
  options: { empty?: boolean; stress?: boolean } = {},
): Promise<SeedResult> {
  const phase = await deps.open();
  let store: CommandRunner;
  if (phase.phase === "ready" && options.empty)
    return { ok: false, reason: "ready" };
  if (phase.phase === "ready") store = phase.store;
  else if (phase.phase === "noKey")
    store = await deps.start({
      pocketId: deps.newId(),
      deviceId: deps.newId(),
      epoch: 1,
      dataKey: deps.randomBytes(32),
    });
  else return { ok: false, reason: phase.phase };
  if (options.empty) return { ok: true, records: 0 };
  const command = worldImport(options.stress ? stressAdditions() : undefined);
  if (command.type !== "legacy.import") return { ok: false, reason: "failed" };
  const outcome = await store.run<"legacy.import">(command);
  if ("error" in outcome) return { ok: false, reason: outcome.error };
  return { ok: true, records: outcome.result.records };
}
