// The dev door `pocket://dev/seed-local` (local-first, Task RMT1): a
// development build signs in with dev sign-in, then this puts the example
// world into the phone's local store, the way the emulator checks need it.
import type { Id, LocalStore, MeResponse } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { type SeedDeps, seedLocal } from "./seed-local";
import { emptyStore, worldStore } from "./test-store";

const POCKET = "01939a00-0000-7000-8000-0000000000aa" as Id;
const DEVICE = "01939a00-0000-7000-8000-0000000000bb" as Id;

/** What the first-run import leaves in a store (the reference). */
const imported = async () =>
  (await worldStore()).store.state.all("transaction").length;

function deps(store: LocalStore | null, over: Partial<SeedDeps> = {}) {
  const started = vi.fn(async () => {
    if (!fresh) throw new Error("no store");
    return fresh;
  });
  let fresh: LocalStore | null = null;
  const d: SeedDeps = {
    dev: true,
    current: () => store,
    me: vi.fn(
      async () =>
        ({
          pocket: { id: POCKET, keyEpoch: 1 },
          deviceId: null,
        }) as unknown as MeResponse,
    ),
    register: vi.fn(async () => ({ id: DEVICE })),
    publicKey: vi.fn(async () => "public-key"),
    randomKey: () => new Uint8Array(32).fill(7),
    start: started,
    ...over,
  };
  return {
    d,
    started,
    withFresh(s: LocalStore) {
      fresh = s;
    },
  };
}

describe("seedLocal", () => {
  it("a release build: refused, nothing asked of the server", async () => {
    const t = deps(null, { dev: false });
    await expect(seedLocal(t.d)).rejects.toThrow("development builds only");
    expect(t.d.me).not.toHaveBeenCalled();
  });

  it("no store yet: registers this phone, starts with a new key, imports the world", async () => {
    const { store } = await emptyStore();
    const t = deps(null);
    t.withFresh(store);
    const r = await seedLocal(t.d);
    expect(t.d.register).toHaveBeenCalledWith("public-key");
    expect(t.started).toHaveBeenCalledWith(
      expect.objectContaining({ pocketId: POCKET, deviceId: DEVICE, epoch: 1 }),
    );
    const n = await imported();
    expect(n).toBeGreaterThan(0);
    expect(r).toEqual({ kind: "seeded", transactions: n });
  });

  it("the store open and empty: the world goes into it, no new key", async () => {
    const { store } = await emptyStore();
    const t = deps(store);
    await expect(seedLocal(t.d)).resolves.toMatchObject({ kind: "seeded" });
    expect(t.started).not.toHaveBeenCalled();
  });

  it("the store already holds a budget: left as it is", async () => {
    const { store } = await worldStore();
    const t = deps(store);
    await expect(seedLocal(t.d)).resolves.toEqual({
      kind: "already",
      transactions: await imported(),
    });
  });
});
