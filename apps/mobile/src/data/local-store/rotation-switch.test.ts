// The last step of a rotation on the phone's own database: what the relay
// couldn't take under the new key stays in the new store, waits in its
// outbox and counts as unsent.
import { DatabaseSync } from "node:sqlite";
import {
  base64urlToBytes,
  bytesToBase64url,
  deriveKeys,
  type Id,
  type IsoDate,
  keyProofOf,
  type LocalRecord,
  RECORD_KINDS,
  type RotationState,
  rotateKey,
  type SealedRecordWire,
  slotOf,
} from "@pocket/shared";
import { expect, it } from "vitest";
import { createLocalController } from "./controller";
import { createKeyStore } from "./key-store";
import { createSqliteAdapter } from "./sqlite-adapter";
import {
  FakeRelay,
  provider,
  TEST_DATA_KEY,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
} from "./test-support";

const entry = {
  pocketId: TEST_POCKET_ID,
  deviceId: TEST_DEVICE_ID,
  epoch: 1,
  dataKey: TEST_DATA_KEY,
};
const next = { ...entry, epoch: 2, dataKey: new Uint8Array(32).fill(7) };

function phone(raw: DatabaseSync, items: Map<string, string>) {
  let n = 0;
  const relay = new FakeRelay();
  const c = createLocalController({
    adapter: async () => createSqliteAdapter(testDb(raw)),
    keys: createKeyStore({
      getItemAsync: async (k) => items.get(k) ?? null,
      setItemAsync: async (k, v) => {
        items.set(k, v);
      },
      deleteItemAsync: async (k) => {
        items.delete(k);
      },
    }),
    provider,
    relay: {
      pull: async (after) => relay.pull(after),
      push: async (rows) => relay.push(rows),
    },
    wallMs: () => Date.parse("2026-12-13T10:00:00.000Z") + n,
    today: () => "2026-12-13" as IsoDate,
    newId: () =>
      `01939a00-0000-7000-8000-${(++n).toString(16).padStart(12, "0")}` as Id,
  });
  c.setOnline(false);
  const store = () => {
    const phase = c.getPhase();
    if (phase.phase !== "ready") throw new Error(phase.phase);
    return phase.store;
  };
  return { c, store, relay };
}

it("a record the relay couldn't take at the switch is in the new store, its outbox and the unsent count", async () => {
  const raw = new DatabaseSync(":memory:");
  const items = new Map<string, string>();
  const { c, store, relay } = phone(raw, items);
  await c.startWithKey(entry);
  const { createdId } = (await store().run({
    type: "account.create",
    body: {
      name: "Livret",
      kind: "savings",
      startingBalance: 0,
      startingDate: "2026-12-01",
      sortOrder: 0,
    },
  } as never)) as { createdId?: Id };
  const [row] = store().state.records("account") as LocalRecord[];
  if (!row) throw new Error("no account");
  expect(createdId ?? row.id).toBe(row.id);

  // Under the new key, a row nobody can open already stands in its slot.
  const keys = await deriveKeys(provider, next.dataKey, 2);
  const slot = await slotOf(provider, keys, "account", row.id);
  relay.push([
    {
      slot,
      epoch: 2,
      hlc: `9${row.hlc.slice(1)}`,
      blob: new Uint8Array(64).fill(3),
    },
  ]);

  let saved: RotationState | null = {
    pocketId: entry.pocketId,
    epoch: 2,
    dataKey: next.dataKey,
    step: "switch",
    uploaded: 0,
    newWords: null,
  };
  const never = async (): Promise<never> => {
    throw new Error("unexpected call");
  };
  await rotateKey(
    {
      provider,
      pocketId: entry.pocketId,
      records: () =>
        RECORD_KINDS.flatMap(
          (kind) => store().state.records(kind) as LocalRecord[],
        ),
      carried: () => store().carried(),
      held: async () => ({
        epoch: 1,
        proof: await keyProofOf(provider, entry.dataKey),
      }),
      save: async (state) => {
        saved = state;
      },
      words: never,
      keepWords: never,
      switchKey: async (key, seed) => {
        await c.switchKey({ ...entry, ...key }, seed);
      },
      api: {
        me: never,
        keysRotate: never,
        keysEnvelopeGet: never,
        keysEnvelopePut: never,
        devicesKey: async () => ({ confirmed: true, allUpdated: true }),
        syncPush: async ({
          body,
        }: {
          body: { records: SealedRecordWire[] };
        }) => {
          const answer = relay.push(
            body.records.map((r) => ({
              slot: base64urlToBytes(r.slot),
              epoch: r.epoch,
              hlc: r.hlc,
              blob: base64urlToBytes(r.blob),
            })),
          );
          return {
            seq: answer.seq,
            superseded: answer.superseded.map((s) => ({
              slot: bytesToBase64url(s.slot),
              hlc: s.hlc,
            })),
          };
        },
        syncPull: async ({ query }: { query?: { after?: unknown } } = {}) => {
          const page = relay.pull(Number(query?.after ?? 0));
          return {
            ...page,
            records: page.records.map((r) => ({
              slot: bytesToBase64url(r.slot),
              epoch: r.epoch,
              hlc: r.hlc,
              blob: bytesToBase64url(r.blob),
            })),
          };
        },
      } as never,
    },
    saved,
  );
  expect(saved).toBeNull();

  const check = async (p: typeof c, s: typeof store) => {
    expect(s().meta.epoch).toBe(2);
    expect(s().state.records("account")).toHaveLength(1);
    expect((await s().unsentRecords()).map((r) => r.id)).toEqual([row.id]);
    expect(await p.unsentCount()).toBe(1);
    await p.sync()?.settled();
    expect(p.getSyncStatus().outbox).toBe(1);
  };
  await check(c, store);
  // The same after the app was closed.
  c.sync()?.stop();
  store().close();
  const again = phone(raw, items);
  await again.c.open();
  await check(again.c, again.store);
  again.c.sync()?.stop();
});
