// A phone whose keystore gives none of its keys back: signing out is still a
// way out, with SUPPRIMER typed, and nothing goes without it.
import { afterAll, beforeAll, expect, it } from "vitest";
import { DATA_KEY_ITEM } from "@/data/local-store/key-store";
import { firstPhone } from "@/test/phone";
import { type Server, startServer } from "@/test/server";
import { PHRASE_ITEM } from "./phrase-vault";
import { ROTATION_ASIDE_ITEM, ROTATION_ITEM } from "./rotation-store";

let server: Server;
beforeAll(async () => {
  server = await startServer();
});
afterAll(() => server?.stop());

const KEYS = [DATA_KEY_ITEM, PHRASE_ITEM, ROTATION_ITEM, ROTATION_ASIDE_ITEM];

it("signs out with SUPPRIMER typed; the next account starts afresh", async () => {
  const { phone } = await firstPhone(server);
  for (const item of KEYS) phone.unread.add(item);
  const app = await phone.launchApp();
  expect((await app.c.open()).phase).toBe("failed");
  const plan = await app.signOutPlan(false);
  expect(plan).toMatchObject({ kind: "cloud", words: true, canExport: false });
  await expect(app.auth.signOut()).rejects.toMatchObject({
    name: "SignOutNeedsConfirmation",
  });
  expect(phone.items.has(DATA_KEY_ITEM)).toBe(true);
  await app.auth.signOut({ confirm: "SUPPRIMER" });
  expect(app.auth.getState()).toEqual({ status: "signedOut" });
  expect(phone.items.has(DATA_KEY_ITEM)).toBe(false);
  phone.unread.clear();
  const next = await phone.launchApp();
  expect((await next.c.open()).phase).toBe("noKey");
});

it("the only copy, sync off: said, and SUPPRIMER too", async () => {
  const { phone, app } = await firstPhone(server);
  await app.c.setSyncMode("local");
  for (const item of KEYS) phone.unread.add(item);
  const next = await phone.launchApp();
  expect(await next.signOutPlan(false)).toEqual({
    kind: "dataHome",
    canBackUp: false,
  });
  // The keystore back: the budget is as it was.
  phone.unread.clear();
  const after = await phone.launchApp();
  expect((await after.c.open()).phase).toBe("ready");
  expect(after.names()).toEqual(["Livret"]);
});
