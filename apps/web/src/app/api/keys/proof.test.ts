// Key proofs (security round, SD1-SD5): what a device can do with the
// Pocket's key, without it, and in a Pocket whose key isn't confirmed yet;
// whose key it is through rotations and changes of data home.
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { envelopeTag, type Id, PART_BYTES } from "@pocket/shared";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createTestAccount } from "@/server/auth/testing";
import { resetRelayRate } from "@/server/relay/rate";
import {
  addDevice,
  call,
  confirmKey,
  failure,
  hlcAt,
  ok,
  PROOF,
  randomB64,
  type TestDevice,
  verifier,
} from "@/server/relay/testing";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterAll(async () => {
  await t?.drop();
});
afterEach(() => resetRelayRate());

const OTHER = randomB64(32);
const NEXT = randomB64(32);

/** Two phones and a browser. `confirmed: false`: no key on record yet. */
async function world({ confirmed = true } = {}) {
  const owner = await createTestAccount(t.db, {
    client: "mobile",
    device: { platform: "android", label: "Pixel 8" },
  });
  const phone: TestDevice = {
    deviceId: owner.deviceId as Id,
    sessionId: owner.sessionId as Id,
    token: owner.token,
    bearer: owner.bearer,
    cookie: owner.cookie,
  };
  const phone2 = await addDevice(t.db, owner, "android", "Pixel 6");
  const browser = await addDevice(t.db, owner, "web", "Firefox");
  if (confirmed) await confirmKey(t.db, owner.pocketId);
  return { owner, pocketId: owner.pocketId, phone, phone2, browser };
}

const post =
  (key: "keysRotate" | "pocketSyncMode" | "pocketHome" | "devicesKey") =>
  (device: TestDevice, body: object) =>
    call(key, { headers: device.bearer, body });
const rotate = post("keysRotate");
const syncMode = post("pocketSyncMode");
const makeHome = post("pocketHome");
const showKey = post("devicesKey");
const begin = (device: TestDevice, proof: string, next = NEXT, epoch = 2) =>
  rotate(device, { phase: "begin", epoch, proof, next: verifier(next) });
const commit = (device: TestDevice, proof: string, epoch = 2) =>
  rotate(device, { phase: "commit", epoch, proof });
const turnOff = (by: TestDevice, home: TestDevice, proof?: string) =>
  syncMode(by, { mode: "local", homeDeviceId: home.deviceId, proof });
const turnOn = (by: TestDevice, proof?: string) =>
  syncMode(by, { mode: "cloud", proof });
const push = (device: TestDevice, proof?: string, epoch = 1) =>
  call("syncPush", {
    headers: device.bearer,
    body: {
      records: [
        {
          slot: randomB64(16),
          epoch,
          hlc: hlcAt(Date.now() - 1_000, device.deviceId),
          blob: randomB64(96),
        },
      ],
      proof,
    },
  });
const pull = (device: TestDevice, after: number) =>
  call("syncPull", { headers: device.bearer, query: { after: String(after) } });
const putEnvelope = (
  device: TestDevice,
  proof?: string,
  {
    epoch = 1,
    blob = randomB64(72),
    replaces = undefined as string | undefined,
  } = {},
) =>
  call("keysEnvelopePut", {
    headers: device.bearer,
    body: { kind: "recovery", epoch, blob, proof, replaces },
  });

const pocketRow = async (id: Id) => {
  const [row] = await t.db
    .select()
    .from(schema.pockets)
    .where(sql`${schema.pockets.id} = ${id}`);
  if (!row) throw new Error("no pocket");
  return row;
};
const keyOnRecord = async (id: Id) => {
  const { keyVerifier } = await pocketRow(id);
  return keyVerifier && Buffer.from(keyVerifier).toString("base64url");
};
const deviceRow = async (device: TestDevice) => {
  const [row] = await t.db
    .select()
    .from(schema.devices)
    .where(sql`${schema.devices.id} = ${device.deviceId}`);
  if (!row) throw new Error("no device");
  return row;
};
async function held(id: Id) {
  const [row] = await t.db.execute<{ held: string }>(
    sql`select concat_ws(' ',
      (select count(*) from sync_records where pocket_id = ${id}),
      (select count(*) from key_envelopes where pocket_id = ${id}),
      (select count(*) from sync_parts where pocket_id = ${id})) as held`,
  );
  return row?.held;
}

describe("the Pocket's key", () => {
  it("is set by a new Pocket's first envelope, and every later write shows it", async () => {
    const w = await world({ confirmed: false });
    const blob = randomB64(72);
    ok("keysEnvelopePut", await putEnvelope(w.phone, PROOF, { blob }));
    expect(await keyOnRecord(w.pocketId)).toBe(verifier(PROOF));
    ok("syncPush", await push(w.phone, PROOF));
    ok("syncPush", await push(w.browser, PROOF));

    for (const proof of [OTHER, undefined]) {
      for (const res of [
        await push(w.browser, proof),
        await putEnvelope(w.browser, proof, { replaces: envelopeTag(blob) }),
        await rotate(w.browser, {
          phase: "begin",
          epoch: 2,
          proof,
          next: verifier(OTHER),
        }),
        await turnOff(w.phone2, w.phone2, proof),
        await turnOff(w.browser, w.phone, proof),
      ]) {
        expect(failure(res)).toBe("403 key_refused");
      }
    }
    expect(failure(await showKey(w.browser, { epoch: 1, proof: OTHER }))).toBe(
      "403 key_refused",
    );
    expect(await held(w.pocketId)).toBe("2 1 0");
    expect(await pocketRow(w.pocketId)).toMatchObject({
      syncMode: "cloud",
      keyEpoch: 1,
      pendingKeyEpoch: null,
    });
    expect((await deviceRow(w.phone)).stoppedAt).toBeNull();
  });

  it("isn't set by a first envelope without a proof", async () => {
    const w = await world({ confirmed: false });
    ok("keysEnvelopePut", await putEnvelope(w.phone));
    expect(await keyOnRecord(w.pocketId)).toBeNull();
  });

  it("a new Pocket takes its envelope before its first row", async () => {
    const w = await world({ confirmed: false });
    expect(failure(await push(w.phone, PROOF))).toBe("409 key_unconfirmed");
    expect(await held(w.pocketId)).toBe("0 0 0");
    ok("keysEnvelopePut", await putEnvelope(w.phone, PROOF));
    ok("syncPush", await push(w.phone, PROOF));
  });

  it("the later of two first runs learns it from the envelope (conflict), whatever key it shows", async () => {
    const w = await world({ confirmed: false });
    ok("keysEnvelopePut", await putEnvelope(w.phone, PROOF));
    for (const proof of [OTHER, PROOF, undefined]) {
      expect(failure(await putEnvelope(w.browser, proof))).toBe("409 conflict");
    }
  });

  it("a first envelope sent again by its device is taken while nothing is synced, never another device's", async () => {
    const w = await world({ confirmed: false });
    ok("keysEnvelopePut", await putEnvelope(w.phone));
    ok("keysEnvelopePut", await putEnvelope(w.phone));
    // Another device's first run came second: it joins this Pocket.
    expect(failure(await putEnvelope(w.browser, OTHER))).toBe("409 conflict");
    ok("syncPush", await push(w.phone));
    expect(failure(await putEnvelope(w.phone))).toBe("409 key_unconfirmed");
  });

  it("a Pocket from before proofs goes on syncing, and changes no key, words or home until its key is confirmed", async () => {
    const w = await world({ confirmed: false });
    // It has synced before: its rows were numbered.
    await t.db
      .update(schema.pockets)
      .set({ lastSeq: 1 })
      .where(sql`${schema.pockets.id} = ${w.pocketId}`);
    ok("syncPush", await push(w.phone));
    ok("syncPush", await push(w.browser, OTHER));
    // Its first envelope is taken as before, and sets nothing.
    ok("keysEnvelopePut", await putEnvelope(w.phone, PROOF));
    expect(
      ok("devicesKey", await showKey(w.phone2, { epoch: 1, proof: PROOF })),
    ).toEqual({ confirmed: false, allUpdated: true });
    expect(await keyOnRecord(w.pocketId)).toBeNull();
    // What each device claims is kept for the operator.
    const claims = [];
    for (const device of [w.phone, w.phone2, w.browser]) {
      const { keyVerifier } = await deviceRow(device);
      claims.push(
        keyVerifier && Buffer.from(keyVerifier).toString("base64url"),
      );
    }
    expect(claims).toEqual([verifier(PROOF), verifier(PROOF), verifier(OTHER)]);

    for (const res of [
      await putEnvelope(w.phone, PROOF),
      await begin(w.phone, PROOF),
      await commit(w.phone, PROOF, 1),
      await turnOff(w.phone, w.phone, PROOF),
    ]) {
      expect(failure(res)).toBe("409 key_unconfirmed");
    }
    expect(await held(w.pocketId)).toBe("2 1 0");
  });
});

describe("a rotation", () => {
  const part = (device: TestDevice, epoch: number) =>
    call("syncPush", {
      headers: device.bearer,
      body: {
        records: [],
        part: {
          slot: randomB64(16),
          epoch,
          hlc: hlcAt(Date.now() - 1_000, device.deviceId),
          blob: randomB64(PART_BYTES),
          digest: randomB64(32),
          index: 0,
          count: 2,
        },
        proof: epoch === 1 ? PROOF : NEXT,
      },
    });

  it("begun again with the same next key goes on; with another, it starts over and the first one can't commit", async () => {
    const w = await world();
    ok("syncPush", await push(w.phone, PROOF));
    ok("keysEnvelopePut", await putEnvelope(w.phone, PROOF));
    ok("keysRotate", await begin(w.phone, PROOF));
    ok("syncPush", await push(w.phone, NEXT, 2));
    ok("keysEnvelopePut", await putEnvelope(w.phone, NEXT, { epoch: 2 }));
    ok("syncPush", await part(w.phone, 2));
    ok("syncPush", await part(w.browser, 1));
    ok("keysRotate", await begin(w.phone, PROOF));
    expect(await held(w.pocketId)).toBe("2 2 2");

    ok("keysRotate", await begin(w.browser, PROOF, OTHER));
    // Its rows, its unfinished upload and its envelope went; the current ones stay.
    expect(await held(w.pocketId)).toBe("1 1 1");
    expect(failure(await commit(w.phone, NEXT))).toBe("403 key_refused");
    expect(failure(await push(w.phone, NEXT, 2))).toBe("403 key_refused");

    ok("syncPush", await push(w.browser, OTHER, 2));
    ok("keysEnvelopePut", await putEnvelope(w.browser, OTHER, { epoch: 2 }));
    const done = { keyEpoch: 2, pendingKeyEpoch: null };
    expect(ok("keysRotate", await commit(w.browser, OTHER))).toEqual(done);
    expect(ok("keysRotate", await commit(w.browser, OTHER))).toEqual(done);
    // The same epoch number, but not the key that became current.
    expect(failure(await commit(w.phone, NEXT))).toBe("403 key_refused");
    expect(await keyOnRecord(w.pocketId)).toBe(verifier(OTHER));
    expect(await held(w.pocketId)).toBe("1 1 0");
  });

  it("needs the next key named, and another one than the current", async () => {
    const w = await world();
    for (const next of [undefined, verifier(PROOF)]) {
      expect(
        failure(
          await rotate(w.phone, {
            phase: "begin",
            epoch: 2,
            proof: PROOF,
            next,
          }),
        ),
      ).toBe("400 invalid");
    }
    expect((await pocketRow(w.pocketId)).pendingKeyEpoch).toBeNull();
  });

  it("ends when the device that began it is removed, and another device then changes the key", async () => {
    const w = await world();
    ok("syncPush", await push(w.phone, PROOF));
    ok("keysRotate", await begin(w.browser, PROOF, OTHER));
    ok("keysEnvelopePut", await putEnvelope(w.browser, OTHER, { epoch: 2 }));
    ok("syncPush", await push(w.browser, OTHER, 2));
    ok(
      "devicesRevoke",
      await call("devicesRevoke", {
        headers: w.phone.bearer,
        id: w.browser.deviceId,
      }),
    );
    expect(await pocketRow(w.pocketId)).toMatchObject({
      pendingKeyEpoch: null,
      pendingKeyVerifier: null,
      pendingKeyDeviceId: null,
    });
    expect(await held(w.pocketId)).toBe("1 0 0");
    ok("keysRotate", await begin(w.phone, PROOF));
    ok("keysEnvelopePut", await putEnvelope(w.phone, NEXT, { epoch: 2 }));
    expect(ok("keysRotate", await commit(w.phone, NEXT)).keyEpoch).toBe(2);
  });

  it("left pending from before proofs is begun again, and what it had stored goes", async () => {
    const w = await world();
    ok("syncPush", await push(w.phone, PROOF));
    await t.db
      .update(schema.pockets)
      .set({ pendingKeyEpoch: 2 })
      .where(sql`${schema.pockets.id} = ${w.pocketId}`);
    await t.db.insert(schema.keyEnvelopes).values({
      pocketId: w.pocketId,
      kind: "recovery",
      epoch: 2,
      blob: new Uint8Array(72),
    });
    expect(failure(await commit(w.phone, NEXT))).toBe("403 key_refused");
    ok("keysRotate", await begin(w.phone, PROOF));
    expect(await held(w.pocketId)).toBe("1 0 0");
    ok("keysEnvelopePut", await putEnvelope(w.phone, NEXT, { epoch: 2 }));
    expect(ok("keysRotate", await commit(w.phone, NEXT)).keyEpoch).toBe(2);
  });

  it("goes on when another device is removed", async () => {
    const w = await world();
    ok("keysRotate", await begin(w.phone, PROOF));
    ok(
      "devicesRevoke",
      await call("devicesRevoke", {
        headers: w.phone.bearer,
        id: w.browser.deviceId,
      }),
    );
    expect((await pocketRow(w.pocketId)).pendingKeyEpoch).toBe(2);
  });
});

describe("the data home and its key", () => {
  it("a named home is up to date and has shown the Pocket's key", async () => {
    const w = await world();
    const joined = await addDevice(t.db, w.owner, "android", "Pixel 9");
    const { seq } = ok("syncPush", await push(w.phone, PROOF));
    ok("syncPull", await pull(joined, seq));
    // Up to date, but it never showed the key: from another device or itself.
    expect(failure(await turnOff(w.phone, joined, PROOF))).toBe(
      "409 home_not_caught_up",
    );
    expect(failure(await turnOff(joined, joined, OTHER))).toBe(
      "403 key_refused",
    );
    expect(await held(w.pocketId)).toBe("1 0 0");
    ok("devicesKey", await showKey(joined, { epoch: 1, proof: PROOF }));
    expect(
      ok("pocketSyncMode", await turnOff(w.phone, joined, PROOF)).homeDevice
        ?.id,
    ).toBe(joined.deviceId);
  });

  /** Pixel 8 is the home, then a phone added later starts a new budget and syncs it. */
  async function replaced() {
    const w = await world();
    ok("pocketSyncMode", await turnOff(w.phone, w.phone, PROOF));
    const later = await addDevice(t.db, w.owner, "android", "Pixel 9");
    const info = ok("pocketHome", await makeHome(later, { proof: OTHER }));
    expect(info.keyEpoch).toBe(2);
    // Asked twice (a lost answer): the same key, the same epoch.
    expect(
      ok("pocketHome", await makeHome(later, { proof: OTHER })).keyEpoch,
    ).toBe(2);
    expect(ok("pocketSyncMode", await turnOn(later, OTHER)).keyEpoch).toBe(2);
    ok("keysEnvelopePut", await putEnvelope(later, OTHER, { epoch: 2 }));
    ok("syncPush", await push(later, OTHER, 2));
    return { ...w, later };
  }

  it("a former home takes its budget back with the key it had, once and for all", async () => {
    const w = await replaced();
    expect(failure(await turnOff(w.phone2, w.phone2, PROOF))).toBe(
      "403 key_refused",
    );
    const back = ok("pocketSyncMode", await turnOff(w.phone, w.phone, PROOF));
    expect(back).toMatchObject({ syncMode: "local", keyEpoch: 3 });
    expect(await keyOnRecord(w.pocketId)).toBe(verifier(PROOF));
    expect(await held(w.pocketId)).toBe("0 0 0");
    ok("pocketSyncMode", await turnOn(w.phone, PROOF));
    ok("syncPush", await push(w.phone, PROOF, 3));
    expect((await deviceRow(w.later)).homeKeyVerifier).toBeNull();
    expect(failure(await turnOff(w.later, w.later, OTHER))).toBe(
      "403 key_refused",
    );
  });

  it("taking it back with sync off works the same, and never ends an earlier home's way back", async () => {
    const w = await replaced();
    const last = await addDevice(t.db, w.owner, "android", "Pixel 10");
    ok("syncPull", await pull(w.later, 2));
    const { seq } = ok("syncPush", await push(w.later, OTHER, 2));
    ok("syncPull", await pull(w.later, seq));
    ok("pocketSyncMode", await turnOff(w.later, w.later, OTHER));
    ok("pocketHome", await makeHome(last, { proof: NEXT }));
    ok("pocketHome", await makeHome(w.later, { proof: OTHER }));
    expect((await deviceRow(last)).homeKeyVerifier).toBeNull();
    expect((await deviceRow(w.phone)).homeKeyVerifier).not.toBeNull();
    const info = ok("pocketHome", await makeHome(w.phone, { proof: PROOF }));
    expect(info.keyEpoch).toBe(5);
    expect((await deviceRow(w.later)).homeKeyVerifier).toBeNull();
  });

  it("showing a key says whether every device still in the Pocket has shown one", async () => {
    const w = await world();
    // Confirmed, and no device has shown its key yet.
    await t.db
      .update(schema.devices)
      .set({ keyVerifier: null })
      .where(sql`${schema.devices.pocketId} = ${w.pocketId}`);
    const allUpdated = async () =>
      ok("devicesKey", await showKey(w.phone, { epoch: 1, proof: PROOF }))
        .allUpdated;
    expect(await allUpdated()).toBe(false);
    ok("devicesKey", await showKey(w.phone2, { epoch: 1, proof: PROOF }));
    expect(await allUpdated()).toBe(false);
    // The browser's claim arrives with its push.
    ok("syncPush", await push(w.browser, PROOF));
    expect(await allUpdated()).toBe(true);
    // A device just paired hasn't shown its key yet.
    const paired = await addDevice(t.db, w.owner, "web", "Safari");
    expect(await allUpdated()).toBe(false);
    await t.db
      .update(schema.devices)
      .set({ revokedAt: new Date() })
      .where(sql`${schema.devices.id} = ${paired.deviceId}`);
    expect(await allUpdated()).toBe(true);
    // Another Pocket's devices don't count.
    await world();
    expect(await allUpdated()).toBe(true);
  });

  it("a home that turns sync on gives the Pocket its key; another key than before raises the epoch", async () => {
    const w = await world({ confirmed: false });
    const local = {
      syncMode: "local",
      homeDeviceId: w.phone.deviceId,
    } as const;
    const goLocal = () =>
      t.db
        .update(schema.pockets)
        .set(local)
        .where(sql`${schema.pockets.id} = ${w.pocketId}`);
    await goLocal();
    // An older client sends no proof: the Pocket stays as it was.
    expect(ok("pocketSyncMode", await turnOn(w.phone)).keyEpoch).toBe(1);
    expect(await keyOnRecord(w.pocketId)).toBeNull();
    await goLocal();
    expect(ok("pocketSyncMode", await turnOn(w.phone, PROOF)).keyEpoch).toBe(1);
    expect(await keyOnRecord(w.pocketId)).toBe(verifier(PROOF));
    await goLocal();
    expect(failure(await turnOn(w.phone))).toBe("403 key_refused");
    expect(ok("pocketSyncMode", await turnOn(w.phone, OTHER)).keyEpoch).toBe(2);
    expect(await keyOnRecord(w.pocketId)).toBe(verifier(OTHER));
  });

  it("a stopped device comes back with the key only, once sync is on", async () => {
    const w = await world();
    ok("pocketSyncMode", await turnOff(w.phone, w.phone, PROOF));
    const restart = (proof: string) =>
      showKey(w.browser, { epoch: 1, proof, restart: true });
    expect(failure(await restart(PROOF))).toBe("409 sync_off");
    ok("pocketSyncMode", await turnOn(w.phone, PROOF));
    expect(failure(await restart(OTHER))).toBe("403 key_refused");
    // Showing the key alone keeps the mark, and neither pull clears it.
    ok("devicesKey", await showKey(w.browser, { epoch: 1, proof: PROOF }));
    for (const receipt of [undefined, "initial"]) {
      const res = await call("syncPull", {
        headers: w.browser.cookie,
        query: { after: "0", ...(receipt ? { receipt } : {}) },
      });
      expect(failure(res)).toBe("409 sync_off");
    }
    expect(failure(await putEnvelope(w.browser, PROOF))).toBe("409 sync_off");
    expect(failure(await begin(w.browser, PROOF))).toBe("409 sync_off");
    expect((await deviceRow(w.browser)).stoppedAt).not.toBeNull();
    expect(ok("devicesKey", await restart(PROOF))).toEqual({
      confirmed: true,
      allUpdated: true,
    });
    expect(await deviceRow(w.browser)).toMatchObject({
      stoppedAt: null,
      pulledSeq: 0,
      pullReceipt: null,
    });
    ok("syncPull", await pull(w.browser, 0));
    ok("syncPush", await push(w.browser, PROOF));
  });
});
