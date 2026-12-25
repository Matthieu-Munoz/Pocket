// _Changer mes mots_ against the server's own routes, the app closed at any
// step: the words kept as the Pocket's always open its envelope, and the new
// ones take their place only after _C’est noté_.
import {
  base64urlToBytes,
  type CryptoProvider,
  dataKeyFromWords,
} from "@pocket/shared";
import { afterAll, beforeAll, expect, it } from "vitest";
import { type App, firstPhone } from "@/test/phone";
import { type Server, startServer } from "@/test/server";

let server: Server;
beforeAll(async () => {
  server = await startServer();
});
afterAll(() => server?.stop());

async function kept(app: App) {
  const key = await app.keys.currentKey();
  if (!key) throw new Error("no key");
  const words = (await app.keys.phraseVault.read(key.pocketId))?.words ?? [];
  const { envelope } = await app.keys.keysApi.keysEnvelopeGet();
  if (!envelope) throw new Error("no envelope");
  // Throws when they don't open it.
  await dataKeyFromWords(
    app.keys.provider as CryptoProvider,
    words,
    base64urlToBytes(envelope.blob),
    envelope.epoch,
  );
  return words;
}

it("closed at each step: the kept words open the budget at the next launch", async () => {
  let landedAfterKill = 0;
  for (let n = 0; ; n++) {
    server.calm();
    const { phone, app, key, words } = await firstPhone(server);
    await app.keys.noteWords(key.pocketId);
    app.killIn(n);
    let shown: string[] | null = null;
    let noted = false;
    const done = await app.until(
      (async () => {
        await app.keys.changePhoneWords();
        shown = (await app.keys.wordsShown(key.pocketId, true))?.words ?? null;
        noted = true;
        await app.keys.notePhoneWordsChange(shown ?? []);
        return "done" as const;
      })(),
    );
    const next = await phone.launchApp();
    await next.c.open();
    // Before the relay is asked for anything, too: the ones shown as noted
    // open the budget, or both are to keep.
    if ((await next.keys.wordsShown(key.pocketId))?.waits === undefined)
      await kept(next);
    else
      expect(await next.signOutPlan(false)).toMatchObject({ waits: "unsure" });
    await next.keys.resumePhoneWords();
    const now = await kept(next);
    if (!noted) expect([n, now]).toEqual([n, words]);
    else if (now.join() !== words.join()) {
      expect([n, now]).toEqual([n, shown]);
      if (done !== "done") {
        landedAfterKill++;
        expect([null, "Tes nouveaux mots remplacent les anciens."]).toContain(
          next.keys.wordsNotice.get(),
        );
      }
    }
    expect((await next.sync()).state).toBe("idle");
    if (done === "done") {
      expect(now).toEqual(shown);
      expect(n).toBeGreaterThan(6);
      expect(landedAfterKill).toBeGreaterThan(2);
      return;
    }
  }
}, 300_000);

it("a Pocket whose key isn't confirmed: said, and no words", async () => {
  const { app, key, words } = await firstPhone(server);
  await server.sql(
    `UPDATE pockets SET key_verifier = NULL WHERE id = '${key.pocketId}'`,
  );
  await expect(app.keys.changePhoneWords()).rejects.toMatchObject({
    code: "key_unconfirmed",
  });
  expect((await app.keys.wordsShown(key.pocketId, true))?.words).toEqual(words);
});

it("a send nobody heard the answer of lands later: both are to keep until then", async () => {
  const { app, key, words } = await firstPhone(server);
  await app.keys.changePhoneWords();
  const made = (await app.keys.wordsShown(key.pocketId, true))?.words ?? [];
  let late: (() => Promise<unknown>) | null = null;
  const { fetch } = server;
  server.fetch = async (url, init) => {
    if (init?.method !== "PUT" || !String(url).endsWith("/keys/envelope"))
      return fetch(url, init);
    late ??= () => fetch(url, init);
    throw new TypeError("Network request failed");
  };
  try {
    await expect(app.keys.notePhoneWordsChange(made)).rejects.toMatchObject({
      name: "WordsUnsureError",
    });
    // The envelope read since is the old one: that says nothing.
    expect(await kept(app)).toEqual(words);
    await app.keys.resumePhoneWords();
    expect(await app.keys.wordsShown(key.pocketId)).toMatchObject({
      words,
      waits: "unsure",
    });
    expect(await app.signOutPlan()).toMatchObject({ waits: "unsure" });
    await (late as unknown as () => Promise<unknown>)();
    await app.keys.resumePhoneWords();
    expect(await kept(app)).toEqual(made);
    expect(app.keys.wordsNotice.get()).toBe(
      "Tes nouveaux mots remplacent les anciens.",
    );
    expect(await app.signOutPlan()).not.toHaveProperty("waits");
  } finally {
    server.fetch = fetch;
  }
});
