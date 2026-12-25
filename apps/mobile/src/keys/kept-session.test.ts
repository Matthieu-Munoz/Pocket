// A sign-out that didn't go through and was given up, then the phone used on:
// no launch and no sign-in takes the budget, its key or its words away. A
// removal that had begun ends at the next launch.
import { afterAll, beforeAll, expect, it } from "vitest";
import { DATA_KEY_ITEM } from "@/data/local-store/key-store";
import { REMOVED_PREF } from "@/data/local-store/sqlite-adapter";
import { type App, firstPhone } from "@/test/phone";
import { type Fault, refusal, type Server, startServer } from "@/test/server";
import { PHRASE_ITEM } from "./phrase-vault";

let server: Server;
beforeAll(async () => {
  server = await startServer();
});
afterAll(() => server?.stop());

const whole = async (app: App, names: string[]) => {
  expect((await app.c.open()).phase).toBe("ready");
  expect(app.names()).toEqual(names);
};

it.each<[string, () => Fault, boolean]>([
  ["offline", () => "cut", false],
  ["a busy server", () => refusal(503, "server"), false],
  ["an answer lost", () => "lost", true],
])(
  "%s: given up, the phone used on, then the session over: everything stays",
  async (_, fault, over) => {
    const { account, phone, app, words } = await firstPhone(server);
    server.fault = (name) => (name === "authLogoutAll" ? fault() : null);
    await expect(app.auth.signOut({ everywhere: true })).rejects.toThrow();
    server.fault = null;
    const key = (await app.keys.currentKey())?.dataKey;
    await app.add("Assurance");
    if (!over) {
      expect((await app.sync()).state).toBe("idle");
      await app.add("Vacances");
      await app.auth.signOut({ everywhere: true }).catch(() => {});
      // SUPPRIMER is asked for the edit not sent: nothing moved.
      await app.sync();
      server.fault = (name) =>
        name === "authSession" ? refusal(401, "unauthorized") : null;
    }
    const names = over
      ? ["Assurance", "Livret"]
      : ["Assurance", "Livret", "Vacances"];
    const later = await phone.launchApp();
    await whole(later, names);
    await later.auth.check();
    expect(later.auth.getState().status).toBe("expired");
    server.fault = null;

    // The next launches, and the person signed in again.
    const next = await phone.launchApp();
    await whole(next, names);
    const { token } = await server.session(account);
    phone.items.set("pocket.session-token", token);
    const again = await phone.launchApp();
    await whole(again, names);
    expect((await again.sync()).state).toBe("idle");
    expect((await again.keys.currentKey())?.dataKey).toEqual(key);
    expect((await again.keys.wordsShown(account.pocketId))?.words).toEqual(
      words,
    );
  },
);

it("a removal stopped once the budget had gone: its key goes at the next launch", async () => {
  const { phone, app } = await firstPhone(server);
  const before = phone.items.get(DATA_KEY_ITEM) ?? "";
  await app.auth.signOut();
  // As the app closed between the two leaves it.
  phone.items.set(DATA_KEY_ITEM, before);
  phone.raw
    .prepare("INSERT OR REPLACE INTO prefs (key, value) VALUES (?, '1')")
    .run(REMOVED_PREF);
  const next = await phone.launchApp();
  expect((await next.c.open()).phase).toBe("noKey");
  expect(phone.items.has(DATA_KEY_ITEM)).toBe(false);
});

it("a mark of a past removal beside a budget in use: the budget, its key and words stay, the mark goes", async () => {
  const { phone, app } = await firstPhone(server);
  await app.add("Assurance");
  const kept = [phone.items.get(DATA_KEY_ITEM), phone.items.get(PHRASE_ITEM)];
  phone.raw
    .prepare("INSERT OR REPLACE INTO prefs (key, value) VALUES (?, '1')")
    .run(REMOVED_PREF);
  const next = await phone.launchApp();
  await whole(next, ["Assurance", "Livret"]);
  expect([
    phone.items.get(DATA_KEY_ITEM),
    phone.items.get(PHRASE_ITEM),
  ]).toEqual(kept);
  const left = phone.raw
    .prepare("SELECT value FROM prefs WHERE key = ?")
    .all(REMOVED_PREF);
  expect(left).toEqual([]);
});
