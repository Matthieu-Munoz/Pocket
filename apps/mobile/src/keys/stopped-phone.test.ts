// A phone whose sync went off with another phone keeping the budget, once
// sync is back on: it joins again with the 12 words or an approved code, its
// old copy still here or deleted first, and takes the budget as it is now.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type OtherPhone, otherPhone } from "@/test/other-phone";
import { type App, firstPhone, type Phone } from "@/test/phone";
import { type Server, startServer } from "@/test/server";

let server: Server;
beforeAll(async () => {
  server = await startServer();
});
afterAll(() => server?.stop());

/** This phone synced, then stopped by the other one; an edit made here since is unsent. */
async function stopped(options: { over?: boolean; late?: boolean } = {}) {
  const { account, phone, app, key, words } = await firstPhone(server);
  const other = await otherPhone(server, account, key, words);
  await other.sync();
  app.c.setOnline(false);
  await app.add("Écrit ici");
  await other.turnOff();
  if (options.over) await other.startOver();
  await other.add("Ailleurs");
  await other.turnOn();
  const again = await phone.launchApp();
  await again.c.open();
  // Opened late: the launch's own read says it was stopped.
  if (!options.late) await again.mode.followMode();
  return { account, phone, app: again, other };
}

const byWords = async (app: App, other: OtherPhone) =>
  app.keys.unlockWithWords(other.words());
async function byCode(app: App, other: OtherPhone) {
  const pairing = await app.keys.openPhonePairing();
  await other.approve(pairing.qr);
  const answer = await app.keys.pollPhonePairing(pairing);
  if (answer.status !== "approved") throw new Error(answer.status);
  await app.keys.startWithHandover(answer.handover);
}

async function inBudget(
  phone: Phone,
  app: App,
  other: OtherPhone,
  names: string[],
) {
  expect((await app.sync()).state).toBe("idle");
  expect(app.names()).toEqual(names);
  expect(await app.mode.followMode()).toBeNull();
  const { deviceId } = await app.keys.keysApi.me();
  expect((await other.device(deviceId))?.stoppedAt ?? null).toBeNull();
  // What it writes from then on reaches the others.
  await app.add("Après");
  await app.sync();
  await other.sync();
  expect(other.names()).toEqual([...names, "Après"].sort());
  const next = await phone.launchApp();
  await next.c.open();
  expect(next.names()).toEqual([...names, "Après"].sort());
}

describe.each([
  ["the 12 words", byWords],
  ["an approved code", byCode],
])("joins again with %s", (_how, join) => {
  it("its old copy still here: kept aside with its unsent edit", async () => {
    const { phone, app, other } = await stopped();
    await join(app, other);
    expect(await app.c.unsentCount()).toBe(1);
    await inBudget(phone, app, other, ["Ailleurs", "Livret"]);
  });

  it("its old copy deleted first", async () => {
    const { phone, app, other } = await stopped();
    // Its edit counts, a copy set aside's too: SUPPRIMER first.
    await expect(app.mode.deleteThisPhoneData()).rejects.toMatchObject({
      deletion: { unsent: 1 },
    });
    expect(app.names()).toEqual(["Livret", "Écrit ici"]);
    // The word typed for a sheet that counted less: nothing goes.
    const now = await app.mode.deletionHere();
    await expect(
      app.mode.deleteThisPhoneData("SUPPRIMER", { ...now, unsent: 0 }),
    ).rejects.toMatchObject({ deletion: now });
    expect(await app.c.unsentCount()).toBe(1);
    await app.mode.deleteThisPhoneData("SUPPRIMER", now);
    await join(app, other);
    await inBudget(phone, app, other, ["Ailleurs", "Livret"]);
  });

  it("a budget started over there, under another key", async () => {
    const { phone, app, other } = await stopped({ over: true });
    await join(app, other);
    expect(await app.c.unsentCount()).toBe(1);
    await inBudget(phone, app, other, ["Ailleurs"]);
  });
});

it("a wrong key changes nothing: the phone stays stopped, its copy and its edit kept", async () => {
  const { app } = await stopped();
  const wrong = { dataKey: new Uint8Array(32).fill(7), epoch: 1 };
  await expect(app.keys.startWithHandover(wrong)).rejects.toMatchObject({
    name: "WrongKeyError",
  });
  expect(app.names()).toEqual(["Livret", "Écrit ici"]);
  expect(await app.c.unsentCount()).toBe(1);
  expect(await app.mode.followMode()).toBe("/sync/elsewhere");
  expect((await app.mode.readMode()).screen).toBe("stopped");
});

it("opened late, it says so once: nothing more is asked, its edit stays counted", async () => {
  const { app } = await stopped({ late: true });
  expect((await app.sync()).state).toBe("syncOff");
  expect(await app.mode.followMode()).toBe("/sync/elsewhere");
  expect(await app.mode.readMode()).toMatchObject({
    screen: "stopped",
    unsent: 1,
    stoppedFrom: "elsewhere",
  });
  const asked = server.log.length;
  await app.sync();
  expect(server.log.slice(asked)).toEqual([]);
});

// Every kill point, each in one of the runs.
const RUNS = 4;
describe.each([
  ["the 12 words, its old copy here", byWords, false],
  ["an approved code, its old copy deleted first", byCode, true],
])("stopped at any step while joining with %s", (_how, join, deleted) => {
  it.each(Array.from({ length: RUNS }, (_, run) => run))(
    "shows its own screen or the budget, and joins from there (run %i of the steps)",
    async (run) => {
      let { phone, app, other } = await stopped();
      for (let n = run; ; n += RUNS) {
        server.calm();
        const kept = await app.c.unsentCount();
        if (deleted) await app.mode.deleteThisPhoneData("SUPPRIMER");
        app.killIn(n);
        const done = await app.until(join(app, other).then(() => "done"));
        app = await phone.launchApp();
        const { phase } = await app.c.open();
        if (phase === "ready") {
          const route = await app.mode.followMode();
          await app.sync();
          const { screen } = await app.mode.readMode();
          // The old copy behind its screen, or the budget as it is now.
          if (route === null)
            expect([n, app.names()]).toEqual([n, ["Ailleurs", "Livret"]]);
          else expect([n, screen]).toEqual([n, "stopped"]);
        } else expect([n, phase]).toEqual([n, "noKey"]);
        if (!deleted) expect([n, await app.c.unsentCount()]).toEqual([n, kept]);
        if (done !== "done") {
          await join(app, other);
          expect((await app.sync()).state).toBe("idle");
          expect(app.names()).toEqual(["Ailleurs", "Livret"]);
        } else {
          expect(n).toBeGreaterThan(8);
          return;
        }
        if (!deleted) expect(await app.c.unsentCount()).toBe(kept);
        // Stopped again, with one more edit.
        app.c.setOnline(false);
        await app.add("Écrit ici");
        await other.turnOff();
        await other.turnOn();
        app = await phone.launchApp();
        await app.c.open();
        await app.mode.followMode();
      }
    },
    120_000,
  );
});
