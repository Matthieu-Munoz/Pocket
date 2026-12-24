// Random sequences over the homes of a Pocket (design §8.4), from a fixed
// seed: a first phone with its budget, a second phone of the same person,
// and a device that holds another key. Whatever the order of calls, the
// phone that last kept the first budget gets it back, the other budget then
// can't return, and an epoch never names two keys.
//
// Left out, as the design documents them: removing that phone, and its
// taking part in the other budget. The operator helps with those.
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import type { Id } from "@pocket/shared";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { createTestAccount } from "@/server/auth/testing";
import { resetUserBuckets } from "@/server/rate/user-bucket";
import { resetRelayRate } from "@/server/relay/rate";
import {
  addDevice,
  b64,
  type CallResult,
  call,
  confirmKey,
  hlcAt,
  randomB64,
  type TestDevice,
  verifier,
} from "@/server/relay/testing";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({ getDb: () => state.db }));

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterAll(async () => {
  await t?.drop();
});

const SEED = 20261224;
const SEQUENCES = 10;
const STEPS = 16;

/** mulberry32: small, and the same everywhere. */
function randomFrom(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

type Start = "home" | "synced" | "older home";
const STARTS: Start[] = ["home", "synced", "older home"];

async function sequence(random: () => number, start: Start) {
  const pick = <T>(list: readonly T[]): T =>
    list[Math.floor(random() * list.length)] as T;
  const owner = await createTestAccount(t.db, {
    client: "mobile",
    device: { platform: "android", label: "Pixel 8" },
  });
  const pocketId = owner.pocketId;
  const first: TestDevice = {
    deviceId: owner.deviceId as Id,
    sessionId: owner.sessionId as Id,
    token: owner.token,
    bearer: owner.bearer,
    cookie: owner.cookie,
  };
  const second = await addDevice(t.db, owner, "android", "Pixel 6");
  const third = await addDevice(t.db, owner, "android", "Pixel 4");

  /** The first budget's key now, and the phone that last kept it alone. */
  let key = randomB64(32);
  let keeper = first;
  let other = randomB64(32);
  const log: string[] = [start];
  const names = new Map([
    [first, "first"],
    [second, "second"],
    [third, "third"],
  ]);

  const post = async (
    route: Parameters<typeof call>[0],
    by: TestDevice,
    body: object,
  ): Promise<CallResult> => {
    resetRelayRate();
    resetUserBuckets();
    const res = await call(route, { headers: by.bearer, body });
    log.push(
      `${names.get(by)} ${route} ${"mode" in body ? body.mode : ""} ${res.status}`,
    );
    // Refused or not, never a failure of the server's own.
    expect(res.status, log.join("\n")).toBeLessThan(429);
    return res;
  };
  const pocket = async () => {
    const [row] = await t.db
      .select()
      .from(schema.pockets)
      .where(sql`${schema.pockets.id} = ${pocketId}`);
    if (!row) throw new Error("no pocket");
    return row;
  };
  const isKey = (row: { keyVerifier: Uint8Array | null }, proof: string) =>
    row.keyVerifier !== null && b64(row.keyVerifier) === verifier(proof);
  const push = async (by: TestDevice, proof: string) => {
    const { keyEpoch } = await pocket();
    return post("syncPush", by, {
      records: [
        {
          slot: randomB64(16),
          epoch: keyEpoch,
          hlc: hlcAt(Date.now() - 1_000, by.deviceId),
          blob: randomB64(32),
        },
      ],
      proof,
    });
  };
  /** Restarted if stopped, then up to date. */
  const catchUp = async (by: TestDevice, proof: string) => {
    const { keyEpoch, lastSeq } = await pocket();
    await post("devicesKey", by, { epoch: keyEpoch, proof, restart: true });
    resetRelayRate();
    await call("syncPull", {
      headers: by.bearer,
      query: { after: String(lastSeq) },
    });
  };
  const off = (by: TestDevice, home: TestDevice, proof: string) =>
    post("pocketSyncMode", by, {
      mode: "local",
      homeDeviceId: home.deviceId,
      proof,
    });
  const on = (by: TestDevice, proof: string) =>
    post("pocketSyncMode", by, { mode: "cloud", proof });
  const rotate = async (by: TestDevice, proof: string) => {
    const epoch = (await pocket()).keyEpoch + 1;
    const next = randomB64(32);
    await post("keysRotate", by, {
      phase: "begin",
      epoch,
      proof,
      next: verifier(next),
    });
    await post("keysEnvelopePut", by, {
      kind: "recovery",
      epoch,
      blob: randomB64(72),
      proof: next,
    });
    const done = await post("keysRotate", by, {
      phase: "commit",
      epoch,
      proof: next,
    });
    return done.status === 200 ? next : proof;
  };

  /** What a phone of the first budget does, only while that budget is the Pocket's. */
  const own = async () => {
    const row = await pocket();
    if (!isKey(row, key)) return;
    const phone = pick([first, second]);
    if (row.syncMode === "local") {
      const home = row.homeDeviceId === second.deviceId ? second : first;
      if (row.homeDeviceId === home.deviceId) await on(home, key);
      return;
    }
    await catchUp(phone, key);
    const action = random();
    if (action < 0.4) await push(phone, key);
    else if (action < 0.55) key = await rotate(phone, key);
    else {
      // The two phones pair: the one named has the key and is up to date.
      const home = pick([first, second]);
      await catchUp(home, key);
      if ((await off(phone, home, key)).status === 200) keeper = home;
    }
  };
  /** What the third device may try at any time, with its own keys. */
  const others = async () => {
    const action = random();
    if (action < 0.3) {
      if (random() < 0.5) other = randomB64(32);
      await post("pocketHome", third, { proof: other });
    } else if (action < 0.5) await on(third, other);
    else if (action < 0.6) await off(third, third, other);
    else if (action < 0.65) await off(third, pick([first, second]), other);
    else if (action < 0.75) await push(third, other);
    else if (action < 0.85) await catchUp(third, other);
    else if (action < 0.95) {
      const { keyEpoch } = await pocket();
      await post("devicesKey", third, {
        epoch: pick([1, keyEpoch]),
        proof: other,
      });
    } else other = await rotate(third, other);
  };
  const back = async () => {
    const row = await pocket();
    if (isKey(row, key)) return;
    // « Garder les données de cet appareil », by the call the mode asks for.
    const res =
      row.syncMode === "local"
        ? await post("pocketHome", keeper, { proof: key })
        : await off(keeper, keeper, key);
    const now = await pocket();
    expect(res.status, log.join("\n")).toBe(200);
    expect(isKey(now, key), log.join("\n")).toBe(true);
    // An older Pocket whose home never changed keeps its number.
    if (row.keyVerifier) expect(now.keyEpoch).toBeGreaterThan(row.keyEpoch);
    expect((await on(keeper, key)).status, log.join("\n")).toBe(200);
    expect((await push(keeper, key)).status, log.join("\n")).toBe(200);
    expect((await off(third, third, other)).status, log.join("\n")).toBe(403);
  };

  if (start === "older home") {
    // Sync off since before proofs: no key on record, none shown.
    await t.db
      .update(schema.pockets)
      .set({ syncMode: "local", homeDeviceId: first.deviceId, lastSeq: 1 })
      .where(sql`${schema.pockets.id} = ${pocketId}`);
  } else {
    await confirmKey(t.db, pocketId, key);
    await off(first, first, key);
    if (start === "synced") await on(first, key);
  }

  const keyOf = new Map<number, string>();
  let returns = 0;
  for (let step = 0; step < STEPS; step++) {
    const turn = random();
    if (turn < 0.55) await others();
    else if (turn < 0.9) await own();
    else {
      returns += isKey(await pocket(), key) ? 0 : 1;
      await back();
    }
    const row = await pocket();
    if (row.keyVerifier) {
      const now = b64(row.keyVerifier);
      expect(keyOf.get(row.keyEpoch) ?? now, log.join("\n")).toBe(now);
      keyOf.set(row.keyEpoch, now);
    }
  }
  returns += isKey(await pocket(), key) ? 0 : 1;
  await back();
  return returns;
}

it(`the first budget always comes back (${SEQUENCES} sequences, seed ${SEED})`, async () => {
  const random = randomFrom(SEED);
  let returns = 0;
  for (let i = 0; i < SEQUENCES; i++) {
    returns += await sequence(random, STARTS[i % STARTS.length] as Start);
  }
  // The sequences did put the other budget in place, many times.
  expect(returns).toBeGreaterThan(SEQUENCES / 2);
}, 300_000); // About 4 s; the limit is for a machine busy with other suites.
