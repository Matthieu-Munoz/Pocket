// The start (`firstMonth`) in real stores (owner round 4, Task E2): an app
// that doesn't know the kind keeps it aside, unread and unharmed, and a
// `.pocket` backup carries it.
import { afterEach, expect, it, vi } from "vitest";
import { deriveKeys } from "../crypto/envelope";
import { openFile, sealFile } from "../crypto/file";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { Id, IsoDate } from "../domain/primitives";
import { DEC, d, startOn } from "../engine/first-month.testkit";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import {
  fixtureRecord,
  recordsFromWorld,
  stateFromRecords,
} from "../fixtures/state-from-world";
import { monthSummaryOf } from "../views/services";
import { rulesOf } from "../views/support";
import { idFor } from "./ids";
import { parseRecord } from "./records";
import { LocalStore } from "./store";
import {
  bytes,
  MemoryAdapter,
  sealedRow,
  TEST_POCKET_ID,
  testProvider,
  toHex,
} from "./test-support";
import type { LocalRecord } from "./types";

/** Apps before this version: the kind is unknown to them. */
const app = vi.hoisted(() => ({ old: false }));
vi.mock("./records", async (importOriginal) => {
  const real = await importOriginal<typeof import("./records")>();
  return {
    ...real,
    parseRecord: (input: unknown) =>
      app.old && (input as { kind?: string } | null)?.kind === "firstMonth"
        ? { ok: false as const, reason: "version" as const }
        : real.parseRecord(input),
  };
});
vi.mock("../crypto/envelope", async (importOriginal) =>
  (await import("./test-support")).withFallback(await importOriginal()),
);

const p = testProvider();
const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
const { sealRecord, slotOf } = await import("../crypto/envelope");
const OTHER = "0193a5b2-7c00-7000-8000-0000000000b2" as Id;
const TODAY = d("2026-12-15") as IsoDate;
const NOW = Date.parse("2026-12-15T18:00:00.000Z");

const ACCOUNT = X.accounts.compteCourant;
const id = idFor("firstMonth", []);
const start = startOn("2026-12-15", { opening: 120000 });
const START = {
  ...fixtureRecord("firstMonth", {
    id,
    createdAt: start.at,
    updatedAt: start.at,
    ...start,
    month: DEC,
    made: { transactionIds: [], overrides: [] },
  }),
  hlc: `${Date.parse(start.at)}-0000-${OTHER}`,
} as LocalRecord;
/** The example world from décembre on, its first rule. */
const WORLD = recordsFromWorld(W).filter((r) => r.kind !== "monthStartRule");
const RULE = fixtureRecord("monthStartRule", {
  id: idFor("monthStartRule", [DEC]),
  createdAt: start.at,
  updatedAt: start.at,
  fromMonth: DEC,
  startDay: 5,
});

const stores: LocalStore[] = [];
afterEach(() => {
  app.old = false;
  for (const s of stores.splice(0)) s.close();
});
async function open(adapter: MemoryAdapter): Promise<LocalStore> {
  let n = 0;
  const store = await LocalStore.open(adapter, p, keys, {
    pocketId: TEST_POCKET_ID,
    deviceId: "0193a5b2-7c00-7000-8000-0000000000a1" as Id,
    wallMs: () => NOW,
    today: () => TODAY,
    newId: () =>
      `0193a5b2-7c00-7000-8000-00a1${(++n).toString(16).padStart(8, "0")}` as Id,
  });
  stores.push(store);
  return store;
}
const seal = (r: LocalRecord) => sealedRow({ slotOf, sealRecord }, p, keys, r);

it("an older app keeps the start aside, writes settings and a rule, and this one then reads the same start", async () => {
  app.old = true;
  const adapter = new MemoryAdapter();
  const old = await open(adapter);
  const rows = await Promise.all([...WORLD, RULE, START].map(seal));
  await old.applyPulled(rows, 1);
  expect([...adapter.quarantine.values()].map((q) => q.reason)).toEqual([
    "version",
  ]);
  expect(old.state.get("firstMonth", id)).toBeNull();
  expect(rulesOf(old.state)[0]).not.toHaveProperty("start");

  for (const out of [
    await old.run({ type: "settings.startDay", body: { startDay: 3 } }),
    await old.run({
      type: "settings.patch",
      body: { defaultAccountId: ACCOUNT },
    }),
  ]) {
    expect("error" in out).toBe(false);
  }
  // Nothing it sends is the start.
  const sent = old.pending(100).map((r) => toHex(r.slot));
  const slot = toHex((await seal(START)).slot);
  expect(sent.length).toBeGreaterThan(0);
  expect(sent).not.toContain(slot);
  old.close();

  app.old = false;
  const current = await open(adapter);
  expect(current.quarantineCount).toBe(0);
  expect(rulesOf(current.state)[0]?.start).toEqual(start);
});

it("a backup file then its restore: the same figures", async () => {
  const before = stateFromRecords([...WORLD, RULE, START]);
  const summary = monthSummaryOf(before, DEC, TODAY);
  expect(summary?.figures.opening).toBe(120000);
  const header = {
    pocketId: TEST_POCKET_ID,
    envelope: bytes(V.recovery.envelope),
  };
  const plain = new TextEncoder().encode(
    JSON.stringify([...WORLD, RULE, START]),
  );
  const file = await sealFile(p, keys, header, plain);
  const read = JSON.parse(
    new TextDecoder().decode(await openFile(p, keys, file)),
  ) as unknown[];
  const restored = stateFromRecords(
    read.map((r) => {
      const parsed = parseRecord(r);
      if (!parsed.ok) throw new Error(parsed.reason);
      return parsed.record;
    }),
  );
  expect(monthSummaryOf(restored, DEC, TODAY)).toEqual(summary);
});
