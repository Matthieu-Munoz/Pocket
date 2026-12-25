// A key change on this phone against the server's own routes: a commit that
// doesn't get through is tried again and ends, and never sends this phone to
// pair again; a Pocket whose key isn't confirmed makes no new words.
import { afterAll, beforeAll, expect, it } from "vitest";
import { otherPhone } from "@/test/other-phone";
import { type App, firstPhone, type Phone } from "@/test/phone";
import { refusal, type Server, startServer } from "@/test/server";

let server: Server;
beforeAll(async () => {
  server = await startServer();
});
afterAll(() => server?.stop());

const commits = (name: string, body: string) =>
  name === "keysRotate" && body.includes('"commit"');

/** What a launch does with the saved change, as `useKeysRedirect`: whether the phone would pair, then the change itself. */
async function launched(phone: Phone) {
  const app = await phone.launchApp();
  await app.c.open();
  const saved = await app.keys.settleRotation();
  expect(await app.keys.phoneKeyIsStale()).toBe(false);
  return { app, saved };
}

async function ended(app: App) {
  expect(await app.keys.rotations.read()).toBeNull();
  expect((await app.sync()).state).toBe("idle");
  expect((await app.keys.currentKey())?.epoch).toBe(2);
  expect((await app.keys.keysApi.me()).pocket.keyEpoch).toBe(2);
  expect(app.names()).toEqual(["Livret"]);
  expect(await app.keys.phoneKeyIsStale()).toBe(false);
}

it.each([
  ["a 503", refusal(503, "unavailable")],
  ["a 429", refusal(429, "rate_limited")],
  ["no connection", "cut" as const],
  ["its answer lost", "lost" as const],
])("the commit met %s: kept, tried again, and it ends", async (_how, fault) => {
  const { phone, app } = await firstPhone(server);
  server.fault = (name, body) =>
    commits(name, body)
      ? fault instanceof Response
        ? fault.clone()
        : fault
      : null;
  await expect(app.keys.rotateFromPhone(() => {})).rejects.toThrow();
  // Meanwhile: this phone goes on with its key, at once and at a launch.
  expect(await app.keys.phoneKeyIsStale()).toBe(false);
  const { app: next, saved } = await launched(phone);
  expect(saved?.step).toBe("commit");
  if (fault !== "lost") {
    await next.add("Écrit entre-temps");
    expect((await next.sync()).state).toBe("idle");
    await expect(
      next.keys.rotateFromPhone(() => {}, { resume: true }),
    ).rejects.toThrow();
  }
  server.fault = null;
  await next.keys.rotateFromPhone(() => {}, { resume: true });
  if (fault !== "lost") {
    expect(next.names()).toEqual(["Livret", "Écrit entre-temps"]);
    expect((await next.keys.currentKey())?.epoch).toBe(2);
  } else await ended(next);
});

// Every kill point, each in one of the runs.
const RUNS = 4;
it.each(Array.from({ length: RUNS }, (_, run) => run))(
  "closed at any step of a key change (run %i of the steps): it ends at the next launch, the budget whole",
  async (run) => {
    for (let n = run; ; n += RUNS) {
      server.calm();
      const { phone, app } = await firstPhone(server);
      app.killIn(n);
      const done = await app.until(
        app.keys.rotateFromPhone(() => {}).then(() => "done"),
      );
      const { app: next, saved } = await launched(phone);
      if (saved) await next.keys.rotateFromPhone(() => {}, { resume: true });
      expect([n, next.names()]).toEqual([n, ["Livret"]]);
      expect((await next.sync()).state).toBe("idle");
      if (saved) await ended(next);
      if (done === "done") {
        expect(n).toBeGreaterThan(20);
        return;
      }
    }
  },
  120_000,
);

it("a Pocket whose key isn't confirmed: no words are made, and it says why", async () => {
  const { phone, app, account, key, words } = await firstPhone(server);
  await otherPhone(server, account, key, words);
  // As a Pocket from before keys were proven, its words changed elsewhere.
  await server.sql(
    `UPDATE pockets SET key_verifier = NULL WHERE id = '${account.pocketId}'`,
  );
  await app.keys.phraseVault.forget();
  await expect(app.keys.rotateFromPhone(() => {})).rejects.toMatchObject({
    code: "key_unconfirmed",
  });
  expect(await app.keys.wordsShown(account.pocketId)).toBeNull();
  expect(await app.keys.changeWaitsForWords()).toBe(false);
  expect((await app.sync()).state).toBe("idle");

  // Words made for it by an earlier build: the launch takes them back.
  const saved = await app.keys.rotations.read();
  if (!saved) throw new Error("not kept");
  await app.keys.rotations.save({ ...saved, newWords: words });
  const next = await phone.launchApp();
  await next.c.open();
  expect(await next.keys.changeWaitsForWords()).toBe(false);
  expect(await next.keys.wordsShown(account.pocketId)).toBeNull();
});
