// Devices, me and the data home (local-first plan, Task R1), called through
// their route modules: statuses and bodies that parse with the contract.
import { randomBytes } from "node:crypto";
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import type { Id, SealedRecordWire } from "@pocket/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestAccount, type TestAccount } from "@/server/auth/testing";
import {
  addDevice,
  call,
  failure,
  hlcAt,
  ok,
  randomB64,
  type TestDevice,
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
});
afterAll(async () => {
  await t?.drop();
});

type World = {
  owner: TestAccount;
  /** The owner's phone, the session `owner` holds. */
  pixel8: TestDevice;
  pixel6: TestDevice;
  firefox: TestDevice;
};

/** A Pocket with two phones and a browser, each with its own session. */
async function world(): Promise<World> {
  const owner = await createTestAccount(t.db, {
    client: "mobile",
    device: { platform: "android", label: "Pixel 8" },
  });
  const pixel8: TestDevice = {
    deviceId: owner.deviceId as Id,
    token: owner.token,
    bearer: owner.bearer,
    cookie: owner.cookie,
  };
  const pixel6 = await addDevice(t.db, owner, "android", "Pixel 6");
  const firefox = await addDevice(t.db, owner, "web", "Firefox sur Mac");
  return { owner, pixel8, pixel6, firefox };
}

async function storeRelayRows(pocketId: Id, deviceId: Id) {
  const blob = new Uint8Array(randomBytes(80));
  await t.db.insert(schema.syncRecords).values({
    pocketId,
    slot: new Uint8Array(randomBytes(16)),
    epoch: 1,
    hlc: hlcAt(Date.now(), deviceId),
    deviceId,
    seq: 1,
    blob,
    size: blob.byteLength,
  });
  await t.db
    .update(schema.pockets)
    .set({ lastSeq: 1 })
    .where(sql`${schema.pockets.id} = ${pocketId}`);
  await t.db.insert(schema.keyEnvelopes).values({
    pocketId,
    kind: "recovery",
    epoch: 1,
    blob: new Uint8Array(randomBytes(60)),
  });
}

async function relayCounts(pocketId: Id) {
  const [row] = await t.db.execute<{ records: number; envelopes: number }>(
    sql`select
      (select count(*)::int from sync_records where pocket_id = ${pocketId}) as records,
      (select count(*)::int from key_envelopes where pocket_id = ${pocketId}) as envelopes`,
  );
  return row;
}

let tick = 0;
/** A sealed record "now" (each a little later) from `device`. */
function sealed(device: TestDevice, epoch = 1): SealedRecordWire {
  tick += 1;
  return {
    slot: randomB64(16),
    epoch,
    hlc: hlcAt(Date.now() - 60_000 + tick, device.deviceId),
    blob: randomB64(96),
  };
}
const push = (device: TestDevice, n = 1) =>
  call("syncPush", {
    headers: device.bearer,
    body: { records: Array.from({ length: n }, () => sealed(device)) },
  });
const pull = (device: TestDevice, after: number) =>
  call("syncPull", { headers: device.bearer, query: { after: String(after) } });

/** Each device's label, stoppedAt (set or not) and caughtUp, as GET me says. */
async function devicesSeen(by: TestDevice) {
  const me = ok("me", await call("me", { headers: by.bearer }));
  return Object.fromEntries(
    me.devices.map((d) => [
      d.label,
      { stopped: d.stoppedAt !== null, caughtUp: d.caughtUp },
    ]),
  );
}

const turnOff = (by: TestDevice, home: TestDevice) =>
  call("pocketSyncMode", {
    headers: by.bearer,
    body: { mode: "local", homeDeviceId: home.deviceId },
  });

describe("POST devices", () => {
  it("registers the session's device with its label and public key, and ties the session to it", async () => {
    const account = await createTestAccount(t.db, { client: "web" });
    const publicKey = randomB64(32);
    const res = await call("devicesRegister", {
      headers: account.cookie,
      body: { platform: "web", label: "Firefox sur Mac", publicKey },
    });
    expect(res.status).toBe(201);
    const device = ok("devicesRegister", res);
    expect(device).toMatchObject({
      platform: "web",
      label: "Firefox sur Mac",
      publicKey,
      appVersion: null,
      revokedAt: null,
    });

    const me = ok("me", await call("me", { headers: account.cookie }));
    expect(me.deviceId).toBe(device.id);
    expect(me.devices.map((d) => d.id)).toEqual([device.id]);
  });

  it("answers the same device to a retry with the same key, and refuses another key", async () => {
    const account = await createTestAccount(t.db, { client: "mobile" });
    const publicKey = randomB64(32);
    const body = {
      platform: "android",
      label: "Pixel 8",
      publicKey,
      appVersion: "1.0.0 (1127)",
    };
    const first = ok(
      "devicesRegister",
      await call("devicesRegister", { headers: account.bearer, body }),
    );
    const retry = await call("devicesRegister", {
      headers: account.bearer,
      body,
    });
    expect(retry.status).toBe(200);
    expect(ok("devicesRegister", retry).id).toBe(first.id);

    const other = await call("devicesRegister", {
      headers: account.bearer,
      body: { ...body, publicKey: randomB64(32) },
    });
    expect(failure(other)).toBe("409 conflict");
  });

  it("registers one device when the same session asks twice at once (two tabs, the page and the server render)", async () => {
    const account = await createTestAccount(t.db, { client: "web" });
    const body = {
      platform: "web",
      label: "Chrome sur Mac",
      publicKey: randomB64(32),
    };
    const answers = await Promise.all(
      Array.from({ length: 4 }, () =>
        call("devicesRegister", { headers: account.cookie, body }),
      ),
    );
    const ids = answers.map((res) => ok("devicesRegister", res).id);
    expect(new Set(ids).size).toBe(1);
    expect(answers.filter((res) => res.status === 201)).toHaveLength(1);
    const me = ok("me", await call("me", { headers: account.cookie }));
    expect(me.devices).toHaveLength(1);
  });

  it("a suspension at the same moment never deadlocks with it, and leaves no device", async () => {
    const account = await createTestAccount(t.db, { client: "web" });
    const lockWait = async () => {
      for (let i = 0; i < 500; i++) {
        const [row] = await t.db.execute<{ n: number }>(
          sql`select count(*)::int as n from pg_stat_activity
            where datname = current_database() and wait_event_type = 'Lock'`,
        );
        if ((row?.n ?? 0) > 0) return;
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      throw new Error("the registration never waited on the user's row");
    };
    let registering: ReturnType<typeof call> | undefined;
    await t.db.transaction(async (tx) => {
      await tx.execute(
        sql`select 1 from users where id = ${account.userId} for update`,
      );
      registering = call("devicesRegister", {
        headers: account.cookie,
        body: {
          platform: "web",
          label: "Chrome sur Mac",
          publicKey: randomB64(32),
        },
      });
      await lockWait();
      await tx.execute(
        sql`select admin.account_command(${account.userId},'suspend',null)`,
      );
    });
    expect(failure((await registering) as never)).toBe("401 unauthorized");
    const rows = await t.db
      .select()
      .from(schema.devices)
      .where(sql`${schema.devices.userId} = ${account.userId}`);
    expect(rows).toEqual([]);
  });

  it("refuses a malformed key and a missing session", async () => {
    const account = await createTestAccount(t.db);
    const bad = await call("devicesRegister", {
      headers: account.cookie,
      body: { platform: "web", label: "Firefox", publicKey: randomB64(16) },
    });
    expect(failure(bad)).toBe("400 invalid");
    const anonymous = await call("devicesRegister", {
      body: { platform: "web", label: "Firefox", publicKey: randomB64(32) },
    });
    expect(failure(anonymous)).toBe("401 unauthorized");
  });
});

describe("GET me", () => {
  it("lists the user, the Pocket's sync mode and epochs, and its devices", async () => {
    const w = await world();
    const me = ok("me", await call("me", { headers: w.pixel8.bearer }));
    expect(me.user.id).toBe(w.owner.userId);
    expect(me.pocket).toEqual({
      id: w.owner.pocketId,
      syncMode: "cloud",
      homeDevice: null,
      keyEpoch: 1,
      pendingKeyEpoch: null,
    });
    expect(me.deviceId).toBe(w.pixel8.deviceId);
    expect(me.devices.map((d) => [d.label, d.platform])).toEqual([
      ["Pixel 8", "android"],
      ["Pixel 6", "android"],
      ["Firefox sur Mac", "web"],
    ]);
  });

  it("answers 401 without a session", async () => {
    expect(failure(await call("me"))).toBe("401 unauthorized");
  });
});

describe("PATCH devices/[id]", () => {
  it("renames a device of the Pocket", async () => {
    const w = await world();
    const res = await call("devicesUpdate", {
      headers: w.pixel8.bearer,
      id: w.firefox.deviceId,
      body: { label: "  Navigateur du bureau " },
    });
    expect(ok("devicesUpdate", res).label).toBe("Navigateur du bureau");
  });

  it("answers 404 for another Pocket's device or a bad id, 400 for an empty label", async () => {
    const w = await world();
    const other = await world();
    for (const id of [other.pixel6.deviceId, "nope"]) {
      const res = await call("devicesUpdate", {
        headers: w.pixel8.bearer,
        id,
        body: { label: "Volé" },
      });
      expect(failure(res)).toBe("404 not_found");
    }
    const empty = await call("devicesUpdate", {
      headers: w.pixel8.bearer,
      id: w.pixel6.deviceId,
      body: { label: "  " },
    });
    expect(failure(empty)).toBe("400 invalid");
  });
});

describe("DELETE devices/[id]", () => {
  it("revokes the device and ends its sessions at once", async () => {
    const w = await world();
    expect(
      ok("me", await call("me", { headers: w.pixel6.bearer })).deviceId,
    ).toBe(w.pixel6.deviceId);
    const res = await call("devicesRevoke", {
      headers: w.pixel8.bearer,
      id: w.pixel6.deviceId,
    });
    expect(ok("devicesRevoke", res)).toEqual({ ok: true });

    // Its own code: the phone says it was removed, not that it expired.
    const gone = await call("me", { headers: w.pixel6.bearer });
    expect(failure(gone)).toBe("401 device_revoked");
    expect((gone.body as { error: { message: string } }).error.message).toBe(
      "Cet appareil a été retiré de ton Pocket.",
    );
    expect(failure(await pull(w.pixel6, 0))).toBe("401 device_revoked");
    const sessions = await t.db.execute<{ n: number }>(
      sql`select count(*)::int as n from sessions where device_id = ${w.pixel6.deviceId}`,
    );
    expect(sessions[0]?.n).toBe(0);
    // Only the token's hash is kept, never anything that acts.
    const kept = await t.db.execute<{ n: number }>(
      sql`select count(*)::int as n from revoked_sessions where device_id = ${w.pixel6.deviceId}`,
    );
    expect(kept[0]?.n).toBe(1);
    const me = ok("me", await call("me", { headers: w.pixel8.bearer }));
    const revoked = me.devices.find((d) => d.id === w.pixel6.deviceId);
    expect(revoked?.revokedAt).not.toBeNull();

    // A second revoke changes nothing.
    const again = await call("devicesRevoke", {
      headers: w.pixel8.bearer,
      id: w.pixel6.deviceId,
    });
    expect(again.status).toBe(200);
  });

  it("device_revoked only for the revoked device's own sessions, until they would have expired; any other token is unauthorized", async () => {
    const w = await world();
    ok(
      "devicesRevoke",
      await call("devicesRevoke", {
        headers: w.pixel8.bearer,
        id: w.pixel6.deviceId,
      }),
    );
    expect(
      failure(await call("me", { headers: { Authorization: "Bearer nope" } })),
    ).toBe("401 unauthorized");
    // Past the session's own expiry: a plain 401, as any old token.
    await t.db.execute(
      sql`update revoked_sessions set expires_at = now() - interval '1 minute' where device_id = ${w.pixel6.deviceId}`,
    );
    expect(failure(await call("me", { headers: w.pixel6.bearer }))).toBe(
      "401 unauthorized",
    );
  });

  it("a session found on a device revoked meanwhile answers device_revoked too", async () => {
    const w = await world();
    // Revoked by another path (the row only): the session is still there.
    await t.db
      .update(schema.devices)
      .set({ revokedAt: new Date() })
      .where(sql`${schema.devices.id} = ${w.pixel6.deviceId}`);
    expect(failure(await call("me", { headers: w.pixel6.bearer }))).toBe(
      "401 device_revoked",
    );
    expect(failure(await call("me", { headers: w.pixel6.bearer }))).toBe(
      "401 device_revoked",
    );
  });

  it("refuses to revoke the calling device (signing out is how it leaves) and another Pocket's", async () => {
    const w = await world();
    const other = await world();
    const self = await call("devicesRevoke", {
      headers: w.pixel8.bearer,
      id: w.pixel8.deviceId,
    });
    expect(failure(self)).toBe("403 forbidden");
    const foreign = await call("devicesRevoke", {
      headers: w.pixel8.bearer,
      id: other.pixel6.deviceId,
    });
    expect(failure(foreign)).toBe("404 not_found");
    expect(
      ok("me", await call("me", { headers: other.pixel6.bearer })).deviceId,
    ).toBe(other.pixel6.deviceId);
  });

  it("refuses to revoke the data home (with sync off it holds the only copy)", async () => {
    const w = await world();
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.pixel6.bearer,
        body: { mode: "local", homeDeviceId: w.pixel8.deviceId },
      }),
    );
    const res = await call("devicesRevoke", {
      headers: w.pixel6.bearer,
      id: w.pixel8.deviceId,
    });
    expect(failure(res)).toBe("403 forbidden");
  });

  it("needs a registered device", async () => {
    const w = await world();
    const { token } = await import("@/server/auth/sessions").then((m) =>
      m.createSession(t.db, w.owner.userId, "web"),
    );
    const res = await call("devicesRevoke", {
      headers: { Cookie: `pocket_session=${token}` },
      id: w.pixel6.deviceId,
    });
    expect(failure(res)).toBe("403 forbidden");
  });
});

describe("POST pocket/sync-mode", () => {
  it("{local} makes the named phone the data home and deletes the relay's rows and envelopes", async () => {
    const w = await world();
    await storeRelayRows(w.owner.pocketId, w.pixel8.deviceId);
    ok("syncPull", await pull(w.pixel8, 0));
    ok("syncPull", await pull(w.pixel8, 1));
    expect(await relayCounts(w.owner.pocketId)).toEqual({
      records: 1,
      envelopes: 1,
    });

    const res = await call("pocketSyncMode", {
      headers: w.firefox.cookie,
      body: { mode: "local", homeDeviceId: w.pixel8.deviceId },
    });
    const info = ok("pocketSyncMode", res);
    expect(info.syncMode).toBe("local");
    expect(info.homeDevice).toMatchObject({
      id: w.pixel8.deviceId,
      platform: "android",
      label: "Pixel 8",
    });
    expect(await relayCounts(w.owner.pocketId)).toEqual({
      records: 0,
      envelopes: 0,
    });

    // The others see it in GET me: platform, label and last seen.
    const me = ok("me", await call("me", { headers: w.pixel6.bearer }));
    expect(me.pocket.homeDevice?.label).toBe("Pixel 8");
    expect(me.pocket.homeDevice?.lastSeenAt).toEqual(expect.any(String));
  });

  it("{local} again for the same home deletes whatever the server still holds", async () => {
    const w = await world();
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.firefox.cookie,
        body: { mode: "local", homeDeviceId: w.pixel8.deviceId },
      }),
    );
    // Rows that reached the server after sync went off (an older build's
    // flush): asking again must still leave no server copy.
    await storeRelayRows(w.owner.pocketId, w.pixel8.deviceId);
    const again = ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.pixel8.bearer,
        body: { mode: "local", homeDeviceId: w.pixel8.deviceId },
      }),
    );
    expect(again).toMatchObject({
      syncMode: "local",
      homeDevice: { id: w.pixel8.deviceId },
    });
    expect(await relayCounts(w.owner.pocketId)).toEqual({
      records: 0,
      envelopes: 0,
    });
    // Another home still goes through POST pocket/home.
    const other = await call("pocketSyncMode", {
      headers: w.pixel6.bearer,
      body: { mode: "local", homeDeviceId: w.pixel6.deviceId },
    });
    expect(failure(other)).toBe("403 forbidden");
  });

  it("{local} names an Android device of this Pocket only", async () => {
    const w = await world();
    const other = await world();
    const browser = await call("pocketSyncMode", {
      headers: w.pixel8.bearer,
      body: { mode: "local", homeDeviceId: w.firefox.deviceId },
    });
    expect(failure(browser)).toBe("403 forbidden");
    const foreign = await call("pocketSyncMode", {
      headers: w.pixel8.bearer,
      body: { mode: "local", homeDeviceId: other.pixel8.deviceId },
    });
    expect(failure(foreign)).toBe("404 not_found");
    await call("devicesRevoke", {
      headers: w.pixel8.bearer,
      id: w.pixel6.deviceId,
    });
    const revoked = await call("pocketSyncMode", {
      headers: w.pixel8.bearer,
      body: { mode: "local", homeDeviceId: w.pixel6.deviceId },
    });
    expect(failure(revoked)).toBe("404 not_found");
    expect(
      ok("me", await call("me", { headers: other.pixel8.bearer })).pocket
        .syncMode,
    ).toBe("cloud");
  });

  it("{cloud} comes from the home device only", async () => {
    const w = await world();
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.pixel8.bearer,
        body: { mode: "local", homeDeviceId: w.pixel8.deviceId },
      }),
    );
    for (const device of [w.pixel6, w.firefox]) {
      const res = await call("pocketSyncMode", {
        headers: device.bearer,
        body: { mode: "cloud" },
      });
      expect(failure(res)).toBe("403 forbidden");
    }
    const on = ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.pixel8.bearer,
        body: { mode: "cloud" },
      }),
    );
    expect(on).toMatchObject({ syncMode: "cloud", homeDevice: null });
    // Already on: answers the Pocket as it is, from any device.
    const again = await call("pocketSyncMode", {
      headers: w.firefox.cookie,
      body: { mode: "cloud" },
    });
    expect(ok("pocketSyncMode", again).syncMode).toBe("cloud");
  });
});

describe("POST pocket/home", () => {
  it("makes this phone the data home while sync is off", async () => {
    const w = await world();
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.pixel8.bearer,
        body: { mode: "local", homeDeviceId: w.pixel8.deviceId },
      }),
    );
    const info = ok(
      "pocketHome",
      await call("pocketHome", { headers: w.pixel6.bearer }),
    );
    expect(info).toMatchObject({
      syncMode: "local",
      homeDevice: { id: w.pixel6.deviceId, label: "Pixel 6" },
    });
  });

  it("refuses a browser, and a Pocket whose sync is on", async () => {
    const w = await world();
    expect(
      failure(await call("pocketHome", { headers: w.pixel6.bearer })),
    ).toBe("403 forbidden");
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.pixel8.bearer,
        body: { mode: "local", homeDeviceId: w.pixel8.deviceId },
      }),
    );
    expect(
      failure(await call("pocketHome", { headers: w.firefox.cookie })),
    ).toBe("403 forbidden");
  });
});

describe("each device's pull position (local-only contract request 1)", () => {
  it("GET me says, for every device, whether it was stopped and whether it pulled the relay's newest row", async () => {
    const w = await world();
    // No records: every device is caught up, none stopped.
    expect(await devicesSeen(w.pixel8)).toEqual({
      "Pixel 8": { stopped: false, caughtUp: true },
      "Pixel 6": { stopped: false, caughtUp: true },
      "Firefox sur Mac": { stopped: false, caughtUp: true },
    });
    const pushed = ok("syncPush", await push(w.pixel8, 2));
    expect(pushed.seq).toBe(2);
    // Its own push doesn't count: a device is caught up once it pulled.
    expect(await devicesSeen(w.pixel8)).toMatchObject({
      "Pixel 8": { caughtUp: false },
      "Pixel 6": { caughtUp: false },
    });
    ok("syncPull", await pull(w.pixel6, 0));
    expect((await devicesSeen(w.pixel8))["Pixel 6"]?.caughtUp).toBe(false);
    ok("syncPull", await pull(w.pixel6, 2));
    expect((await devicesSeen(w.pixel8))["Pixel 6"]).toEqual({
      stopped: false,
      caughtUp: true,
    });
    ok("syncPush", await push(w.firefox));
    expect((await devicesSeen(w.pixel8))["Pixel 6"]?.caughtUp).toBe(false);
    // A follow-up from the committed cursor confirms receipt.
    ok("syncPull", await pull(w.pixel6, 2));
    ok("syncPull", await pull(w.pixel6, 3));
    expect((await devicesSeen(w.pixel8))["Pixel 6"]?.caughtUp).toBe(true);
    const [row] = await t.db
      .select({ pulledSeq: schema.devices.pulledSeq })
      .from(schema.devices)
      .where(sql`${schema.devices.id} = ${w.pixel6.deviceId}`);
    expect(row?.pulledSeq).toBe(3);
  });

  it("{local} refuses a home that hasn't pulled the relay's newest row (409 home_not_caught_up), and keeps the server copy", async () => {
    const w = await world();
    ok("syncPush", await push(w.firefox, 2));
    const refused = await turnOff(w.firefox, w.pixel6);
    expect(failure(refused)).toBe("409 home_not_caught_up");
    expect((refused.body as { error: { message: string } }).error.message).toBe(
      "Pixel 6 n’est pas à jour. Ouvre Pocket sur ce téléphone, puis réessaie.",
    );
    expect(await relayCounts(w.owner.pocketId)).toMatchObject({ records: 2 });
    expect(
      ok("me", await call("me", { headers: w.firefox.cookie })).pocket.syncMode,
    ).toBe("cloud");

    ok("syncPull", await pull(w.pixel6, 0));
    // The response was lost before the phone could commit it.
    expect(failure(await turnOff(w.firefox, w.pixel6))).toBe(
      "409 home_not_caught_up",
    );
    expect(await relayCounts(w.owner.pocketId)).toMatchObject({ records: 2 });
    ok("syncPull", await pull(w.pixel6, 2));
    const info = ok("pocketSyncMode", await turnOff(w.firefox, w.pixel6));
    expect(info.syncMode).toBe("local");
    // What the home had pulled when the server deleted its copy.
    expect(info.homeDevice?.pulledSeq).toBe(2);
  });

  it("{local} marks every other live device stopped, never the home nor a revoked one", async () => {
    const w = await world();
    const old = await addDevice(t.db, w.owner, "web", "Chrome");
    await call("devicesRevoke", { headers: w.pixel8.bearer, id: old.deviceId });
    ok("pocketSyncMode", await turnOff(w.firefox, w.pixel8));
    expect(await devicesSeen(w.pixel8)).toMatchObject({
      "Pixel 8": { stopped: false },
      "Pixel 6": { stopped: true },
      "Firefox sur Mac": { stopped: true },
      Chrome: { stopped: false },
    });
  });

  it("{local} refuses a stopped home (409 home_stopped), from another device or itself", async () => {
    const w = await world();
    ok("pocketSyncMode", await turnOff(w.pixel8, w.pixel8));
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.pixel8.bearer,
        body: { mode: "cloud" },
      }),
    );
    // Pixel 6 froze when sync went off: it can't keep the budget now.
    expect(failure(await turnOff(w.firefox, w.pixel6))).toBe(
      "409 home_stopped",
    );
    expect(failure(await turnOff(w.pixel6, w.pixel6))).toBe("409 home_stopped");
    expect(
      ok("me", await call("me", { headers: w.pixel8.bearer })).pocket.syncMode,
    ).toBe("cloud");
  });

  it("refuses a stopped device's push (sync_off); its pull from the start, a new copy, clears the mark", async () => {
    const w = await world();
    ok("pocketSyncMode", await turnOff(w.pixel8, w.pixel8));
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.pixel8.bearer,
        body: { mode: "cloud" },
      }),
    );
    ok("syncPush", await push(w.pixel8, 2));
    // The old copy, resumed: its changes never reach the new budget.
    expect(failure(await push(w.firefox))).toBe("409 sync_off");
    ok("syncPull", await pull(w.firefox, 1));
    expect((await devicesSeen(w.pixel8))["Firefox sur Mac"]?.stopped).toBe(
      true,
    );
    // Deleted and paired again: it pulls from 0, and is a device like any.
    const fresh = ok("syncPull", await pull(w.firefox, 0));
    ok("syncPull", await pull(w.firefox, fresh.seq));
    expect((await devicesSeen(w.pixel8))["Firefox sur Mac"]).toEqual({
      stopped: false,
      caughtUp: true,
    });
    ok("syncPush", await push(w.firefox));
  });

  it("{local} for itself: a phone holding none of the relay's rows keeps its own budget (Garder), one that pulled part of them must catch up", async () => {
    const w = await world();
    ok("pocketSyncMode", await turnOff(w.pixel8, w.pixel8));
    // Pixel 6 starts again (it was stopped: its new budget clears that),
    // turns sync on and uploads.
    ok("pocketHome", await call("pocketHome", { headers: w.pixel6.bearer }));
    expect((await devicesSeen(w.pixel8))["Pixel 6"]?.stopped).toBe(false);
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.pixel6.bearer,
        body: { mode: "cloud" },
      }),
    );
    ok("syncPush", await push(w.pixel6, 3));
    // Pixel 8 pulled none of Pixel 6's budget: _Garder les données de cet
    // appareil_ replaces it.
    const kept = ok("pocketSyncMode", await turnOff(w.pixel8, w.pixel8));
    expect(kept.homeDevice?.id).toBe(w.pixel8.deviceId);
    expect(await relayCounts(w.owner.pocketId)).toEqual({
      records: 0,
      envelopes: 0,
    });

    // Back on, Pixel 8 uploads and pulls; Firefox pushes after that pull.
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.pixel8.bearer,
        body: { mode: "cloud" },
      }),
    );
    const up = ok("syncPush", await push(w.pixel8, 2));
    ok("syncPull", await pull(w.pixel8, up.seq - 2));
    ok("syncPull", await pull(w.pixel8, up.seq));
    ok("syncPull", await pull(w.pixel6, 0)); // a new copy: no longer stopped
    ok("syncPush", await push(w.pixel6));
    expect(failure(await turnOff(w.pixel8, w.pixel8))).toBe(
      "409 home_not_caught_up",
    );
  });

  it("POST pocket/home clears the new home's stopped mark: its budget starts again", async () => {
    const w = await world();
    ok("pocketSyncMode", await turnOff(w.firefox, w.pixel8));
    expect((await devicesSeen(w.pixel8))["Pixel 6"]?.stopped).toBe(true);
    ok("pocketHome", await call("pocketHome", { headers: w.pixel6.bearer }));
    expect(await devicesSeen(w.pixel8)).toMatchObject({
      "Pixel 8": { stopped: false },
      "Pixel 6": { stopped: false },
      "Firefox sur Mac": { stopped: true },
    });
  });

  it("a device registered anew starts neither stopped nor behind", async () => {
    const account = await createTestAccount(t.db, { client: "web" });
    const device = ok(
      "devicesRegister",
      await call("devicesRegister", {
        headers: account.cookie,
        body: {
          platform: "web",
          label: "Firefox sur Mac",
          publicKey: randomB64(32),
        },
      }),
    );
    expect(device).toMatchObject({ stoppedAt: null, caughtUp: true });
  });
});

describe("the key epoch when the budget is replaced (local-only contract request 2)", () => {
  // Left as it is on purpose: the phone's `startFresh` seals under the
  // epoch it read before `POST pocket/home`, and `keepThisPhone` uploads
  // its envelope and records under its own epoch; a bump would make both
  // stale (keyIsStale moves the new store aside, the envelope gets
  // epoch_stale), and the web's stale-key path would move a stopped
  // browser's old budget into the new one. `stopped_at` tells a device
  // that missed the `local` window instead.
  it("keeps the epoch through POST pocket/home and {local} with another phone's data kept", async () => {
    const w = await world();
    ok("pocketSyncMode", await turnOff(w.pixel8, w.pixel8));
    const fresh = ok(
      "pocketHome",
      await call("pocketHome", { headers: w.pixel6.bearer }),
    );
    expect(fresh.keyEpoch).toBe(1);
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.pixel6.bearer,
        body: { mode: "cloud" },
      }),
    );
    const kept = ok("pocketSyncMode", await turnOff(w.pixel8, w.pixel8));
    expect(kept.keyEpoch).toBe(1);
    expect(kept.pendingKeyEpoch).toBeNull();
  });
});

it("keeps labels out of version metadata at registration and on later requests", async () => {
  const account = await createTestAccount(t.db, { client: "mobile" });
  const result = await call("devicesRegister", {
    headers: account.bearer,
    body: {
      platform: "android",
      label: "Pixel",
      publicKey: randomB64(32),
      appVersion: "Personal Name 13",
    },
  });
  const device = ok("devicesRegister", result);
  expect(device.appVersion).toBeNull();
  const version = async () =>
    (
      await t.db.$client`select app_version from devices where id=${device.id}`
    )[0].app_version;
  expect(await version()).toBeNull();
  for (const [sent, stored] of [
    ["Personal Name 13", null],
    ["1.2.3 (456)", "1.2.3 (456)"],
    ["Free text", "1.2.3 (456)"],
  ] as const) {
    const headers = { ...account.bearer, "X-Pocket-Version": sent };
    const me = ok("me", await call("me", { headers }));
    expect(me.devices[0].appVersion).toBe(stored);
    expect(await version()).toBe(stored);
  }
});
