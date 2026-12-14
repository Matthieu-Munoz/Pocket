// The local store's emulator bench (local-first Task MS2, Step 2), behind
// `pocket://dev/store-bench?mode=…`: a developer page (never in a published
// build, so its few words aren't in 09-content). Each mode logs `POCKET_*`
// lines for adb and shows them.
//
// - `seed&n=10000`: the cold-start store (`pocket-bench.db`, the vectors'
//   test key) with the example world and transactions up to n records.
// - `cold&snapshot=1|0`: opens it as at launch (`POCKET_COLD {ms}`), with
//   its snapshot, or after dropping it.
// - `relay-setup&email=…`: dev sign-in on the API, a device, a new key: the
//   relay store (`pocket-bench-relay.db`, its own SecureStore items).
// - `relay-write`: the example world imported, then one write of each kind,
//   offline or not; `relay-bulk&n=…` adds n expenses; `relay-sync` syncs
//   and reports the outbox and the cursor; each push logs `POCKET_PUSH`.
import {
  bytesToBase64url,
  CRYPTO_VECTORS,
  createApiClient,
  hexToBytes,
  type Id,
  newId,
} from "@pocket/shared";
import { space } from "@pocket/tokens";
import * as Network from "expo-network";
import { useLocalSearchParams } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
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

async function cold(snapshot: boolean, log: Log) {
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
  // Timed as the app's launch: the database's open, the key, the store.
  const opened = await launchBench(
    () =>
      openDatabaseAsync("pocket-bench.db").then((db) =>
        createSqliteAdapter(db),
      ),
    keys,
    cryptoProvider(),
    () => performance.now(),
  );
  log(`POCKET_COLD ${opened.ms}`);
  log(
    `POCKET_BENCH cold snapshot=${snapshot ? 1 : 0} records=${opened.records}`,
  );
  opened.store.close();
}

async function profile(log: Log) {
  const t0 = performance.now();
  const db = await openDatabaseAsync("pocket-bench.db");
  const t1 = performance.now();
  await db.getAllAsync("SELECT blob FROM snapshot WHERE id = 1");
  const t2 = performance.now();
  await db.getAllAsync(
    "SELECT journal_seq, cursor, meta FROM state WHERE id = 1",
  );
  const t3 = performance.now();
  await db.getAllAsync("SELECT blob FROM snapshot WHERE id = 1");
  const t4 = performance.now();
  log(
    `POCKET_BENCH sql openDb=${Math.round(t1 - t0)} blob=${Math.round(t2 - t1)} state=${Math.round(t3 - t2)} blobAgain=${Math.round(t4 - t3)} textDecoder=${textDecoder}`,
  );
  const out = await profileBench(
    createSqliteAdapter(db),
    cryptoProvider(),
    hexToBytes(CRYPTO_VECTORS.dataKey),
    () => performance.now(),
  );
  log(
    `POCKET_BENCH profile ${Object.entries(out)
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

async function relaySetup(email: string, log: Log) {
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
    dataKey: cryptoProvider().randomBytes(32),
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
      async push(rows) {
        const answer = await relay.push(rows);
        log(`POCKET_PUSH ${++pushes} rows=${rows.length} seq=${answer.seq}`);
        return answer;
      },
    },
    wallMs: () => Date.now(),
    today: () => deviceToday(),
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
}

export function StoreBench() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    mode?: string;
    n?: string;
    snapshot?: string;
    email?: string;
  }>();
  const [lines, setLines] = useState<string[]>([]);

  useEffect(() => {
    const log: Log = (line) => {
      console.log(line);
      setLines((all) => [...all, line]);
    };
    const n = Number(params.n ?? "10000");
    const run = async () => {
      switch (params.mode) {
        case "seed":
          return seed(n, log);
        case "profile":
          return profile(log);
        case "cold":
          return cold(params.snapshot !== "0", log);
        case "relay-setup":
          return relaySetup(params.email ?? "bench@example.fr", log);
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
  }, [params.mode, params.n, params.snapshot, params.email]);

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
