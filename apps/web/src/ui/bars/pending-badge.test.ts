// The Comptes badge reads the browser's store (plan, Task WT1): the live
// pending transfers, counted as before, with no request to the server.
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it, vi } from "vitest";
import { pendingOnStore, refreshPendingBadge } from "./pending-badge";

vi.mock("@/lib/api", () => ({
  api: new Proxy(
    {},
    {
      get: () => {
        throw new Error("the badge reads the store, never the API");
      },
    },
  ),
}));

describe("the Comptes badge on the store", () => {
  it("counts the live pending transfers", () => {
    const state = stateFromWorld(exampleWorld);
    const live = exampleWorld.pendingTransfers.filter(
      (p) => p.doneAt === null && p.deletedAt === null,
    );
    expect(
      pendingOnStore(state)
        .map((p) => p.id)
        .sort(),
    ).toEqual(live.map((p) => p.id).sort());
  });

  it("refreshPendingBadge asks nothing of the server", async () => {
    await expect(refreshPendingBadge()).resolves.toBeUndefined();
  });
});
