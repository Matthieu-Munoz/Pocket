// The new words of a key change on a phone that holds none (it joined with a
// code), against the server's own routes: until the commit is through, every
// place that speaks of the words says which ones open the budget, and when
// nobody can say, that both sets are to keep.
import {
  base64urlToBytes,
  type CryptoProvider,
  dataKeyFromWords,
} from "@pocket/shared";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { otherPhone } from "@/test/other-phone";
import { type App, firstPhone } from "@/test/phone";
import { type Fault, refusal, type Server, startServer } from "@/test/server";

let server: Server;
beforeAll(async () => {
  server = await startServer();
});
afterAll(() => server?.stop());
beforeEach(() => {
  server.fault = null;
  server.calm();
});

const UNCHANGED =
  "Tes mots n’ont pas changé\u00a0: les anciens ouvrent toujours ton budget. Pocket réessaiera\u00a0: garde aussi les nouveaux.";
const UNSURE =
  "Pocket ne sait pas encore si tes mots ont changé. Garde les anciens et les nouveaux.";
const REPLACED = "Tes nouveaux mots remplacent les anciens.";
const NOT_REPLACED =
  "Ces mots ne remplacent pas les anciens\u00a0: un autre appareil change aussi la clé. Garde les anciens, et les mots que l’autre appareil te montre.";

/** A phone with the key and no words, and the other phone of the Pocket. */
async function joined() {
  const { account, phone, app, key, words } = await firstPhone(server);
  const other = await otherPhone(server, account, key, words);
  await other.sync();
  await app.keys.phraseVault.forget();
  return { account, phone, app, other, words };
}

/** _Il a été perdu ou volé_ up to the new words, shown and not noted. */
async function newWords(app: App, pocketId: never): Promise<string[]> {
  await expect(app.keys.rotateFromPhone(() => {})).rejects.toMatchObject({
    name: "WordsToNoteError",
  });
  const shown = await app.keys.wordsShown(pocketId);
  expect(shown).toMatchObject({ waiting: true, noted: false });
  return shown?.words ?? [];
}

/** Whether they open the server's envelope now. */
async function open(app: App, words: string[]): Promise<boolean> {
  const { envelope } = await app.keys.keysApi.keysEnvelopeGet();
  if (!envelope) throw new Error("no envelope");
  return dataKeyFromWords(
    app.keys.provider as CryptoProvider,
    words,
    base64urlToBytes(envelope.blob),
    envelope.epoch,
  ).then(
    () => true,
    () => false,
  );
}

const during =
  (phase: "begin" | "commit", how: Fault) =>
  (name: string, body: string): Fault =>
    name === "keysRotate" && body.includes(`"${phase}"`)
      ? how instanceof Response
        ? how.clone()
        : how
      : null;

it.each([
  ["begin", "a 503", refusal(503, "unavailable"), "unchanged"],
  ["begin", "no connection", "cut", "unchanged"],
  ["commit", "a 503", refusal(503, "unavailable"), "unsure"],
  ["commit", "no connection", "cut", "unsure"],
] as const)(
  "noted, and the %s meets %s: the words wait everywhere until it is through",
  async (phase, _how, how, waits) => {
    const { account, phone, app, other, words } = await joined();
    const { pocketId } = account;
    await app.keys.keysApi.devicesRevoke({ params: { id: other.deviceId } });
    const made = await newWords(app, pocketId as never);
    server.fault = during(phase, how);
    const said = waits === "unsure" ? UNSURE : UNCHANGED;
    expect(await app.keys.noteKeyChange(made)).toEqual({
      landed: false,
      note: said,
    });

    /** Réglages and /phrase, then the sign-out. */
    const waiting = async (at: App) => {
      await at.keys.resumePhoneWords();
      expect(await at.keys.wordsShown(pocketId)).toEqual({
        words: made,
        noted: true,
        waiting: true,
        waits,
      });
      expect(await at.signOutPlan()).toMatchObject({ waits });
      await expect(at.auth.signOut()).rejects.toMatchObject({
        name: "SignOutNeedsConfirmation",
        plan: { waits },
      });
      expect(await at.keys.currentKey()).not.toBeNull();
      expect(await open(at, words)).toBe(true);
    };
    await waiting(app);
    const next = await phone.launchApp();
    await next.c.open();
    await waiting(next);

    // The server answers again: the sign-out ends the change first.
    server.fault = null;
    const plan = await next.signOutPlan();
    expect(plan).not.toHaveProperty("waits");
    expect(plan).not.toHaveProperty("words");
    expect(next.keys.wordsNotice.get()).toBe(REPLACED);
    expect(await next.keys.wordsShown(pocketId)).toEqual({
      words: made,
      noted: true,
    });
    expect(await open(next, made)).toBe(true);
    await next.auth.signOut();
    expect(await next.keys.currentKey()).toBeNull();
  },
);

it("the sign-out's question open while the change ends by itself: SUPPRIMER typed for the older one removes nothing", async () => {
  const { account, app, other, words } = await joined();
  await app.keys.keysApi.devicesRevoke({ params: { id: other.deviceId } });
  const made = await newWords(app, account.pocketId as never);
  server.fault = () => "cut";
  expect((await app.keys.noteKeyChange(made)).landed).toBe(false);
  const shown = await app.signOutPlan(false);
  expect(shown).toMatchObject({ waits: "unchanged" });
  // The question listens to what it counts.
  const { localDataPort } = await import("@/data/auth");
  let told = 0;
  const stop = localDataPort().onMoved?.(() => told++);

  server.fault = null;
  await app.keys.rotateFromPhone(() => {}, { resume: true });
  stop?.();
  expect(told).toBeGreaterThan(0);
  expect(await open(app, words)).toBe(false);
  expect(await open(app, made)).toBe(true);
  const refused = await app.auth
    .signOut({ confirm: "SUPPRIMER", shown })
    .then(() => null)
    .catch((error) => error);
  expect(refused).toMatchObject({ name: "SignOutNeedsConfirmation" });
  expect(refused.plan).not.toHaveProperty("waits");
  expect(await app.keys.currentKey()).not.toBeNull();
  await app.auth.signOut({ shown: refused.plan });
  expect(await app.keys.currentKey()).toBeNull();
});

it("a commit nobody heard the answer of lands later: still not known after another try, then the new ones", async () => {
  const { account, app, words } = await joined();
  const made = await newWords(app, account.pocketId as never);
  let late: (() => Promise<unknown>) | null = null;
  const { fetch } = server;
  server.fetch = async (url, init) => {
    if (!late && String(init?.body ?? "").includes('"commit"')) {
      late = () => fetch(url, init);
      throw new TypeError("Network request failed");
    }
    return fetch(url, init);
  };
  try {
    expect((await app.keys.noteKeyChange(made)).note).toBe(UNSURE);
    // The same words, and the server doesn't even take the begin.
    server.fault = during("begin", refusal(503, "unavailable"));
    const again = app.keys.noteKeyChange(made);
    server.fault = (name) =>
      name === "syncPush" || name === "syncPull"
        ? refusal(503, "unavailable")
        : null;
    expect((await again).note).toBe(UNSURE);
    expect(await open(app, words)).toBe(true);
    server.fault = null;
    await (late as unknown as () => Promise<unknown>)();
    expect(await open(app, made)).toBe(true);
    expect((await app.keys.wordsShown(account.pocketId))?.waits).toBe("unsure");
    expect(await app.keys.noteKeyChange(made)).toEqual({
      landed: true,
      note: null,
    });
    expect((await app.keys.currentKey())?.epoch).toBe(2);
    expect(app.names()).toEqual(["Livret"]);
  } finally {
    server.fetch = fetch;
  }
});

it("printing the new words notes nothing", async () => {
  const { account, app } = await joined();
  await newWords(app, account.pocketId as never);
  await app.keys.printRecoveryKit();
  expect(await app.keys.wordsShown(account.pocketId)).toMatchObject({
    noted: false,
    waiting: true,
  });
});

it.each(["shown", "noted"])(
  "its words %s while another device changes the key first: the phone pairs, and its own words don't count",
  async (how) => {
    const { account, phone, app, other } = await joined();
    const { pocketId } = account;
    const made = await newWords(app, pocketId as never);
    if (how === "noted") {
      server.fault = during("begin", refusal(503, "unavailable"));
      await app.keys.noteKeyChange(made);
      server.fault = null;
    }
    await app.add("Écrit ici");
    await other.changeKey();

    let at = app;
    for (let launch = 0; launch < 3; launch++) {
      await at.sync();
      expect(await at.keys.phoneKeyIsStale()).toBe(true);
      expect(await at.keys.changeWaitsForWords()).toBe(false);
      expect(await at.keys.rotations.read()).toBeNull();
      const shown = await at.keys.wordsShown(pocketId);
      if (how === "shown") expect(shown).toBeNull();
      else expect(shown).toMatchObject({ words: made, doubted: true });
      if (launch === 0) expect(at.keys.wordsNotice.get()).toBe(NOT_REPLACED);
      expect(at.names()).toEqual(["Livret", "Écrit ici"]);
      at = await phone.launchApp();
      await at.c.open();
    }
    // Its key is kept: it may be asked for one day.
    expect(await at.keys.rotations.aside()).toHaveLength(1);

    // A pairing page left under the words' own hears of it.
    const { onJoinedWithWords } = await import("./joined");
    let told = 0;
    const leave = onJoinedWithWords(() => told++);
    await at.keys.unlockWithWords(other.words());
    leave();
    expect(told).toBe(1);
    expect((await at.sync()).state).toBe("idle");
    expect(await at.keys.settleRotation()).toBeNull();
    expect(await at.keys.changeWaitsForWords()).toBe(false);
    expect(await at.keys.wordsShown(pocketId)).toBeNull();
    expect(at.names()).toEqual(["Livret", "Écrit ici"]);
    await other.sync();
    expect(other.names()).toEqual(["Livret", "Écrit ici"]);
  },
);

it("noted once another device has changed the key: said at once", async () => {
  const { account, app, other } = await joined();
  const made = await newWords(app, account.pocketId as never);
  await other.changeKey();
  expect(await app.keys.noteKeyChange(made)).toEqual({
    landed: false,
    note: null,
  });
  expect(app.keys.wordsNotice.get()).toBe(NOT_REPLACED);
  expect(await app.keys.phoneKeyIsStale()).toBe(true);
});

it.each(["commit", "upload"] as const)(
  "its own change that landed unheard, saved at %s: recognised, and it ends",
  async (step) => {
    const { account, phone, app } = await joined();
    const made = await newWords(app, account.pocketId as never);
    server.fault = during("commit", "lost");
    expect((await app.keys.noteKeyChange(made)).note).toBe(UNSURE);
    server.fault = null;
    const saved = await app.keys.rotations.read();
    if (!saved) throw new Error("not kept");
    await app.keys.rotations.save({ ...saved, step });
    const next = await phone.launchApp();
    await next.c.open();
    expect(await next.keys.phoneKeyIsStale()).toBe(false);
    expect((await next.keys.settleRotation())?.step).toBe("commit");
    await next.keys.rotateFromPhone(() => {}, { resume: true });
    expect(next.keys.wordsNotice.get()).toBe(REPLACED);
    expect((await next.keys.currentKey())?.epoch).toBe(2);
    expect((await next.sync()).state).toBe("idle");
    expect(await open(next, made)).toBe(true);
    expect(await next.keys.wordsShown(account.pocketId)).toEqual({
      words: made,
      noted: true,
    });
  },
);

// Every kill point of _C’est noté_, each in one of the runs.
const RUNS = 3;
it.each(Array.from({ length: RUNS }, (_, run) => run))(
  "closed at any step after _C’est noté_ (run %i of the steps): what is said matches the envelope, then the new words are in place",
  async (run) => {
    let waited = 0;
    for (let n = run; ; n += RUNS) {
      server.calm();
      const { account, phone, app, words } = await joined();
      const { pocketId } = account;
      const made = await newWords(app, pocketId as never);
      app.killIn(n);
      const done = await app.until(app.keys.noteKeyChange(made));
      const next = await phone.launchApp();
      await next.c.open();
      // Before anything is asked: what Réglages, /phrase and a sign-out say.
      const shown = await next.keys.wordsShown(pocketId);
      const [old, now] = [await open(next, words), await open(next, made)];
      expect([n, shown?.words]).toEqual([n, made]);
      if (shown?.waits === undefined)
        expect([n, shown?.noted ? now : old]).toEqual([n, true]);
      if (shown?.waits === "unchanged")
        expect([n, old, now]).toEqual([n, true, false]);
      if (shown?.waits) waited++;
      expect([n, await next.keys.wordsWait()]).toEqual([
        n,
        shown?.waits ?? null,
      ]);

      if (shown?.noted === false) await next.keys.noteWords(pocketId);
      if (await next.keys.settleRotation())
        await next.keys.rotateFromPhone(() => {}, { resume: true });
      expect([n, await open(next, made)]).toEqual([n, true]);
      expect(await next.keys.wordsShown(pocketId)).toEqual({
        words: made,
        noted: true,
      });
      expect((await next.sync()).state).toBe("idle");
      expect(next.names()).toEqual(["Livret"]);
      if (done !== "killed") {
        expect(done).toEqual({ landed: true, note: null });
        expect(waited).toBeGreaterThan(3);
        return;
      }
    }
  },
  120_000,
);
