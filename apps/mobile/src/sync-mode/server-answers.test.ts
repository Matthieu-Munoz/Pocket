// What this phone does with the server's answers, on the server's own
// routes: sync turned off or not, another phone still on an older app, a
// session of another Pocket, and a stopped phone asked to add a device.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { otherPhone } from "@/test/other-phone";
import { createPhone, firstPhone } from "@/test/phone";
import { refusal, type Server, startServer } from "@/test/server";

let server: Server;
beforeAll(async () => {
  server = await startServer();
});
afterAll(() => server?.stop());

async function two() {
  const first = await firstPhone(server);
  const other = await otherPhone(server, first.account, first.key, first.words);
  return { ...first, other };
}

const modeAsks = () =>
  server.log.filter((line) => line.startsWith("pocketSyncMode"));

describe("turning sync off", () => {
  it.each([
    ["the other phone hasn't pulled everything", "homeNotCaughtUp"],
    ["the other phone was stopped", "homeStopped"],
  ])(
    "%s: refused, said, and this phone goes on syncing",
    async (_why, answer) => {
      const { app, other } = await two();
      if (answer === "homeNotCaughtUp") {
        await other.sync();
        other.offline();
        await app.add("Que l'autre n'a pas");
        expect((await app.sync()).state).toBe("idle");
      } else {
        await other.sync();
        await server.sql(
          `UPDATE devices SET stopped_at = now() WHERE id = '${other.deviceId}'`,
        );
      }
      expect(await app.mode.turnOffWith(other.deviceId)).toBe(answer);
      expect(await app.c.syncMode()).toBe("cloud");
      expect(await app.mode.followMode()).toBeNull();
      await app.add("Après");
      expect((await app.sync()).state).toBe("idle");
      expect(app.names()).toContain("Après");
      expect(await app.c.unsentCount()).toBe(0);
    },
  );

  it("this phone keeping it, with a change that can't be sent: nothing is asked", async () => {
    const { app } = await two();
    const me = await app.keys.keysApi.me();
    await app.add("À envoyer");
    server.log.length = 0;
    server.fault = (name) => (name === "syncPush" ? "cut" : null);
    expect(await app.mode.turnOffWith(me.deviceId as never)).toBe(
      "notCaughtUp",
    );
    server.fault = null;
    expect(modeAsks()).toEqual([]);
    expect(await app.c.syncMode()).toBe("cloud");
    expect(await app.c.unsentCount()).toBe(1);
    expect((await app.sync()).state).toBe("idle");
    expect(await app.mode.turnOffWith(me.deviceId as never)).toBe("done");
    expect((await app.mode.readMode()).screen).toBe("home");
  });

  it("a copy set aside with an unsent change doesn't hold it back", async () => {
    const { phone, app, other } = await two();
    app.c.setOnline(false);
    await app.add("Écrit ici");
    await other.turnOff();
    await other.turnOn();
    const again = await phone.launchApp();
    await again.c.open();
    await again.mode.followMode();
    await again.keys.unlockWithWords(other.words());
    expect((await again.sync()).state).toBe("idle");
    expect(await again.c.unsentCount()).toBe(1);
    const me = await again.keys.keysApi.me();
    expect(await again.mode.turnOffWith(me.deviceId as never)).toBe("done");
    expect(await again.c.unsentCount()).toBe(1);
  });

  it("refused by the server (a 403): back to syncing", async () => {
    const { app, other } = await two();
    await other.sync();
    server.fault = (name) =>
      name === "pocketSyncMode" ? refusal(403, "forbidden") : null;
    await expect(app.mode.turnOffWith(other.deviceId)).rejects.toMatchObject({
      status: 403,
    });
    server.fault = null;
    expect(await app.c.syncMode()).toBe("cloud");
    expect((await app.sync()).state).toBe("idle");
  });

  it.each([
    ["never asked", "cut", null],
    ["done, its answer lost", "lost", "/sync/elsewhere"],
  ] as const)(
    "the connection cut, %s: the next look settles it",
    async (_how, fault, route) => {
      const { phone, app, other } = await two();
      await other.sync();
      server.fault = (name) => (name === "pocketSyncMode" ? fault : null);
      await expect(app.mode.turnOffWith(other.deviceId)).rejects.toThrow();
      server.fault = null;
      const next = await phone.launchApp();
      await next.c.open();
      expect(await next.mode.followMode()).toBe(route);
      expect(next.names()).toEqual(["Livret"]);
      expect(await next.c.syncMode()).toBe(route ? "local" : "cloud");
      if (!route) expect((await next.sync()).state).toBe("idle");
    },
  );
});

describe("another phone still on the app before this one", () => {
  it("its changes come, its row this phone can't read stays aside, unanswered, until it updates", async () => {
    const { phone, app, other, account } = await two();
    await other.add("Vieille appli");
    await other.sync();
    // It has shown no key.
    await server.sql(
      `UPDATE devices SET key_verifier = NULL WHERE id = '${other.deviceId}'`,
    );
    const [row] = (await server.sql(
      `SELECT encode(slot, 'hex') AS slot FROM sync_records WHERE pocket_id = '${account.pocketId}' ORDER BY seq DESC LIMIT 1`,
    )) as { slot: string }[];
    const blobs = async () =>
      server.sql(
        `SELECT seq::text, md5(blob) AS blob FROM sync_records WHERE pocket_id = '${account.pocketId}' ORDER BY seq`,
      );
    expect((await app.sync()).state).toBe("idle");
    expect(app.names()).toEqual(["Livret", "Vieille appli"]);
    // A row nobody can read takes the place of one.
    await server.sql(
      `WITH next AS (
         UPDATE pockets SET last_seq = last_seq + 1 WHERE id = '${account.pocketId}' RETURNING last_seq
       ), noise AS (SELECT decode(repeat(md5('x'), 8), 'hex') AS blob)
       UPDATE sync_records SET blob = noise.blob, size = octet_length(noise.blob),
         hlc = (left(hlc, 13)::bigint + 1)::text || substr(hlc, 14), seq = next.last_seq
       FROM next, noise
       WHERE pocket_id = '${account.pocketId}' AND slot = decode('${row?.slot}', 'hex')`,
    );
    const before = await blobs();
    const launches = async () => {
      for (let launch = 0; launch < 3; launch++) {
        const next = await phone.launchApp();
        await next.c.open();
        expect(await next.keys.ensureClaimed()).toBe("held");
        await next.sync();
        expect(next.names()).toEqual(["Livret", "Vieille appli"]);
      }
    };
    await launches();
    expect(await blobs()).toEqual(before);
    // It has updated, and shows its key: this phone's version goes back.
    await other.claim();
    await launches();
    expect(await blobs()).not.toEqual(before);
  });

  it("a key change goes through all the same", async () => {
    const { app, other } = await two();
    await other.sync();
    await server.sql(
      `UPDATE devices SET key_verifier = NULL WHERE id = '${other.deviceId}'`,
    );
    await app.keys.rotateFromPhone(() => {});
    expect((await app.keys.currentKey())?.epoch).toBe(2);
    expect((await app.sync()).state).toBe("idle");
    expect(app.names()).toEqual(["Livret"]);
  });
});

it("a session of another Pocket: refused, nothing goes there, and nothing here moves", async () => {
  const { phone, app } = await firstPhone(server);
  app.c.setOnline(false);
  await app.add("Écrit ici");
  const stranger = await server.account();
  const theirs = createPhone(server, stranger);
  // Its session alone took this phone's place.
  for (const [key, value] of theirs.items) phone.items.set(key, value);
  const next = await phone.launchApp();
  await next.c.open();
  server.log.length = 0;
  await expect(next.keys.ensureClaimed()).rejects.toMatchObject({
    code: "wrong_pocket",
  });
  await next.sync();
  await expect(next.mode.followMode()).rejects.toThrow();
  await expect(next.mode.turnOffWith(stranger.userId)).rejects.toThrow();
  expect(server.log.filter((l) => / 20\d$/.test(l) && !/^me /.test(l))).toEqual(
    server.log.filter((l) => /^devicesRegister /.test(l)),
  );
  expect(next.names()).toEqual(["Livret", "Écrit ici"]);
  expect(await next.c.unsentCount()).toBe(1);
  expect(await next.c.syncMode()).toBe("cloud");
});

it("a stopped phone gives its key to nobody, opened late too", async () => {
  const { phone, app, other, account } = await two();
  await other.turnOff();
  await other.turnOn();
  const joining = createPhone(server, await server.session(account));
  const fresh = await joining.launchApp();
  await fresh.c.open();
  const { qr } = await fresh.keys.openPhonePairing();
  // Before it has read the mode, and once it has.
  await expect(app.keys.approveCode(qr)).rejects.toThrow();
  const late = await phone.launchApp();
  await late.c.open();
  await expect(late.keys.approveCode(qr)).rejects.toThrow();
  await late.mode.followMode();
  expect((await late.keys.approvalFacts()).stopped).toBe(true);
  await expect(late.keys.approveCode(qr)).rejects.toThrow();
  expect(server.log).not.toContain("pairingsApprove 200");
  expect(server.log.some((l) => l.startsWith("pairingsApprove"))).toBe(false);
});
