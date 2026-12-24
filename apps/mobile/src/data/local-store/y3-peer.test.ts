// The slow-network run's other device (Phase 7, Task Y3; the gate runs it
// again): the shared store and the phone's sync runner in Node, against a
// dev server, writing to the Pocket the emulator's bench writes to
// (`pocket://dev/store-bench?mode=relay-setup&key=vectors&email=…`, the
// vectors' key). Skipped unless `POCKET_Y3_PEER` names the server:
//
//   POCKET_Y3_PEER=http://localhost:3042 POCKET_Y3_EMAIL=… \
//     pnpm --filter @pocket/mobile exec vitest run src/data/local-store/y3-peer.test.ts
//
// `POCKET_Y3_N` writes (default 40), one every `POCKET_Y3_EVERY` ms
// (default 1500), each synced at once; then it syncs until the relay has
// nothing new for `POCKET_Y3_QUIET` ms (default 20 000) and logs the
// figures (`POCKET_Y3 figures`, the bench's `y3Figures`), also appended to
// the file `POCKET_Y3_LOG` names.
import { appendFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  bytesToBase64url,
  createApiClient,
  type Id,
  type IsoDate,
  type LocalState,
  LocalStore,
  leftToSpend,
  type MonthKey,
  monthInputFor,
  newId,
  sealRecord,
  slotOf,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { recordsFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { syntheticYear } from "@pocket/shared/fixtures/synthetic-year";
import { describe, expect, it } from "vitest";
import { relayApiOf } from "./relay";
import { createSqliteAdapter } from "./sqlite-adapter";
import { createSyncRunner } from "./sync-runner";
import { provider, testDb, testKeys } from "./test-support";

const SERVER = process.env.POCKET_Y3_PEER ?? "";
const EMAIL = process.env.POCKET_Y3_EMAIL ?? "bench@example.fr";
const N = Number(process.env.POCKET_Y3_N ?? "40");
const EVERY = Number(process.env.POCKET_Y3_EVERY ?? "1500");
const QUIET = Number(process.env.POCKET_Y3_QUIET ?? "20000");
/** `POCKET_Y3_YEAR=1`: the synthetic year onto the relay first (a new device's first sync). */
const YEAR = process.env.POCKET_Y3_YEAR === "1";

/** As the bench's `y3Figures` (StoreBench.tsx). */
function figures(state: LocalState): string {
  const live = state.all("transaction");
  const sum = live.reduce((total, t) => total + t.amount, 0);
  const left = leftToSpend(
    monthInputFor(state, "2026-12" as MonthKey),
    "2026-12-15" as IsoDate,
  ).leftToSpend;
  return `transactions=${live.length} sum=${sum} left=${left}`;
}

const LOG = process.env.POCKET_Y3_LOG ?? "";
const log = (line: string) => {
  const text = `${new Date().toISOString()} POCKET_Y3 peer ${line}`;
  console.log(text);
  if (LOG) appendFileSync(LOG, `${text}\n`);
};

describe.skipIf(!SERVER)("Y3: the other device", () => {
  it(
    "writes while the phone writes, then converges",
    async () => {
      let token = "";
      const api = createApiClient({
        baseUrl: SERVER,
        getToken: async () => token,
      });
      const signedIn = await api.authDev({
        body: { email: EMAIL, client: "mobile" },
      });
      token = signedIn.token ?? "";
      const pair = await provider.x25519.generate();
      const device = await api.devicesRegister({
        body: {
          platform: "android",
          label: "Y3 peer",
          publicKey: bytesToBase64url(pair.publicKey),
        },
      });
      const me = await api.me();
      const adapter = createSqliteAdapter(testDb(new DatabaseSync(":memory:")));
      const store = await LocalStore.open(
        adapter,
        provider,
        await testKeys(me.pocket.keyEpoch),
        {
          pocketId: me.pocket.id as Id,
          deviceId: device.id as Id,
          wallMs: () => Date.now(),
          today: () => "2026-12-15" as IsoDate,
          newId: () => newId() as Id,
        },
      );
      let pulledRows = 0;
      const relay = relayApiOf(api);
      const runner = createSyncRunner({
        store,
        relay: {
          push: relay.push,
          async pull(after, receipt) {
            const page = await relay.pull(after, receipt);
            pulledRows += page.records.length;
            return page;
          },
        },
        outboxCount: () => adapter.outboxCount(),
        syncMode: () => "cloud",
        now: () => Date.now(),
      });
      await runner.syncNow();
      if (YEAR) {
        // The synthetic year sealed under the Pocket's key, straight to the
        // relay: what a new device's first sync then pulls.
        const keys = await testKeys(me.pocket.keyEpoch);
        const rows = await Promise.all(
          recordsFromWorld(syntheticYear(1)).map(async (r) => {
            const slot = await slotOf(provider, keys, r.kind, r.id);
            const hlc = r.hlc;
            return {
              slot,
              epoch: keys.epoch,
              hlc,
              blob: await sealRecord(
                provider,
                keys,
                { pocketId: me.pocket.id as Id, slot, hlc },
                r,
              ),
            };
          }),
        );
        for (let i = 0; i < rows.length; i += 100) {
          await relay.push(rows.slice(i, i + 100), keys.proof);
        }
        log(`year ${rows.length} records on the relay`);
        // A fresh device has no month rule until the fixture has landed.
        await runner.syncNow();
      }
      log(`start ${figures(store.state)}`);

      const kept: Id[] = [];
      const body = (amount: number, i: number) => ({
        type: "expense" as const,
        amount,
        date: "2026-12-14" as IsoDate,
        accountId: X.accounts.compteCourant,
        lineId: X.lines.sorties,
        description: `Peer ${i}`,
        tags: [],
      });
      for (let i = 0; i < N; i++) {
        const at = Date.now();
        let outcome: unknown;
        if (i % 3 === 0 || kept.length === 0) {
          const id = newId() as Id;
          kept.push(id);
          outcome = await store.run({
            type: "transaction.upsert",
            id,
            body: body(500 + i, i),
          });
        } else if (i % 3 === 1) {
          outcome = await store.run({
            type: "transaction.upsert",
            id: kept.at(-1) as Id,
            body: body(700 + i, i),
          });
        } else {
          outcome = await store.run({
            type: "lineOverride.put",
            lineId: X.lines.courses,
            month: "2027-01" as MonthKey,
            body: { amount: 50_000 + i * 100 },
          });
        }
        await runner.syncNow();
        log(
          `write ${i} ${"error" in (outcome as object) ? "refused" : "ok"} synced=${Date.now() - at}ms`,
        );
        const wait = EVERY - (Date.now() - at);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      }
      const lastWrite = Date.now();
      // Until the relay has nothing new for QUIET ms: the phone is done.
      let quietSince = Date.now();
      let seen = pulledRows;
      while (Date.now() - quietSince < QUIET) {
        await new Promise((r) => setTimeout(r, 1000));
        await runner.syncNow();
        if (pulledRows !== seen) {
          seen = pulledRows;
          quietSince = Date.now();
          log(`pulled ${pulledRows} rows at +${Date.now() - lastWrite}ms`);
        }
      }
      runner.stop();
      const status = runner.getStatus();
      log(`done outbox=${status.outbox} quarantine=${status.quarantine}`);
      log(`figures ${figures(store.state)}`);
      console.log(`POCKET_Y3 figures ${figures(store.state)}`);
      expect(status.outbox).toBe(0);
      expect(status.quarantine).toBe(0);
      store.close();
    },
    30 * 60_000,
  );
});
