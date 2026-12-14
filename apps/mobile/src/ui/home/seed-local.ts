// The dev door's work (`pocket://dev/seed-local`, local-first, Task RMT1):
// a development build, signed in with dev sign-in, gets the example world
// in its local store, imported as the first-run migration would
// (`legacy.import` of its export). With no store yet, this phone registers
// (`POST devices`) and starts with a new random data key. A store that
// already holds a budget is left as it is. A release build: refused.
import type { ExportJson, Id, LocalStore, MeResponse } from "@pocket/shared";
import type { DataKeyEntry } from "@/data/local-store/key-store";

export type SeedDeps = {
  /** `__DEV__`. */
  dev: boolean;
  /** The open store, or null before a key. */
  current(): LocalStore | null;
  me(): Promise<MeResponse>;
  /** `POST devices` with this phone's X25519 public key (base64url). */
  register(publicKey: string): Promise<{ id: Id }>;
  publicKey(): Promise<string>;
  /** 32 random bytes. */
  randomKey(): Uint8Array;
  start(entry: DataKeyEntry): Promise<LocalStore>;
  /** The example world's export (loaded only when seeding). */
  world?: () => Promise<ExportJson>;
};

export type SeedResult = {
  kind: "seeded" | "already";
  transactions: number;
};

async function exampleExport(): Promise<ExportJson> {
  const { exportDataFrom } = await import("@pocket/shared");
  const { exampleWorld } = await import(
    "@pocket/shared/fixtures/example-world"
  );
  const { stateFromWorld } = await import(
    "@pocket/shared/fixtures/state-from-world"
  );
  return exportDataFrom(stateFromWorld(exampleWorld));
}

export async function seedLocal(deps: SeedDeps): Promise<SeedResult> {
  if (!deps.dev)
    throw new Error("The seed door is for development builds only");
  let store = deps.current();
  if (!store) {
    const me = await deps.me();
    const deviceId =
      me.deviceId ?? (await deps.register(await deps.publicKey())).id;
    store = await deps.start({
      pocketId: me.pocket.id,
      deviceId,
      epoch: me.pocket.keyEpoch,
      dataKey: deps.randomKey(),
    });
  }
  const before = store.state.all("transaction").length;
  if (before > 0) return { kind: "already", transactions: before };
  const answer = await store.run({
    type: "legacy.import",
    body: await (deps.world ?? exampleExport)(),
  });
  if ("error" in answer) throw new Error(answer.message);
  return {
    kind: "seeded",
    transactions: store.state.all("transaction").length,
  };
}
