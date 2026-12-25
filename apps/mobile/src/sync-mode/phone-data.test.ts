// This phone's budget coming and going against the server's own routes, the
// app closed at any step: it starts over, deletes what is here, restores a
// file or joins, and the next launch shows its budget, the screen that says
// why it isn't there, or the way to go on. Never an empty budget as if it
// were the person's.
import type { LocalRecord } from "@pocket/shared";
import { RECORD_KINDS } from "@pocket/shared";
import { afterAll, beforeAll, expect, it } from "vitest";
import { buildBackup } from "@/safety/backup-save";
import { otherPhone } from "@/test/other-phone";
import { type App, createPhone, firstPhone } from "@/test/phone";
import { type Server, startServer } from "@/test/server";

let server: Server;
beforeAll(async () => {
  server = await startServer();
});
afterAll(() => server?.stop());

/** Closed before and after each thing `work` writes or sends, until a run ends. */
async function everyStep(
  once: (n: number) => Promise<{ app: App; work: () => Promise<unknown> }>,
  then: (n: number, done: boolean) => Promise<void>,
  atLeast: number,
) {
  for (let n = 0; ; n++) {
    server.calm();
    const { app, work } = await once(n);
    app.killIn(n);
    const done =
      (await app.until(work().then(() => "done" as const))) === "done";
    await then(n, done);
    if (done) {
      expect(n).toBeGreaterThan(atLeast);
      return;
    }
  }
}

async function reopened(phone: ReturnType<typeof createPhone>) {
  const app = await phone.launchApp();
  const { phase } = await app.c.open();
  return { app, phase };
}

it("starting over here: the empty budget only once it is this Pocket's", async () => {
  let phone: ReturnType<typeof createPhone>;
  await everyStep(
    async () => {
      const first = await firstPhone(server);
      phone = first.phone;
      const other = await otherPhone(
        server,
        first.account,
        first.key,
        first.words,
      );
      await other.turnOff();
      await first.app.mode.followMode();
      await first.app.mode.deleteThisPhoneData("SUPPRIMER");
      return { app: first.app, work: () => first.app.mode.startFreshHere() };
    },
    async (n, done) => {
      const { app, phase } = await reopened(phone);
      if (phase === "noKey") {
        expect([n, done]).toEqual([n, false]);
        await app.mode.startFreshHere();
      } else expect([n, phase]).toEqual([n, "ready"]);
      expect(await app.mode.followMode()).toBeNull();
      expect((await app.mode.readMode()).screen).toBe("home");
      expect(app.names()).toEqual([]);
      await app.add("Neuf");
      expect((await app.sync()).state).toBe("local");
      const next = await reopened(phone);
      expect(next.app.names()).toEqual(["Neuf"]);
    },
    6,
  );
}, 300_000);

it("deleting this phone's data: all of it here, or none", async () => {
  let phone: ReturnType<typeof createPhone>;
  await everyStep(
    async () => {
      const first = await firstPhone(server);
      phone = first.phone;
      return {
        app: first.app,
        work: () => first.app.mode.deleteThisPhoneData(),
      };
    },
    async (n, done) => {
      const { app, phase } = await reopened(phone);
      if (phase === "ready") {
        expect([n, done, app.names()]).toEqual([n, false, ["Livret"]]);
      } else {
        expect([n, phase]).toEqual([n, "noKey"]);
        expect(await app.keys.currentKey()).toBeNull();
        expect(await app.c.unsentCount()).toBe(0);
      }
    },
    2,
  );
}, 300_000);

it("signing out: signed in with the budget, or signed out with nothing", async () => {
  let phone: ReturnType<typeof createPhone>;
  await everyStep(
    async () => {
      const first = await firstPhone(server);
      phone = first.phone;
      await first.app.auth.restore();
      return { app: first.app, work: () => first.app.auth.signOut() };
    },
    async (n, done) => {
      const { app, phase } = await reopened(phone);
      await app.auth.restore();
      const { status } = app.auth.getState();
      if (phase === "ready") {
        expect([n, app.names(), status]).toEqual([n, ["Livret"], "signedIn"]);
        return;
      }
      expect([n, phase]).toEqual([n, "noKey"]);
      if (status === "signedOut")
        expect(phone.items.has("pocket.session-token")).toBe(false);
      // The budget went, the session not yet: signing out again ends it.
      else await app.auth.signOut();
      expect(app.auth.getState().status).toBe("signedOut");
      if (done) expect(phone.items.has("pocket.session-user")).toBe(false);
    },
    6,
  );
}, 300_000);

it("restoring a file: the budget, or the restore again", async () => {
  let phone: ReturnType<typeof createPhone>;
  let file: Uint8Array;
  let kept: string[];
  await everyStep(
    async () => {
      const first = await firstPhone(server);
      phone = first.phone;
      kept = first.words;
      const store = first.app.store();
      file = (
        await buildBackup({
          provider: first.app.keys.provider,
          key: first.app.keys.currentKey,
          open: () => ({
            epoch: store.meta.epoch,
            records: RECORD_KINDS.flatMap((kind) =>
              store.state.records(kind),
            ) as LocalRecord[],
            quarantined: store.quarantined(),
            quarantineCount: store.quarantineCount,
          }),
          words: async () => ({ words: kept, noted: true }),
          syncMode: async () => "cloud",
          keepNewWords: async () => {},
        })
      ).bytes;
      const other = await otherPhone(
        server,
        first.account,
        first.key,
        first.words,
      );
      await other.turnOff();
      await first.app.mode.followMode();
      await first.app.mode.deleteThisPhoneData("SUPPRIMER");
      return {
        app: first.app,
        work: () => first.app.safety.restoreFromFile(file, kept, () => {}),
      };
    },
    async (n, done) => {
      const { app, phase } = await reopened(phone);
      if (phase === "noKey") {
        expect([n, done]).toEqual([n, false]);
        await app.safety.restoreFromFile(file, kept, () => {});
      } else if (app.names().length === 0) {
        // Offline too: this phone knows by itself.
        server.fault = () => "cut";
        expect([n, await app.mode.followMode()]).toEqual([n, "/restore"]);
        server.fault = null;
        await app.safety.restoreFromFile(file, kept, () => {});
      }
      expect([n, app.names()]).toEqual([n, ["Livret"]]);
      expect(await app.mode.followMode()).toBeNull();
      expect((await app.mode.readMode()).screen).toBe("home");
    },
    8,
  );
}, 300_000);

it("a new phone joining by a code: the whole budget, or the code again", async () => {
  const first = await firstPhone(server);
  const other = await otherPhone(server, first.account, first.key, first.words);
  let phone: ReturnType<typeof createPhone>;
  const join = async (app: App) => {
    const pairing = await app.keys.openPhonePairing();
    await other.approve(pairing.qr);
    const answer = await app.keys.pollPhonePairing(pairing);
    if (answer.status !== "approved") throw new Error(answer.status);
    await app.keys.startWithHandover(answer.handover);
  };
  await everyStep(
    async () => {
      phone = createPhone(server, await server.session(first.account));
      const app = await phone.launchApp();
      await app.c.open();
      return { app, work: () => join(app) };
    },
    async (n, done) => {
      const { app, phase } = await reopened(phone);
      if (phase === "noKey") {
        expect([n, done]).toEqual([n, false]);
        await join(app);
      }
      expect(await app.mode.followMode()).toBeNull();
      expect((await app.sync()).state).toBe("idle");
      expect([n, app.names()]).toEqual([n, ["Livret"]]);
      const me = await app.keys.keysApi.me();
      // The account's device limit: this one leaves before the next.
      await other.api.devicesRevoke({ params: { id: me.deviceId ?? "" } });
    },
    10,
  );
}, 300_000);
