// Pairing by QR code (local-first plan, Task R3): created by the new device,
// approved once by another, read once by its creator, then deleted; 5
// minutes. The payload is random bytes: the server never opens it.
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { BLOB_MAX_BYTES, type Id, PAIRING_TTL_MS } from "@pocket/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestAccount, type TestAccount } from "@/server/auth/testing";
import {
  approvePairing,
  createPairing,
  pollPairing,
} from "@/server/pairing/pairing";
import {
  addDevice,
  call,
  confirmKey,
  failure,
  ok,
  PROOF,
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
  phone: TestDevice;
  /** The new device, showing the QR code. */
  browser: TestDevice;
};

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

const create = (device: TestDevice) =>
  call("pairingsCreate", { headers: device.cookie });
const approve = (device: TestDevice, id: string, payload = randomB64(180)) =>
  call("pairingsApprove", { headers: device.bearer, id, body: { payload } });
const poll = (device: TestDevice, id: string) =>
  call("pairingsPoll", { headers: device.cookie, id });

async function pairingRows(id: string) {
  const rows = await t.db.execute<{ n: number }>(
    sql`select count(*)::int as n from pairings where id = ${id}`,
  );
  return rows[0]?.n;
}

describe("pairings", () => {
  it("is created by the new device, approved once, read once by it, then deleted", async () => {
    const w = await world();
    const before = Date.now();
    const created = ok("pairingsCreate", await create(w.browser));
    const expiresAt = Date.parse(created.expiresAt);
    expect(expiresAt - before).toBeGreaterThanOrEqual(PAIRING_TTL_MS - 1_000);
    expect(expiresAt - before).toBeLessThanOrEqual(PAIRING_TTL_MS + 1_000);

    expect(ok("pairingsPoll", await poll(w.browser, created.id))).toEqual({
      status: "waiting",
      expiresAt: created.expiresAt,
    });

    const payload = randomB64(180);
    expect(
      ok("pairingsApprove", await approve(w.phone, created.id, payload)),
    ).toEqual({
      ok: true,
    });
    // Once only.
    expect(failure(await approve(w.phone, created.id))).toBe("409 conflict");

    // Only the device that opened it reads it.
    expect(
      failure(
        await call("pairingsPoll", { headers: w.phone.bearer, id: created.id }),
      ),
    ).toBe("404 not_found");

    expect(ok("pairingsPoll", await poll(w.browser, created.id))).toEqual({
      status: "approved",
      payload,
    });
    expect(await pairingRows(created.id)).toBe(0);
    expect(failure(await poll(w.browser, created.id))).toBe("404 not_found");
  });

  it("expires after 5 minutes (clock injected)", async () => {
    const w = await world();
    const t0 = new Date("2026-01-13T10:00:00.000Z");
    const later = new Date(t0.getTime() + PAIRING_TTL_MS + 1);
    const db = t.db;
    const browser = { ...w.owner, ...w.browser };
    const phone = { ...w.owner, ...w.phone };

    const { id } = await createPairing(db, browser, t0);
    await expect(
      approvePairing(db, phone, id, randomB64(64), later),
    ).rejects.toMatchObject({ code: "not_found" });

    const approved = await createPairing(db, browser, t0);
    await approvePairing(db, phone, approved.id, randomB64(64), t0);
    await expect(
      pollPairing(db, browser, approved.id, later),
    ).rejects.toMatchObject({ code: "not_found" });
    expect(await pairingRows(approved.id)).toBe(0);
    expect(await pairingRows(id)).toBe(0);
  });

  it("keeps one open pairing per device: a new QR code replaces the last", async () => {
    const w = await world();
    const first = ok("pairingsCreate", await create(w.browser));
    const second = ok("pairingsCreate", await create(w.browser));
    expect(failure(await poll(w.browser, first.id))).toBe("404 not_found");
    expect(ok("pairingsPoll", await poll(w.browser, second.id)).status).toBe(
      "waiting",
    );
  });

  it("refuses approving one's own pairing, a payload over 64 KB, unknown ids", async () => {
    const w = await world();
    const { id } = ok("pairingsCreate", await create(w.browser));
    const self = await call("pairingsApprove", {
      headers: w.browser.cookie,
      id,
      body: { payload: randomB64(64) },
    });
    expect(failure(self)).toBe("403 forbidden");
    expect(
      failure(await approve(w.phone, id, randomB64(BLOB_MAX_BYTES + 1))),
    ).toBe("413 too_large");
    expect(ok("pairingsPoll", await poll(w.browser, id)).status).toBe(
      "waiting",
    );
    for (const unknown of ["nope", "0193a0b0-0000-7000-8000-000000000000"]) {
      expect(failure(await approve(w.phone, unknown))).toBe("404 not_found");
      expect(failure(await poll(w.browser, unknown))).toBe("404 not_found");
    }
  });

  it("needs Cloud Sync on", async () => {
    const w = await world();
    const { id } = ok("pairingsCreate", await create(w.browser));
    ok(
      "pocketSyncMode",
      await call("pocketSyncMode", {
        headers: w.phone.bearer,
        body: { mode: "local", homeDeviceId: w.phone.deviceId, proof: PROOF },
      }),
    );
    // Turning sync off deleted the open pairing.
    expect(failure(await poll(w.browser, id))).toBe("404 not_found");
    expect(failure(await create(w.browser))).toBe("409 sync_off");
    const rows = await t.db
      .select({ id: schema.pairings.id })
      .from(schema.pairings)
      .where(sql`${schema.pairings.pocketId} = ${w.owner.pocketId}`);
    expect(rows).toEqual([]);
  });
});
