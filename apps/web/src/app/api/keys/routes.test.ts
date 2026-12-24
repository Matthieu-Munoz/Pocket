// Key envelopes and rotation (local-first plan, Task R3), through their
// route modules. Envelopes are random bytes: the server never opens one.
import { type Db, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { envelopeTag, type Id, type SealedRecordWire } from "@pocket/shared";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createTestAccount, type TestAccount } from "@/server/auth/testing";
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

type World = { owner: TestAccount; phone: TestDevice; browser: TestDevice };

async function world(): Promise<World> {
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
  const browser = await addDevice(t.db, owner, "web", "Firefox sur Mac");
  await confirmKey(t.db, owner.pocketId);
  return { owner, phone, browser };
}

const putEnvelope = (
  device: TestDevice,
  epoch: number,
  blob = randomB64(72),
  replaces?: string,
  proof: string = PROOF,
) =>
  call("keysEnvelopePut", {
    headers: device.bearer,
    body: {
      kind: "recovery",
      epoch,
      blob,
      proof,
      ...(replaces === undefined ? {} : { replaces }),
    },
  });
const getEnvelope = async (device: TestDevice) =>
  ok(
    "keysEnvelopeGet",
    await call("keysEnvelopeGet", { headers: device.bearer }),
  ).envelope;
const NEXT = randomB64(32);
const begin = (
  device: TestDevice,
  epoch: number,
  { proof = PROOF, next = NEXT } = {},
) =>
  call("keysRotate", {
    headers: device.bearer,
    body: { phase: "begin", epoch, proof, next: verifier(next) },
  });
const commit = (device: TestDevice, epoch: number, proof = NEXT) =>
  call("keysRotate", {
    headers: device.bearer,
    body: { phase: "commit", epoch, proof },
  });
const push = (device: TestDevice, records: SealedRecordWire[], proof = PROOF) =>
  call("syncPush", { headers: device.bearer, body: { records, proof } });

const record = (device: TestDevice, epoch: number): SealedRecordWire => ({
  slot: randomB64(16),
  epoch,
  hlc: hlcAt(Date.now() - 1_000, device.deviceId),
  blob: randomB64(64),
});

async function counts(pocketId: Id) {
  const rows = await t.db.execute<{ kind: string; epoch: number; n: number }>(
    sql`select 'record' as kind, epoch, count(*)::int as n from sync_records where pocket_id = ${pocketId} group by epoch
        union all
        select 'envelope', epoch, count(*)::int from key_envelopes where pocket_id = ${pocketId} group by epoch
        order by 1, 2`,
  );
  return rows.map((r) => `${r.kind}@${r.epoch}:${r.n}`);
}

describe("GET and PUT keys/envelope", () => {
  it("answers null before a phrase exists, then the current epoch's envelope", async () => {
    const w = await world();
    expect(await getEnvelope(w.phone)).toBeNull();
    const blob = randomB64(72);
    const put = ok("keysEnvelopePut", await putEnvelope(w.phone, 1, blob));
    expect(put).toMatchObject({ kind: "recovery", epoch: 1, blob });
    expect(await getEnvelope(w.browser)).toMatchObject({ epoch: 1, blob });

    // A new phrase only rewraps: same epoch, new blob.
    const rewrapped = randomB64(72);
    ok("keysEnvelopePut", await putEnvelope(w.phone, 1, rewrapped));
    expect((await getEnvelope(w.phone))?.blob).toBe(rewrapped);
    expect(await counts(w.owner.pocketId)).toEqual(["envelope@1:1"]);
  });

  it("never replaces another device's envelope blindly: 409 conflict, the first one kept (two first runs at once)", async () => {
    const w = await world();
    const first = randomB64(72);
    ok("keysEnvelopePut", await putEnvelope(w.phone, 1, first));
    expect(failure(await putEnvelope(w.browser, 1))).toBe("409 conflict");
    expect((await getEnvelope(w.browser))?.blob).toBe(first);
  });

  it("_Changer mes mots_ on another device: replaces with the current envelope's tag, refused with a stale one", async () => {
    const w = await world();
    const first = randomB64(72);
    ok("keysEnvelopePut", await putEnvelope(w.phone, 1, first));
    const second = randomB64(72);
    ok(
      "keysEnvelopePut",
      await putEnvelope(w.browser, 1, second, envelopeTag(first)),
    );
    expect((await getEnvelope(w.phone))?.blob).toBe(second);
    // The phone's change, made from the first envelope, came too late.
    expect(
      failure(await putEnvelope(w.phone, 1, randomB64(72), envelopeTag(first))),
    ).toBe("409 conflict");
    expect((await getEnvelope(w.phone))?.blob).toBe(second);
    // A tag with no envelope to replace: refused too.
    expect(
      failure(await putEnvelope(w.phone, 2, randomB64(72), envelopeTag(first))),
    ).toBe("409 epoch_stale");
  });

  it("a precondition on an epoch with no envelope yet is refused; none is needed to make the first", async () => {
    const w = await world();
    expect(
      failure(await putEnvelope(w.phone, 1, randomB64(72), randomB64(32))),
    ).toBe("409 conflict");
    expect(await getEnvelope(w.phone)).toBeNull();
  });

  it("refuses an epoch that is neither the current nor the pending one", async () => {
    const w = await world();
    expect(failure(await putEnvelope(w.phone, 2))).toBe("409 epoch_stale");
  });

  it("with sync off, holds no envelope: every device gets sync_off, the data home's included (§8.2 puts it after the mode)", async () => {
    const w = await world();
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.phone.bearer,
        body: { mode: "local", homeDeviceId: w.phone.deviceId, proof: PROOF },
      }),
    );
    for (const device of [w.browser, w.phone]) {
      expect(failure(await putEnvelope(device, 1))).toBe("409 sync_off");
      expect(
        failure(await call("keysEnvelopeGet", { headers: device.bearer })),
      ).toBe("409 sync_off");
    }
    expect(await counts(w.owner.pocketId)).toEqual([]);
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.phone.bearer,
        body: { mode: "cloud", proof: PROOF },
      }),
    );
    ok("keysEnvelopePut", await putEnvelope(w.phone, 1));
    expect(await getEnvelope(w.phone)).not.toBeNull();
  });
});

describe("POST keys/rotate", () => {
  it("begin keeps both epochs; commit makes the new one current and deletes the old one's records and envelope", async () => {
    const w = await world();
    ok("keysEnvelopePut", await putEnvelope(w.phone, 1));
    ok(
      "syncPush",
      await call("syncPush", {
        headers: w.phone.bearer,
        body: {
          records: [record(w.phone, 1), record(w.phone, 1)],
          proof: PROOF,
        },
      }),
    );

    expect(ok("keysRotate", await begin(w.phone, 2))).toEqual({
      keyEpoch: 1,
      pendingKeyEpoch: 2,
    });
    // A retried begin is harmless; a jump is not.
    expect(ok("keysRotate", await begin(w.phone, 2))).toEqual({
      keyEpoch: 1,
      pendingKeyEpoch: 2,
    });
    expect(failure(await begin(w.phone, 3))).toBe("409 epoch_stale");

    // Meanwhile both epochs are accepted, each with its key's proof.
    ok(
      "syncPush",
      await push(w.phone, [record(w.phone, 2), record(w.phone, 2)], NEXT),
    );
    ok("syncPush", await push(w.browser, [record(w.browser, 1)]));
    // The next key's envelope comes before the commit.
    expect(failure(await commit(w.phone, 2))).toBe("409 conflict");
    ok(
      "keysEnvelopePut",
      await putEnvelope(w.phone, 2, randomB64(72), undefined, NEXT),
    );
    // From then on the current words stay as they are.
    expect(failure(await putEnvelope(w.phone, 1))).toBe("409 conflict");
    expect((await getEnvelope(w.browser))?.epoch).toBe(1);
    const me = ok("me", await call("me", { headers: w.browser.bearer }));
    expect(me.pocket).toMatchObject({ keyEpoch: 1, pendingKeyEpoch: 2 });
    expect(await counts(w.owner.pocketId)).toEqual([
      "envelope@1:1",
      "envelope@2:1",
      "record@1:3",
      "record@2:2",
    ]);

    expect(ok("keysRotate", await commit(w.phone, 2))).toEqual({
      keyEpoch: 2,
      pendingKeyEpoch: null,
    });
    expect(await counts(w.owner.pocketId)).toEqual([
      "envelope@2:1",
      "record@2:2",
    ]);
    expect((await getEnvelope(w.browser))?.epoch).toBe(2);
    // A retried commit answers the same; anything else is stale.
    expect(ok("keysRotate", await commit(w.phone, 2))).toEqual({
      keyEpoch: 2,
      pendingKeyEpoch: null,
    });
    expect(failure(await commit(w.phone, 3))).toBe("409 epoch_stale");
    expect(failure(await begin(w.phone, 2))).toBe("409 epoch_stale");
    expect(failure(await putEnvelope(w.phone, 1))).toBe("409 epoch_stale");
  });

  it("refuses a commit without a begin, and any rotation with sync off", async () => {
    const w = await world();
    expect(failure(await commit(w.phone, 2))).toBe("409 epoch_stale");
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.phone.bearer,
        body: { mode: "local", homeDeviceId: w.phone.deviceId, proof: PROOF },
      }),
    );
    expect(failure(await begin(w.phone, 2))).toBe("409 sync_off");
  });
});
