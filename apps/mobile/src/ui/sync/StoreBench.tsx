// The local store's emulator bench (local-first Task MS2, Step 2), behind
// `pocket://dev/store-bench?mode=…`: a developer page (never in a published
// build, so its few words aren't in 09-content). Each mode logs `POCKET_*`
// lines for adb and shows them.
//
// - `seed&n=10000`: the cold-start store (`pocket-bench.db`, the vectors'
//   test key) with the example world and transactions up to n records.
// - `cold&snapshot=1|0`: opens it as at launch (`POCKET_COLD {ms}`), with
//   its snapshot, or after dropping it; `open=sync|async` and
//   `reads=sync|async` (default sync, as the app) compare how the database
//   opens and how the launch reads it; `delay=ms` starts it once the app's
//   own launch work (the splash) has settled.
// - `profile`: where a cold start's time goes, step by step.
// - `relay-setup&email=…`: dev sign-in on the API, a device, a new key: the
//   relay store (`pocket-bench-relay.db`, its own SecureStore items).
// - `relay-write`: the example world imported, then one write of each kind,
//   offline or not; `relay-bulk&n=…` adds n expenses; `relay-sync` syncs
//   and reports the outbox and the cursor; each push logs `POCKET_PUSH`.
// - `relay-setup&key=vectors`: the vectors' test key instead of a new one,
//   so another device (`y3-peer.test.ts`) writes to the same Pocket.
// - `relay-loop&n=…&every=ms` (Phase 7, Y3): n writes, one every `every`
//   ms (an expense, its edit, a delete, a month override in turn), each
//   synced at once; `POCKET_Y3 write` logs how long each took to reach the
//   relay, `POCKET_Y3 figures` what both devices must agree on.
import {
  bytesToBase64url,
  createApiClient,
  hexToBytes,
  type Id,
  type IsoDate,
  type LocalState,
  leftToSpend,
  type MonthKey,
  monthInputFor,
  newId,
} from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import { space } from "@pocket/tokens";
import * as Network from "expo-network";
import { useLocalSearchParams } from "expo-router";
import * as SecureStore from "expo-secure-store";
import {
  openDatabaseAsync,
  openDatabaseSync,
  type SQLiteDatabase,
} from "expo-sqlite";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { cryptoProvider, textDecoder } from "@/crypto/provider";
import { API_URL } from "@/data/api";
import {
  BENCH_DEVICE_ID,
  BENCH_POCKET_ID,
  benchWrites,
  launchBench,
  profileBench,
  seedBench,
  worldImport,
} from "@/data/local-store/bench";
import { createLocalController } from "@/data/local-store/controller";
import { createKeyStore } from "@/data/local-store/key-store";
import { relayApiOf } from "@/data/local-store/relay";
import { createSqliteAdapter } from "@/data/local-store/sqlite-adapter";
import { isOnline } from "@/data/network";
import { deviceToday } from "@/data/today";
import { textStyle } from "../fonts";
import { Screen } from "../system/Screen";
import { useTheme } from "../theme";

const KEY_ITEM = "pocket.benchKey.v1";
const TOKEN_ITEM = "pocket.benchToken.v1";
/** The cold-start store's key (the vectors' test key), apart from the app's. */
const COLD_KEY_ITEM = "pocket.benchColdKey.v1";
const OPTIONS = { requireAuthentication: false };

type Log = (line: string) => void;

/** How the bench opens its database and reads it at launch (A/B: `open=`, `reads=`). */
type DbHow = { open: "sync" | "async"; reads: "sync" | "async" };

async function benchDb(name: string, how: DbHow): Promise<SQLiteDatabase> {
  const db =
    how.open === "sync"
      ? openDatabaseSync(name)
      : await openDatabaseAsync(name);
  if (how.reads === "sync") return db;
  // Without its synchronous read, the adapter reads as before (async).
  const asyncOnly = Object.create(db) as SQLiteDatabase;
  Object.defineProperty(asyncOnly, "getAllSync", { value: undefined });
  return asyncOnly;
}

async function cold(snapshot: boolean, how: DbHow, delayMs: number, log: Log) {
  const keys = createKeyStore(SecureStore, COLD_KEY_ITEM);
  if ((await keys.read()) === null) {
    await keys.save({
      pocketId: BENCH_POCKET_ID,
      deviceId: BENCH_DEVICE_ID,
      epoch: 1,
      dataKey: hexToBytes(CRYPTO_VECTORS.dataKey),
    });
  }
  if (!snapshot) {
    const db = await openDatabaseAsync("pocket-bench.db");
    await db.runAsync("DELETE FROM snapshot");
    await db.closeAsync();
  }
  // `delay=ms`: after the app's own launch work (its splash) has settled.
  if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
  // Timed as the app's launch: the database's open, the key, the store.
  const opened = await launchBench(
    () => benchDb("pocket-bench.db", how).then((db) => createSqliteAdapter(db)),
    keys,
    cryptoProvider(),
    () => performance.now(),
  );
  log(`POCKET_COLD ${opened.ms}`);
  log(
    `POCKET_BENCH cold snapshot=${snapshot ? 1 : 0} open=${how.open} reads=${how.reads} delay=${delayMs} records=${opened.records}`,
  );
  // As the app going to the background: a rebuilt snapshot is written now
  // (the next `snapshot=1` run opens it), not at the idle.
  await opened.store.background();
  opened.store.close();
}

async function profile(how: DbHow, log: Log) {
  const keys = createKeyStore(SecureStore, COLD_KEY_ITEM);
  const t0 = performance.now();
  const db = await benchDb("pocket-bench.db", how);
  const t1 = performance.now();
  const out = await profileBench(
    createSqliteAdapter(db),
    keys,
    cryptoProvider(),
    () => performance.now(),
  );
  log(
    `POCKET_BENCH profile open=${how.open} reads=${how.reads} textDecoder=${textDecoder} openDb=${Math.round(t1 - t0)} ${Object.entries(
      out,
    )
      .map(([k, v]) => `${k}=${v}`)
      .join(" ")}`,
  );
}

async function seed(n: number, log: Log) {
  const db = await openDatabaseAsync("pocket-bench.db");
  const adapter = createSqliteAdapter(db);
  await adapter.wipe();
  const started = performance.now();
  const written = await seedBench(
    adapter,
    cryptoProvider(),
    hexToBytes(CRYPTO_VECTORS.dataKey),
    n,
  );
  log(
    `POCKET_BENCH seeded ${written} in ${Math.round(performance.now() - started)}ms`,
  );
}

function benchApi() {
  return createApiClient({
    baseUrl: API_URL,
    getToken: () => SecureStore.getItemAsync(TOKEN_ITEM, OPTIONS),
  });
}

async function relaySetup(email: string, fixedKey: boolean, log: Log) {
  const api = benchApi();
  const signedIn = await api.authDev({ body: { email, client: "mobile" } });
  if (!signedIn.token) throw new Error("no token");
  await SecureStore.setItemAsync(TOKEN_ITEM, signedIn.token, OPTIONS);
  const pair = await cryptoProvider().x25519.generate();
  const device = await api.devicesRegister({
    body: {
      platform: "android",
      label: "Bench",
      publicKey: bytesToBase64url(pair.publicKey),
    },
  });
  const me = await api.me();
  await createKeyStore(SecureStore, KEY_ITEM).save({
    pocketId: me.pocket.id,
    deviceId: device.id,
    epoch: me.pocket.keyEpoch,
    dataKey: fixedKey
      ? hexToBytes(CRYPTO_VECTORS.dataKey)
      : cryptoProvider().randomBytes(32),
  });
  const db = await openDatabaseAsync("pocket-bench-relay.db");
  await createSqliteAdapter(db).wipe();
  log(`POCKET_BENCH relay-setup pocket=${me.pocket.id} device=${device.id}`);
}

async function relayController(log: Log) {
  let db: SQLiteDatabase | null = null;
  const relay = relayApiOf(benchApi());
  let pushes = 0;
  const c = createLocalController({
    adapter: async () => {
      db = await openDatabaseAsync("pocket-bench-relay.db");
      return createSqliteAdapter(db);
    },
    keys: createKeyStore(SecureStore, KEY_ITEM),
    provider: cryptoProvider(),
    relay: {
      pull: relay.pull,
      async push(rows, proof) {
        const answer = await relay.push(rows, proof);
        log(`POCKET_PUSH ${++pushes} rows=${rows.length} seq=${answer.seq}`);
        return answer;
      },
    },
    wallMs: () => Date.now(),
    today: (ms) => deviceToday(new Date(ms)),
    newId,
    perfNow: () => performance.now(),
    log,
  });
  const state = await Network.getNetworkStateAsync().catch(() => null);
  if (state) c.setOnline(isOnline(state));
  const phase = await c.open();
  if (phase.phase !== "ready") throw new Error(`phase ${phase.phase}`);
  await c.sync()?.settled();
  return { c, store: phase.store };
}

const statusLine = (
  c: Awaited<ReturnType<typeof relayController>>["c"],
  cursor: number,
) => {
  const s = c.getSyncStatus();
  return `POCKET_SYNC state=${s.state} outbox=${s.outbox} quarantine=${s.quarantine} cursor=${cursor}`;
};

async function relayWrite(log: Log) {
  const { c, store } = await relayController(log);
  if (store.state.all("account").length === 0) {
    const imported = await store.run(worldImport() as never);
    log(
      `POCKET_BENCH legacy.import ${"error" in imported ? imported.error : "ok"}`,
    );
  }
  for (const command of benchWrites(() => newId() as Id)) {
    const outcome = await store.run(command as never);
    log(
      `POCKET_BENCH ${command.type} ${"error" in outcome ? outcome.error : "ok"}`,
    );
  }
  await c.sync()?.settled();
  log(statusLine(c, store.cursor));
}

async function relayBulk(n: number, log: Log) {
  const { c, store } = await relayController(log);
  c.setOnline(false);
  for (const command of benchWrites(() => newId() as Id).slice(0, 1)) {
    for (let i = 0; i < n; i++) {
      await store.run({ ...command, id: newId() } as never);
    }
  }
  // The status counts after each save's listener has run.
  await c.sync()?.settled();
  log(`POCKET_BENCH bulk ${n}`);
  log(statusLine(c, store.cursor));
}

async function relaySync(log: Log) {
  const { c, store } = await relayController(log);
  log(`POCKET_BENCH before ${statusLine(c, store.cursor)}`);
  await c.sync()?.syncNow();
  await c.sync()?.settled();
  log(statusLine(c, store.cursor));
  log(
    `POCKET_BENCH accounts=${store.state.all("account").length} transactions=${store.state.all("transaction").length}`,
  );
  log(`POCKET_Y3 figures ${y3Figures(store.state)}`);
}

/** What two devices of one Pocket must agree on (y3-peer.test.ts logs the same). */
export function y3Figures(state: LocalState): string {
  const live = state.all("transaction");
  const sum = live.reduce((total, t) => total + t.amount, 0);
  const left = leftToSpend(
    monthInputFor(state, "2026-12" as MonthKey),
    "2026-12-15" as IsoDate,
  ).leftToSpend;
  return `transactions=${live.length} sum=${sum} left=${left}`;
}

async function relayLoop(n: number, every: number, log: Log) {
  const { c, store } = await relayController(log);
  if (store.state.all("account").length === 0) {
    await store.run(worldImport() as never);
    await c.sync()?.settled();
  }
  const writes = benchWrites(() => newId() as Id);
  const expense = writes[0] as unknown as { body: object };
  const override = writes[8] as unknown as { lineId: Id; month: string };
  const kept: Id[] = [];
  const started = performance.now();
  for (let i = 0; i < n; i++) {
    const at = performance.now();
    let command: unknown;
    if (i % 4 === 0 || kept.length === 0) {
      const id = newId() as Id;
      kept.push(id);
      command = {
        type: "transaction.upsert",
        id,
        body: { ...expense.body, amount: 1_000 + i, description: `Y3 ${i}` },
      };
    } else if (i % 4 === 1) {
      command = {
        type: "transaction.upsert",
        id: kept.at(-1),
        body: { ...expense.body, amount: 2_000 + i, description: `Y3 ${i}` },
      };
    } else if (i % 4 === 2) {
      command = { type: "transaction.delete", id: kept.shift() };
    } else {
      command = {
        type: "lineOverride.put",
        lineId: override.lineId,
        month: override.month,
        body: { amount: 40_000 + i * 100 },
      };
    }
    const outcome = await store.run(command as never);
    const savedMs = Math.round(performance.now() - at);
    await c.sync()?.syncNow();
    const s = c.getSyncStatus();
    log(
      `POCKET_Y3 write ${i} ${"error" in outcome ? outcome.error : "ok"} saved=${savedMs}ms synced=${Math.round(performance.now() - at)}ms state=${s.state} outbox=${s.outbox}`,
    );
    const wait = every - (performance.now() - at);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }
  await c.sync()?.syncNow();
  await c.sync()?.settled();
  log(
    `POCKET_Y3 loop ${n} in ${Math.round(performance.now() - started)}ms ${statusLine(c, store.cursor)}`,
  );
  log(`POCKET_Y3 figures ${y3Figures(store.state)}`);
}

export function StoreBench() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    mode?: string;
    n?: string;
    snapshot?: string;
    email?: string;
    open?: string;
    reads?: string;
    delay?: string;
    key?: string;
    every?: string;
  }>();
  const [lines, setLines] = useState<string[]>([]);

  useEffect(() => {
    const log: Log = (line) => {
      console.log(line);
      setLines((all) => [...all, line]);
    };
    const n = Number(params.n ?? "10000");
    const how: DbHow = {
      open: params.open === "async" ? "async" : "sync",
      reads: params.reads === "async" ? "async" : "sync",
    };
    const run = async () => {
      switch (params.mode) {
        case "seed":
          return seed(n, log);
        case "profile":
          return profile(how, log);
        case "cold":
          return cold(
            params.snapshot !== "0",
            how,
            Number(params.delay ?? "0"),
            log,
          );
        case "relay-setup":
          return relaySetup(
            params.email ?? "bench@example.fr",
            params.key === "vectors",
            log,
          );
        case "relay-loop":
          return relayLoop(n, Number(params.every ?? "2000"), log);
        case "relay-write":
          return relayWrite(log);
        case "relay-bulk":
          return relayBulk(n, log);
        case "relay-sync":
          return relaySync(log);
        default:
          log(`POCKET_BENCH unknown mode ${params.mode ?? ""}`);
      }
    };
    run().then(
      () => log("POCKET_BENCH done"),
      (error: unknown) =>
        log(
          `POCKET_BENCH error ${error instanceof Error ? error.message : String(error)}`,
        ),
    );
  }, [
    params.mode,
    params.n,
    params.snapshot,
    params.email,
    params.open,
    params.reads,
    params.delay,
    params.key,
    params.every,
  ]);

  return (
    <Screen title="Store bench">
      <ScrollView contentContainerStyle={styles.page}>
        {lines.map((line, i) => (
          <Text
            // biome-ignore lint/suspicious/noArrayIndexKey: an append-only log
            key={i}
            style={[textStyle("bodyMedium"), { color: colors.onSurface }]}
          >
            {line}
          </Text>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { padding: space[4], gap: space[2] },
});
