// scripts/confirm-key.ts: what the operator reads, and what `set` changes.
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import type { Id } from "@pocket/shared";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createTestAccount } from "@/server/auth/testing";
import { addDevice, verifier } from "@/server/relay/testing";
import { shownLabel } from "./confirm-key";

const web = fileURLToPath(new URL("../../../", import.meta.url));
let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});

async function run(...args: string[]) {
  const done = await promisify(execFile)(
    process.execPath,
    ["scripts/confirm-key.ts", ...args],
    { cwd: web, env: { ...process.env, DATABASE_URL: t.url } },
  ).then(
    (out) => ({ code: 0, ...out }),
    (error: { code: number; stdout: string; stderr: string }) => error,
  );
  return { code: done.code, text: done.stdout + done.stderr };
}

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
  const key = new Uint8Array(
    Buffer.from(verifier("A".repeat(43)), "base64url"),
  );
  const hex = Buffer.from(key).toString("hex");
  await t.db
    .update(schema.devices)
    .set({ keyVerifier: key })
    .where(sql`${schema.devices.id} = ${phone}`);

  const all = await run("list", "all-unconfirmed");
  expect(all.code).toBe(0);
  expect(all.text).toContain(owner.pocketId);
  expect(all.text).toContain(other.pocketId);
  const { text } = await run("list", owner.pocketId);
  expect(text).toContain(
    `${phone}  android  live  key ${hex.slice(0, 8)}  rows 0`,
  );
  expect(text).toContain(`${silent.deviceId}  web  live  key none`);
  expect(text).toContain("a name proves nothing");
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
    "already confirmed",
  );
  expect((await run("list", "all-unconfirmed")).text).not.toContain(
    owner.pocketId,
  );
}, 60_000);

it("keeps French names readable", () => {
  expect(shownLabel("Téléphone d’Élise")).toBe('"Téléphone d’Élise"');
});
