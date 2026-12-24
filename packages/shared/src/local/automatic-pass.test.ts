// `automatic.materialize` runs pass after pass while one says there is more.
import { afterEach, expect, it, vi } from "vitest";
import { runCommand } from "../commands/run";
import { deriveKeys } from "../crypto/envelope";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { Id, IsoDate } from "../domain/primitives";
import { LocalStore } from "./store";
import {
  bytes,
  MemoryAdapter,
  TEST_POCKET_ID,
  testProvider,
} from "./test-support";

vi.mock("../commands/run", async (original) => ({
  ...(await original<typeof import("../commands/run")>()),
  runCommand: vi.fn(),
}));

let store: LocalStore | null = null;
afterEach(() => store?.close());

it("stops at a pass that wrote nothing, even when it says there is more", async () => {
  const p = testProvider();
  store = await LocalStore.open(
    new MemoryAdapter(),
    p,
    await deriveKeys(p, bytes(V.dataKey), V.epoch),
    {
      pocketId: TEST_POCKET_ID,
      deviceId: V.deviceId as Id,
      wallMs: () => Date.parse("2026-12-12T09:00:00.000Z"),
      today: () => "2026-12-12" as IsoDate,
      newId: () => V.deviceId as Id,
    },
  );
  const run = vi.mocked(runCommand);
  run.mockReturnValue({
    writes: [],
    result: { logged: 60, more: true },
    notes: [],
  } as never);
  const outcome = await store.run({ type: "automatic.materialize" });
  expect(run).toHaveBeenCalledTimes(1);
  expect(outcome).toMatchObject({ result: { logged: 60 } });
});
