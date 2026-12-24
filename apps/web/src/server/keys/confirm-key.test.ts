// scripts/confirm-key.ts: what the operator reads, and what `set` changes.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import type { Id } from "@pocket/shared";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestAccount, type TestAccount } from "@/server/auth/testing";
import {
  addDevice,
  call,
  confirmKey,
  failure,
  ok,
  verifier,
} from "@/server/relay/testing";
import { shownLabel } from "./confirm-key";

const web = fileURLToPath(new URL("../../../", import.meta.url));
let t: TestDb;
vi.mock("@/server/db", () => ({ getDb: () => t.db }));
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});

/** The script with `args`, and what the operator types. */
async function runTyping(typed: string, ...args: string[]) {
  const child = spawn(process.execPath, ["scripts/confirm-key.ts", ...args], {
    cwd: web,
    env: { ...process.env, DATABASE_URL: t.url },
  });
  let text = "";
  child.stdout.on("data", (chunk) => {
    text += chunk;
  });
  child.stderr.on("data", (chunk) => {
    text += chunk;
  });
  child.stdin.on("error", () => {});
  child.stdin.end(typed);
  const code = await new Promise((resolve) => child.on("close", resolve));
  return { code, text };
}
const run = (...args: string[]) => runTyping("", ...args);

const keyBytes = (proof: string) =>
  new Uint8Array(Buffer.from(verifier(proof), "base64url"));

it("lists the claims, sets the chosen one once, and refuses anything else", async () => {
  const owner = await createTestAccount(t.db, {
    client: "mobile",
    device: { platform: "android", label: "Pixel 8" },
  });
  const phone = owner.deviceId as Id;
  const silent = await addDevice(t.db, owner, "web", "Fire\u001b[2Kfox\u202e");
  const other = await createTestAccount(t.db, {
    device: { platform: "web", label: "Chrome" },
  });
  const key = keyBytes("A".repeat(43));
  const hex = Buffer.from(key).toString("hex");
  await t.db
    .update(schema.devices)
    .set({ keyVerifier: key })
    .where(sql`${schema.devices.id} = ${phone}`);
  await t.db.insert(schema.keyEnvelopes).values({
    pocketId: owner.pocketId,
    kind: "recovery",
    epoch: 1,
    blob: new Uint8Array(72),
    createdAt: new Date("2026-12-14T08:00:00Z"),
    writtenBy: phone,
  });

  const all = await run("list", "all-unconfirmed");
  expect(all.code).toBe(0);
  expect(all.text).toContain(owner.pocketId);
  expect(all.text).toContain(other.pocketId);
  const { text } = await run("list", owner.pocketId);
  expect(text).toContain(
    `${phone}  android  live  key ${hex.slice(0, 8)}  rows 0`,
  );
  expect(text).toContain(`${silent.deviceId}  web  live  key none`);
  expect(text).toContain(
    `recovery envelope written by ${phone} on 2026-12-14T08:00:00.000Z`,
  );
  expect(text).toContain("None of this proves whose a device is");
  // The rest of the claim, the control characters and the owner aren't shown.
  expect(text).not.toContain(hex.slice(0, 9));
  expect(text).not.toContain("\u001b");
  expect(text).not.toContain("\u202e");
  expect(text).not.toContain(owner.email);
  expect(text).not.toContain(other.pocketId);

  const keyNow = async () => {
    const [row] = await t.db
      .select({ key: schema.pockets.keyVerifier })
      .from(schema.pockets)
      .where(sql`${schema.pockets.id} = ${owner.pocketId}`);
    return row?.key && Buffer.from(row.key).toString("hex");
  };
  for (const [device, reason] of [
    [silent.deviceId, "claimed no key"],
    [other.deviceId as Id, "no such device"],
  ] as const) {
    const refused = await run("set", owner.pocketId, device);
    expect(refused.code).toBe(1);
    expect(refused.text).toContain(reason);
  }
  expect((await run("set", owner.pocketId)).code).toBe(2);
  expect(await keyNow()).toBeNull();
  expect((await run("set", owner.pocketId, phone)).code).toBe(0);
  expect(await keyNow()).toBe(hex);
  expect((await run("set", owner.pocketId, phone)).text).toContain(
    "already confirmed: use replace",
  );
  expect((await run("list", "all-unconfirmed")).text).not.toContain(
    owner.pocketId,
  );
}, 300_000);

it("asks to type a claim that isn't the envelope writer's, and replaces a key only so", async () => {
  const owner = await createTestAccount(t.db, {
    client: "mobile",
    device: { platform: "android", label: "Pixel 8" },
  });
  const phone = owner.deviceId as Id;
  const { deviceId: tablet } = await addDevice(t.db, owner, "android", "Tab");
  const keys = {
    phone: keyBytes("A".repeat(43)),
    tablet: keyBytes(`${"B".repeat(42)}A`),
  };
  const start = (key: Uint8Array) =>
    Buffer.from(key).toString("hex").slice(0, 8);
  const claims = [
    [phone, keys.phone],
    [tablet, keys.tablet],
  ] as const;
  for (const [id, keyVerifier] of claims) {
    await t.db
      .update(schema.devices)
      .set({ keyVerifier })
      .where(sql`${schema.devices.id} = ${id}`);
  }
  await t.db.insert(schema.keyEnvelopes).values({
    pocketId: owner.pocketId,
    kind: "recovery",
    epoch: 1,
    blob: new Uint8Array(72),
    writtenBy: phone,
  });
  const pocket = async () => {
    const [row] = await t.db
      .select()
      .from(schema.pockets)
      .where(sql`${schema.pockets.id} = ${owner.pocketId}`);
    return {
      key: row?.keyVerifier ? start(row.keyVerifier) : null,
      epoch: row?.keyEpoch,
    };
  };
  expect((await run("replace", owner.pocketId, phone)).text).toContain(
    "not confirmed yet: use set",
  );
  for (const typed of ["", "yes\n", `${start(keys.phone)}\n`]) {
    const refused = await runTyping(typed, "set", owner.pocketId, tablet);
    expect(refused.code).toBe(1);
    expect(refused.text).toContain("isn't the key claimed by the device");
  }
  expect(await pocket()).toEqual({ key: null, epoch: 1 });
  const set = await runTyping(
    `${start(keys.tablet)}\n`,
    "set",
    owner.pocketId,
    tablet,
  );
  expect(set.code).toBe(0);
  expect(await pocket()).toEqual({ key: start(keys.tablet), epoch: 1 });

  // The wrong one: put right, asked for every time.
  expect((await run("replace", owner.pocketId, phone)).code).toBe(1);
  const right = () =>
    runTyping(`${start(keys.phone)}\n`, "replace", owner.pocketId, phone);
  expect((await right()).code).toBe(0);
  // The server copy is of this epoch: it stays.
  expect(await pocket()).toEqual({ key: start(keys.phone), epoch: 1 });
  expect((await right()).text).toContain("already the Pocket's");

  // Nothing stored: the other key gets a number of its own, and the phone
  // that had the replaced one as the home has no way back to it.
  await t.db
    .delete(schema.keyEnvelopes)
    .where(sql`${schema.keyEnvelopes.pocketId} = ${owner.pocketId}`);
  await t.db
    .update(schema.devices)
    .set({ homeKeyVerifier: keys.phone, homeKeyEpoch: 1 })
    .where(sql`${schema.devices.id} = ${phone}`);
  await t.db
    .update(schema.devices)
    .set({ stoppedAt: new Date() })
    .where(sql`${schema.devices.id} = ${tablet}`);
  const back = await runTyping(
    `${start(keys.tablet)}\n`,
    "replace",
    owner.pocketId,
    tablet,
  );
  expect(back.code).toBe(0);
  expect(await pocket()).toEqual({ key: start(keys.tablet), epoch: 2 });
  const rows = await t.db
    .select()
    .from(schema.devices)
    .where(sql`${schema.devices.pocketId} = ${owner.pocketId}`);
  expect(rows.map((d) => [d.homeKeyVerifier, d.stoppedAt])).toEqual([
    [null, null],
    [null, null],
  ]);
  await t.db
    .update(schema.pockets)
    .set({ syncMode: "local", homeDeviceId: tablet })
    .where(sql`${schema.pockets.id} = ${owner.pocketId}`);
  expect((await run("replace", owner.pocketId, phone)).text).toContain(
    "sync is off: use way-back",
  );
}, 300_000);

describe("way-back", () => {
  const K = {
    phone: "A".repeat(43),
    middle: `${"B".repeat(42)}A`,
    now: `${"C".repeat(42)}A`,
  };
  const start = (proof: string) =>
    Buffer.from(keyBytes(proof)).toString("hex").slice(0, 8);
  const post = (
    route: "pocketSyncMode" | "pocketHome" | "devicesKey",
    device: { bearer: Record<string, string> },
    body: object,
  ) => call(route, { headers: device.bearer, body });

  /** The phone's budget, then the tablet's, which the Pocket has now; the phone was removed and signed in again. */
  async function removedAndBack(mode: "cloud" | "local") {
    const owner = await createTestAccount(t.db, {
      client: "mobile",
      device: { platform: "android", label: "Tab" },
    });
    const tablet = { deviceId: owner.deviceId as Id, bearer: owner.bearer };
    const old = await addDevice(t.db, owner, "android", "Pixel 8");
    await confirmKey(t.db, owner.pocketId, K.phone);
    ok(
      "pocketSyncMode",
      await post("pocketSyncMode", old, {
        mode: "local",
        homeDeviceId: old.deviceId,
        proof: K.phone,
      }),
    );
    ok("pocketHome", await post("pocketHome", tablet, { proof: K.now }));
    if (mode === "cloud") {
      ok(
        "pocketSyncMode",
        await post("pocketSyncMode", tablet, { mode, proof: K.now }),
      );
    }
    ok(
      "devicesRevoke",
      await call("devicesRevoke", {
        headers: tablet.bearer,
        id: old.deviceId,
      }),
    );
    const phone = await addDevice(t.db, owner, "android", "Pixel 8");
    // The app shows the key it holds: refused, and noted.
    expect(
      failure(await post("devicesKey", phone, { proof: K.phone, epoch: 1 })),
    ).toBe("409 epoch_stale");
    return { pocketId: owner.pocketId, tablet, phone };
  }
  const pocketOf = async (pocketId: Id) => {
    const [row] = await t.db
      .select()
      .from(schema.pockets)
      .where(sql`${schema.pockets.id} = ${pocketId}`);
    return row;
  };
  /** « Garder les données de cet appareil », as the app sends it (sync-mode/flows.ts). */
  const keepThisPhone = (
    mode: "cloud" | "local",
    phone: { deviceId: Id; bearer: Record<string, string> },
  ) =>
    mode === "local"
      ? post("pocketHome", phone, { proof: K.phone })
      : post("pocketSyncMode", phone, {
          mode: "local",
          homeDeviceId: phone.deviceId,
          proof: K.phone,
        });

  it.each(["cloud", "local"] as const)(
    "with sync %s, changes nothing until the owner keeps that phone's data",
    async (mode) => {
      const { pocketId, tablet, phone } = await removedAndBack(mode);
      const before = await pocketOf(pocketId);
      if (mode === "cloud") {
        expect(failure(await keepThisPhone(mode, phone))).toBe(
          "403 key_refused",
        );
      }
      const typed = `${start(K.phone)}\n`;
      const command = ["way-back", pocketId, phone.deviceId] as const;
      expect((await run(...command)).code).toBe(1);
      const given = await runTyping(typed, ...command);
      expect(given.text).toContain("Nothing changes until its owner chooses");
      expect(given.code).toBe(0);
      expect(await pocketOf(pocketId)).toEqual(before);
      expect((await run("list", pocketId)).text).toContain(
        `home key ${start(K.phone)} since epoch 0`,
      );

      const kept = await keepThisPhone(mode, phone);
      const info = ok(mode === "local" ? "pocketHome" : "pocketSyncMode", kept);
      expect(info).toMatchObject({ syncMode: "local", keyEpoch: 3 });
      expect(info.homeDevice?.id).toBe(phone.deviceId);
      ok(
        "pocketSyncMode",
        await post("pocketSyncMode", phone, { mode: "cloud", proof: K.phone }),
      );
      // The tablet's budget came after: it can't take its place again.
      expect(
        failure(
          await post("pocketSyncMode", tablet, {
            mode: "local",
            homeDeviceId: tablet.deviceId,
            proof: K.now,
          }),
        ),
      ).toBe("403 key_refused");
    },
    300_000,
  );

  it("is for a live Android device with a claim of its own", async () => {
    const { pocketId, tablet, phone } = await removedAndBack("cloud");
    const owner = await pocketOf(pocketId);
    const [user] = await t.db
      .select({ userId: schema.devices.userId })
      .from(schema.devices)
      .where(sql`${schema.devices.id} = ${phone.deviceId}`);
    const browser = await addDevice(
      t.db,
      { pocketId, userId: user?.userId } as TestAccount,
      "web",
      "Firefox",
    );
    const silent = await addDevice(
      t.db,
      { pocketId, userId: user?.userId } as TestAccount,
      "android",
      "Pixel 4",
    );
    for (const [device, reason] of [
      [browser.deviceId, "only an Android device"],
      [silent.deviceId, "claimed no key"],
      [tablet.deviceId, "already the Pocket's"],
    ] as const) {
      const refused = await run("way-back", pocketId, device);
      expect(refused.code).toBe(1);
      expect(refused.text).toContain(reason);
    }
    expect(await pocketOf(pocketId)).toEqual(owner);
  }, 300_000);
});

it("keeps French names readable", () => {
  expect(shownLabel("Téléphone d’Élise")).toBe('"Téléphone d’Élise"');
});
