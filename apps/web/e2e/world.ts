// The worlds the E2E specs run on, and the server each spec file talks to.
//
// Every spec file gets its own database, a copy of its project's world, and
// its own server on a free port (fixtures.ts asks for them), so files share
// nothing and run in parallel workers. The worlds are template databases:
//
//   empty   migrated, no rows: Premiers pas
//   seeded  the example world (`pnpm db:seed`), whose figures are for the
//           clock pinned to Thursday 10 December 2026
//   plan    what plan.spec.ts leaves: the example plan entered by hand
//
// scripts/e2e.ts makes `empty` and `seeded` once per run, before Playwright
// starts; plan.spec.ts saves `plan` when it ends (saveWorld), for the project
// that depends on it. Every database of a run is named pocket_e2e_<run>_…,
// and scripts/e2e.ts drops them all at the end.
import { type ChildProcess, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import path from "node:path";
import { schema, sql } from "@pocket/db";
import {
  base64urlToBytes,
  bytesToBase64url,
  deriveKeys,
  hexToBytes,
  type Id,
  keyVerifier,
  webCryptoProvider,
} from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import {
  type ExampleWorld,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { sealedWorld } from "../src/local/seed";
import { closeFileDb, fileDb, openDb } from "./db";

export type WorldName = "empty" | "seeded" | "plan";

// Playwright loads the specs as CommonJS: no import.meta.
export const appDir = path.join(__dirname, "..");

// Set by scripts/e2e.ts. (Playwright loads the specs as CommonJS, which
// @pocket/db/testing's import.meta rules out, so the run's own setup lives
// there.)
function fromRunner(name: "E2E_RUN_ID" | "E2E_ADMIN_URL"): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is unset: run the suite with pnpm e2e`);
  return value;
}

/** Every database of the run is named with this prefix. */
export const runPrefix = () => `pocket_e2e_${fromRunner("E2E_RUN_ID")}_`;

/** The test Postgres's admin database, for creating and dropping others. */
async function admin(statement: string): Promise<void> {
  const db = await openDb(fromRunner("E2E_ADMIN_URL"));
  try {
    await db.execute(sql.raw(statement));
  } finally {
    await db.$client.end();
  }
}

function urlOf(database: string): string {
  const url = new URL(fromRunner("E2E_ADMIN_URL"));
  url.pathname = `/${database}`;
  return url.toString();
}

/** A copy of `template`, which nobody may be connected to. */
async function copyDb(template: string, name: string): Promise<string> {
  await admin(`create database "${name}" template "${template}"`);
  return urlOf(name);
}

const dropDb = (name: string) =>
  admin(`drop database if exists "${name}" with (force)`);

export const templateOf = (world: WorldName) => `${runPrefix()}${world}`;

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

const nextBin = createRequire(path.join(appDir, "package.json")).resolve(
  "next/dist/bin/next",
);

// A worker that exits leaves no server behind.
const children = new Set<ChildProcess>();
process.on("exit", () => {
  for (const child of children) child.kill("SIGKILL");
});

function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null)
    return Promise.resolve();
  return new Promise((resolve) => {
    const force = setTimeout(() => child.kill("SIGKILL"), 5_000);
    child.once("exit", () => {
      clearTimeout(force);
      children.delete(child);
      resolve();
    });
    child.kill("SIGTERM");
  });
}

/**
 * The app on a free port and the given database: `next start` on the build
 * scripts/e2e.ts made, or `next dev` with E2E_DEV=1. POCKET_E2E=1 lets the
 * production build take POCKET_TODAY (src/server/today.ts).
 */
async function startServer(
  databaseUrl: string,
  today: string | undefined,
): Promise<{ url: string; stop(): Promise<void> }> {
  const port = await freePort();
  const dev = process.env.E2E_DEV === "1";
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    POCKET_E2E: "1",
    // /connexion draws Google's button only with a web client id; the suite
    // replaces Google's script (auth.spec.ts), so any id does.
    GOOGLE_CLIENT_ID:
      process.env.GOOGLE_CLIENT_ID || "e2e-web.apps.googleusercontent.com",
    // Every sign-in through a real route hashes the client's IP with it.
    IP_HASH_SALT: process.env.IP_HASH_SALT || "e2e-ip-hash-salt",
  };
  if (today) env.POCKET_TODAY = today;
  else delete env.POCKET_TODAY;
  // The dev sign-in (POST auth/dev) only where it can work, `next dev`: a
  // production server refuses to start with it set (assertSafeEnv).
  env.POCKET_DEV_SIGN_IN = dev ? "1" : "";
  const child = spawn(
    process.execPath,
    [
      nextBin,
      dev ? "dev" : "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    { cwd: appDir, env, stdio: ["ignore", "ignore", "pipe"] },
  );
  children.add(child);
  let stderr = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    // `next start` warns about `output: "standalone"` (the Docker image's)
    // on every start: not news here.
    const text = chunk
      .toString()
      .replace(
        /^.*"next start" does not work with "output: standalone".*\n?/m,
        "",
      );
    stderr += text;
    process.stderr.write(text);
  });
  const url = `http://localhost:${port}`;
  const deadline = Date.now() + (dev ? 120_000 : 30_000);
  for (;;) {
    if (child.exitCode !== null) {
      children.delete(child);
      throw new Error(`the app exited (${child.exitCode}):\n${stderr}`);
    }
    try {
      if ((await fetch(`${url}/api/health`)).ok) break;
    } catch {}
    if (Date.now() > deadline) {
      await stop(child);
      throw new Error(`the app never answered ${url}/api/health:\n${stderr}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return { url, stop: () => stop(child) };
}

export type FileServer = { url: string };

type Running = {
  file: string;
  url: string;
  database: string;
  stop(): Promise<void>;
  drop(): Promise<void>;
};

// The worker's current spec file: a worker runs one file at a time.
let running: Running | null = null;
let copies = 0;

/** Stops the current file's server and drops its database. */
export async function stopFileServer(): Promise<void> {
  const done = running;
  running = null;
  await closeFileDb();
  if (!done) return;
  await done.stop();
  await done.drop();
}

/**
 * The server of `file`, on its own fresh copy of `world`: started for the
 * file's first test or hook, after the worker's previous file's is gone.
 */
export async function fileServer(
  file: string,
  world: WorldName,
  today: string | undefined,
): Promise<FileServer> {
  if (running?.file === file) return running;
  await stopFileServer();
  const database = `${runPrefix()}${process.pid}_${copies++}`;
  const databaseUrl = await copyDb(templateOf(world), database);
  // Specs that read or write rows themselves (createDb) find them here.
  process.env.DATABASE_URL = databaseUrl;
  const server = await startServer(databaseUrl, today);
  running = {
    file,
    url: server.url,
    database,
    stop: server.stop,
    drop: () => dropDb(database),
  };
  return running;
}

/**
 * Saves the current file's database as the world `world`, for the project
 * that depends on this one. Stops the file's server first: a template takes
 * no connections.
 */
export async function saveWorld(world: WorldName): Promise<void> {
  if (!running) throw new Error("saveWorld: this file has no database");
  await closeFileDb();
  await running.stop();
  await copyDb(running.database, templateOf(world));
}

/** The fixed test data key (the crypto vectors'), as E2E seeds and unlocks with it. */
export const E2E_DATA_KEY = hexToBytes(CRYPTO_VECTORS.dataKey);
/** The same key as POCKET_DEV_KEY takes it (base64url), for the server's env. */
export const E2E_DEV_KEY = bytesToBase64url(E2E_DATA_KEY);

/** The Pocket's key on record, as its first device leaves it; a key already there stays. */
async function keyOnRecord(
  db: Pick<Awaited<ReturnType<typeof fileDb>>, "update">,
  pocketId: string,
  key: Uint8Array,
): Promise<void> {
  const { proof } = await deriveKeys(
    webCryptoProvider(globalThis.crypto),
    key,
    1,
  );
  await db
    .update(schema.pockets)
    .set({ keyVerifier: base64urlToBytes(keyVerifier(proof)) })
    .where(
      sql`${schema.pockets.id} = ${pocketId} and ${schema.pockets.keyVerifier} is null`,
    );
}

/**
 * The envelope a new Pocket's first run leaves before anything else: the
 * relay takes no row before it. Its bytes open nothing (these specs unlock
 * with the test key).
 */
export async function putFirstEnvelope(pocketId: string): Promise<void> {
  const db = await fileDb();
  await keyOnRecord(db, pocketId, E2E_DATA_KEY);
  await db
    .insert(schema.keyEnvelopes)
    .values({
      pocketId: pocketId as Id,
      kind: "recovery",
      epoch: 1,
      blob: new Uint8Array(72),
    })
    .onConflictDoNothing();
}

/**
 * The example world's records sealed with `key` (the fixed test key by
 * default) and put in the relay for `pocketId`, in the current file's
 * database, as a device's push would leave them (design §12): a browser
 * that signs in to that Pocket and unlocks with POCKET_DEV_KEY pulls them
 * into its store. The Pocket must exist (dev sign-in makes it); its epoch is
 * the key's. `world` (the example world by default) may be a variant of it.
 * Returns how many records went in.
 */
export async function seedEncrypted(
  pocket: string,
  key: Uint8Array = E2E_DATA_KEY,
  world: ExampleWorld = exampleWorld,
): Promise<number> {
  const pocketId = pocket as Id;
  const db = await fileDb();
  const [relay] = await db
    .select({
      epoch: schema.pockets.keyEpoch,
      lastSeq: schema.pockets.lastSeq,
    })
    .from(schema.pockets)
    .where(sql`${schema.pockets.id} = ${pocketId}`);
  if (!relay) throw new Error(`seedEncrypted: no Pocket ${pocketId}`);
  const provider = webCryptoProvider(globalThis.crypto);
  const keys = await deriveKeys(provider, key, relay.epoch);
  const rows = await sealedWorld(provider, keys, pocketId, world);
  await keyOnRecord(db, pocketId, key);
  await db.transaction(async (tx) => {
    let seq = relay.lastSeq;
    for (const row of rows) {
      await tx.insert(schema.syncRecords).values({
        pocketId,
        slot: row.slot,
        epoch: row.epoch,
        hlc: row.hlc,
        deviceId: null,
        seq: ++seq,
        blob: row.blob,
        size: row.blob.length,
      });
    }
    await tx
      .update(schema.pockets)
      .set({ lastSeq: seq })
      .where(sql`${schema.pockets.id} = ${pocketId}`);
  });
  return rows.length;
}
