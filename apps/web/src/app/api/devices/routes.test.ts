// Devices, me and the data home (local-first plan, Task R1), called through
// their route modules: statuses and bodies that parse with the contract.
import { randomBytes } from "node:crypto";
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import type { Id } from "@pocket/shared";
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

    expect(failure(await call("me", { headers: w.pixel6.bearer }))).toBe(
      "401 unauthorized",
    );
    const sessions = await t.db.execute<{ n: number }>(
      sql`select count(*)::int as n from sessions where device_id = ${w.pixel6.deviceId}`,
    );
    expect(sessions[0]?.n).toBe(0);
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
