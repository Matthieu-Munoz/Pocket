// Cloud Sync off on the web (local-first plan, lane local-only, Tasks LO1 and
// LO2; design §8.3–§8.5, screens/sync.md): the data home is a phone, so a
// browser shows _Tes données sont sur un autre appareil_ in place of the
// app; _J’ai activé la synchronisation_ asks again and goes on to pairing
// once sync is back on. The web's switch turns sync off in one dialog of
// three steps (the phone, the backup file, the confirmation) and the server
// copy goes. A browser left with changes it couldn't send lists them with
// their plain export, and deletes them only with SUPPRIMER typed; so does a
// browser that turned sync off itself, for the changes the phone may not
// have pulled; signing out from the data home asks as Réglages does. A phone
// that hasn't pulled the newest change can't be the home (listed disabled;
// the server's refusal names it). Sync back on, a browser stopped when it
// went off never resumes its old copy: _Ajouter ce navigateur_ deletes it
// and pairs. The phone is played in Node with the shared client.
// Screenshots with E2E_SHOTS in lf-local-only: compact and expanded, light
// and dark.
import { readFile } from "node:fs/promises";
import type { Browser, Page } from "@playwright/test";
import { schema, sql } from "@pocket/db";
import {
  answerPairing,
  bytesToBase64url,
  createApiClient,
  deriveKeys,
  envelopeForWords,
  type FetchLike,
  type Id,
  newPhrase,
  openFileWithRecoveryKey,
  openRecord,
  phraseEntropy,
  readBackupRows,
  recoveryKeyOf,
  rosterFrom,
  webCryptoProvider,
} from "@pocket/shared";
import { storeDatabaseName } from "../src/local/adapter";
import { fileDb } from "./db";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";
import { createE2eAccount, sessionState } from "./session";
import { unlockStore, unsent, waitForPush } from "./store";
import { E2E_DATA_KEY, seedEncrypted } from "./world";

// Each test its own account and Pocket.
test.use({ pocket: "test" });

const provider = webCryptoProvider(globalThis.crypto);
const NBSP = " ";
const DATA_HOME = "Tes données sont sur un autre appareil";

async function shoot(page: Page, name: string) {
  const dir = shotsDir("lf-local-only");
  if (!dir) return skipShots(page, { width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(200);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${scheme}.png`,
        fullPage: true,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1280, height: 900 });
}

/** A phone of the account, played in Node: its own session, registered as an Android device. */
async function phone(baseURL: string, token: string) {
  const api = createApiClient({
    baseUrl: baseURL,
    fetch: ((url, init) => fetch(url, init)) as FetchLike,
    getToken: () => token,
  });
  const { proof } = await deriveKeys(provider, E2E_DATA_KEY, 1);
  const pair = await provider.x25519.generate();
  const device = await api.devicesRegister({
    body: {
      platform: "android",
      label: "Pixel 8",
      publicKey: bytesToBase64url(pair.publicKey),
    },
  });
  return {
    api,
    id: device.id,
    proof,
    /** Shows the key it holds, as the app does once it has opened its store. */
    async showKey() {
      await api.devicesKey({ body: { epoch: 1, proof } });
    },
    /** Turns sync off with itself as the home, or on again. */
    async setSync(on: boolean) {
      await api.pocketSyncMode({
        body: on
          ? { mode: "cloud", proof }
          : { mode: "local", homeDeviceId: device.id, proof },
      });
    },
    /** Pulls to the relay's newest change: the phone is caught up. */
    async catchUp() {
      let after = 0;
      for (;;) {
        const page = await api.syncPull({ query: { after } });
        if (!page.more && page.seq === after) return;
        after = page.seq;
      }
    },
    /** Pushes one change (its blob unread by the server): the relay moves on. */
    async pushOne() {
      const millis = String(Date.now()).padStart(13, "0");
      await api.syncPush({
        body: {
          proof,
          records: [
            {
              slot: bytesToBase64url(
                crypto.getRandomValues(new Uint8Array(16)),
              ),
              epoch: 1,
              hlc: `${millis}-0000-${device.id}`,
              blob: bytesToBase64url(
                crypto.getRandomValues(new Uint8Array(96)),
              ),
            },
          ],
        },
      });
    },
  };
}

/** Whether the page's store has pulled to the end once (its meta, as the app keeps it). */
function pulledOnce(page: Page, pocketId: string): Promise<boolean> {
  return page.evaluate(
    async (name) => {
      // Never open one that isn't there: that would make it, empty, before
      // the app's own upgrade.
      const known = await indexedDB.databases();
      if (!known.some((d) => d.name === name)) return false;
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      try {
        if (!db.objectStoreNames.contains("state")) return false;
        const meta = await new Promise<
          { pulledOnce?: boolean; lastPulledAt?: string | null } | undefined
        >((resolve, reject) => {
          const get = db
            .transaction(["state"], "readonly")
            .objectStore("state")
            .get("meta");
          get.onsuccess = () => resolve(get.result);
          get.onerror = () => reject(get.error);
        });
        return meta?.pulledOnce === true || Boolean(meta?.lastPulledAt);
      } finally {
        db.close();
      }
    },
    storeDatabaseName(pocketId as Id),
  );
}

/** Adds a 0-category expense of `amount` (French, e.g. "4,44") from the plan. */
async function addExpense(page: Page, amount: string) {
  await page.goto("/plan");
  await page.getByRole("link", { name: "Ajouter une dépense" }).click();
  const add = page.getByRole("dialog", { name: "Nouvelle dépense" });
  await expect(add.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  await page.keyboard.type(amount);
  await add
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(add).toBeHidden();
}

/** An account with two sessions, neither a device yet: a browser and a phone. */
async function browserAndPhone(browser: Browser, baseURL: string) {
  const account = await createE2eAccount({ sessions: 2, device: false });
  const context = await browser.newContext({
    storageState: sessionState(baseURL, account.tokens[0] as string),
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const tel = await phone(baseURL, account.tokens[1] as string);
  return { account, page, phone: tel };
}

/** The Pocket's mode and how many records the relay keeps for it. */
async function serverSide(pocketId: string) {
  const db = await fileDb();
  const [pocket] = await db
    .select({ mode: schema.pockets.syncMode })
    .from(schema.pockets)
    .where(sql`${schema.pockets.id} = ${pocketId}`);
  const records = await db
    .select({ slot: schema.syncRecords.slot })
    .from(schema.syncRecords)
    .where(sql`${schema.syncRecords.pocketId} = ${pocketId}`);
  const envelopes = await db
    .select({ epoch: schema.keyEnvelopes.epoch })
    .from(schema.keyEnvelopes)
    .where(sql`${schema.keyEnvelopes.pocketId} = ${pocketId}`);
  return {
    mode: pocket?.mode,
    records: records.length,
    envelopes: envelopes.length,
  };
}

test("sync off with the phone as the home: a new browser shows the data-home screen, then pairs once sync is back on", async ({
  browser,
  baseURL,
}) => {
  const { page, phone } = await browserAndPhone(browser, baseURL as string);
  await phone.setSync(false);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: DATA_HOME })).toBeVisible();
  await expect(
    page.getByText(
      "Tes données sont sur ton téléphone Pixel 8 (vu aujourd’hui). La synchronisation y est désactivée\u00a0: cet appareil ne peut pas les voir.",
    ),
  ).toBeVisible();
  // A place, not a link.
  await expect(page.getByText("Réglages › Synchronisation")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Installer l’appli Android" }),
  ).toHaveAttribute("href", "/pocket.apk");
  // Never over figures: the app's navigation isn't there.
  await expect(page.getByRole("navigation")).toBeHidden();
  await expectAccessible(page, "the data-home screen");
  await shoot(page, "data-home");

  const turnedOn = page.getByRole("button", {
    name: "J’ai activé la synchronisation",
  });
  await turnedOn.click();
  await expect(
    page.getByText("La synchronisation est toujours désactivée sur Pixel 8."),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: DATA_HOME })).toBeVisible();

  // The phone turns sync on: this browser goes on to pairing.
  await phone.setSync(true);
  await turnedOn.click();
  await expect(
    page.getByRole("heading", { name: "Ajoute cet appareil à ton Pocket" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: DATA_HOME })).toBeHidden();
});

test("the web turns sync off: a phone, the backup file first, then the server copy goes", async ({
  browser,
  baseURL,
}) => {
  const { account, page, phone } = await browserAndPhone(
    browser,
    baseURL as string,
  );
  await seedEncrypted(account.pocketId);
  await phone.showKey();
  // The Pocket's 12 words: the backup opens with them alone.
  const words = newPhrase(provider);
  const envelope = await envelopeForWords(provider, words, E2E_DATA_KEY, 1);
  await phone.api.keysEnvelopePut({
    body: {
      kind: "recovery",
      epoch: 1,
      blob: bytesToBase64url(envelope),
      proof: phone.proof,
    },
  });
  await unlockStore(page, account.pocketId);

  // Réglages logs the month's automatic entries as it opens. Their push is
  // held a while: until it reaches the relay the phone looks caught up, then
  // it isn't, so the phone must pull after it.
  await page.route("**/api/sync/changes", async (route) => {
    if (route.request().method() === "POST") {
      await new Promise((resolve) => setTimeout(resolve, 1_500));
    }
    await route.continue();
  });
  const pushed = page.waitForResponse(
    (r) =>
      r.url().includes("/api/sync/changes") &&
      r.request().method() === "POST" &&
      r.ok(),
  );
  await page.goto("/settings");
  const switchRow = page.getByRole("switch", {
    name: "Synchroniser mes appareils",
  });
  await expect(switchRow).toBeChecked();

  const step1 = page.getByRole("dialog", {
    name: `Quel appareil garde ton budget${" "}?`,
  });
  // The home must be caught up (design §8.3 step 1): the page's own push
  // first, then the phone pulls it.
  await pushed;
  await waitForPush(page, account.pocketId);
  await phone.catchUp();
  await switchRow.click();
  await expect(step1.getByRole("radio", { name: /Pixel 8/ })).toBeEnabled();
  await expect(
    step1.getByText(
      `Un navigateur ne peut pas être la seule copie${NBSP}: choisis un téléphone.`,
    ),
  ).toBeVisible();
  const go = step1.getByRole("button", { name: "Continuer" });
  // Nothing preselected on the web.
  await expect(go).toBeDisabled();
  await step1.getByRole("radio", { name: /Pixel 8/ }).check();
  await expectAccessible(page, "turning sync off, step 1");
  await shoot(page, "off-step-1");
  await go.click();

  const step2 = page.getByRole("dialog", { name: "Sauvegarde chiffrée" });
  const backup = step2.getByRole("checkbox", {
    name: "Enregistrer une sauvegarde d’abord",
  });
  await expect(backup).toBeChecked();
  await expect(
    step2.getByText(
      "Après ça, Pixel 8 sera la seule copie de ton budget. La sauvegarde s’ouvre avec tes 12 mots.",
    ),
  ).toBeVisible();
  // Unchecking is the deliberate tap: it says what it costs.
  await backup.uncheck();
  await expect(
    step2.getByText(
      "Sans sauvegarde, perdre ce téléphone, c’est perdre ton budget.",
    ),
  ).toBeVisible();
  await backup.check();
  await shoot(page, "off-step-2");
  // This browser doesn't have the words: it asks for them, in place.
  await step2.getByRole("button", { name: "Continuer" }).click();
  await expect(
    step2.getByText("Tape tes 12 mots pour enregistrer la sauvegarde."),
  ).toBeVisible();
  await expect(step2.getByLabel("Mot n° 1", { exact: true })).toBeFocused();
  await expectAccessible(page, "turning sync off, step 2 with the words");
  await shoot(page, "off-step-2-words");
  // Other words open nothing: said in place, no file.
  const typeWords = async (typed: readonly string[]) => {
    for (const [i, word] of typed.entries()) {
      await step2.getByLabel(`Mot n° ${i + 1}`, { exact: true }).fill(word);
    }
    await step2.getByRole("button", { name: "Continuer" }).click();
  };
  await typeWords(newPhrase(provider));
  await expect(
    step2.getByText("Ces mots n’ouvrent pas ce Pocket. Vérifie leur ordre."),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await typeWords(words);
  const file = await download;
  expect(file.suggestedFilename()).toMatch(
    /^pocket-\d{4}-\d{2}-\d{2}\.pocket$/,
  );
  // The file opens with the 12 words alone, and holds the budget.
  const bytes = new Uint8Array(await readFile(await file.path()));
  const opened = await openFileWithRecoveryKey(
    provider,
    await recoveryKeyOf(provider, phraseEntropy(words)),
    bytes,
  );
  expect(opened.pocketId).toBe(account.pocketId);
  // The rows Android's restore reads, each opening under the file's own key.
  const rows = await readBackupRows(provider, opened, opened.plain);
  expect(rows.length).toBeGreaterThan(20);
  for (const row of rows) {
    await openRecord(
      provider,
      opened.keys,
      { pocketId: opened.pocketId, slot: row.slot, hlc: row.hlc },
      row.blob,
    );
  }

  const step3 = page.getByRole("alertdialog", {
    name: `Désactiver la synchronisation${" "}?`,
  });
  await expect(step3.getByRole("button", { name: "Annuler" })).toBeFocused();
  await shoot(page, "off-step-3");
  await step3.getByRole("button", { name: "Désactiver" }).click();

  await expect(page.getByText("Synchronisation désactivée")).toBeVisible();
  await expect(page.getByRole("heading", { name: DATA_HOME })).toBeVisible();
  expect(await serverSide(account.pocketId)).toEqual({
    mode: "local",
    records: 0,
    envelopes: 0,
  });
});

test("changes the relay never took when sync went off elsewhere: listed, exported, deleted only with SUPPRIMER", async ({
  browser,
  baseURL,
}) => {
  const { account, page, phone } = await browserAndPhone(
    browser,
    baseURL as string,
  );
  await seedEncrypted(account.pocketId);
  await phone.showKey();
  await unlockStore(page, account.pocketId);
  // The relay takes no push: the change stays in this browser's outbox.
  await page.route("**/api/sync/changes", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 503, body: "" })
      : route.continue(),
  );
  await page.goto("/plan");
  await page.getByRole("link", { name: "Ajouter une dépense" }).click();
  const add = page.getByRole("dialog", { name: "Nouvelle dépense" });
  await expect(add.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  await page.keyboard.type("4,44");
  await add
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(add).toBeHidden();

  // Signing out with it waiting offers the plain export first.
  await page.goto("/settings");
  await page
    .getByRole("region", { name: "Compte Google" })
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  const signOut = page.getByRole("alertdialog", {
    name: `Se déconnecter${" "}?`,
  });
  const exported = page.waitForEvent("download");
  await signOut.getByRole("button", { name: "Exporter mes données" }).click();
  expect((await exported).suggestedFilename()).toMatch(
    /^pocket-export-.*\.json$/,
  );
  await signOut.getByRole("button", { name: "Annuler" }).click();

  // Sync goes off on the phone, up to date; this browser learns it at its next contact.
  await phone.catchUp();
  await phone.setSync(false);
  await page.unroute("**/api/sync/changes");
  await page.reload();
  await expect(page.getByRole("heading", { name: DATA_HOME })).toBeVisible();
  // The expense, and what it wrote with it.
  const card = page.getByText(
    new RegExp(
      `^(\\d+) modifications n’ont pas pu être envoyées${NBSP}: la synchronisation a été désactivée sur Pixel 8\\.$`,
    ),
  );
  await expect(card).toBeVisible();
  const unsentCount = Number(((await card.textContent()) ?? "").split(" ")[0]);
  await expectAccessible(page, "the data-home screen with unsent changes");
  await shoot(page, "data-home-unsent");

  const changes = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Exporter ces modifications" })
    .click();
  // Said over the screen, not behind it: a hidden region has no role.
  await expect(page.getByRole("status")).toContainText(/export/i);
  await shoot(page, "data-home-exported");
  const data = JSON.parse(
    await readFile(await (await changes).path(), "utf8"),
  ) as { transactions: { amount: number }[]; accounts: unknown[] };
  // Those changes only, not the whole budget (design §8.3).
  expect(data.transactions.some((t) => t.amount === 444)).toBe(true);
  expect(data.transactions.length).toBeLessThanOrEqual(unsentCount);
  expect(data.accounts).toEqual([]);

  await page.getByRole("button", { name: "Les supprimer" }).click();
  const ask = page.getByRole("alertdialog", {
    name: `Supprimer ces ${unsentCount} modifications${" "}?`,
  });
  const remove = ask.getByRole("button", { name: "Supprimer" });
  await expect(remove).toBeDisabled();
  await ask.getByLabel("Écris SUPPRIMER pour confirmer").fill("SUPPRIMER");
  await remove.click();
  await expect(page.getByRole("heading", { name: DATA_HOME })).toBeVisible();
  await expect(page.getByText(/pas pu être envoyée/)).toBeHidden();
});

test("the web turns sync off: a phone behind is listed disabled, and the server's refusal names it; a change not sent stays here as unsent, its export alone; signing out from the data home asks SUPPRIMER, offers the export, and deletes this browser's copy", async ({
  browser,
  baseURL,
}) => {
  const { account, page, phone } = await browserAndPhone(
    browser,
    baseURL as string,
  );
  await seedEncrypted(account.pocketId);
  await phone.showKey();
  await unlockStore(page, account.pocketId);

  // An expense still on its way when step 1 opens (the relay slow): step 1
  // sends it first, so the phone that lacks it is behind there (G-30).
  await page.route("**/api/sync/changes", async (route) => {
    if (route.request().method() === "POST") {
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    await route.continue().catch(() => {});
  });
  await addExpense(page, "5,55");

  const openStep1 = async () => {
    await page.goto("/settings");
    await page
      .getByRole("switch", { name: "Synchroniser mes appareils" })
      .click();
    return page.getByRole("dialog", {
      name: `Quel appareil garde ton budget${" "}?`,
    });
  };
  let step1 = await openStep1();
  const pixel = step1.getByRole("radio", { name: /Pixel 8/ });
  await expect(pixel).toBeDisabled();
  await expect(
    step1.getByText(`Pas à jour${NBSP}: ouvre Pocket sur ce téléphone.`),
  ).toBeVisible();
  await shoot(page, "off-step-1-behind");
  await step1.getByRole("button", { name: "Annuler" }).click();

  // The phone opens Pocket and pulls. Then a second expense, which the
  // relay never takes (no push gets through).
  await page.unroute("**/api/sync/changes");
  await waitForPush(page, account.pocketId);
  await phone.catchUp();
  await page.route("**/api/sync/changes", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 503, body: "" })
      : route.continue(),
  );
  await addExpense(page, "6,66");

  step1 = await openStep1();
  await step1.getByRole("radio", { name: /Pixel 8/ }).check();
  await step1.getByRole("button", { name: "Continuer" }).click();
  const step2 = page.getByRole("dialog", { name: "Sauvegarde chiffrée" });
  await step2
    .getByRole("checkbox", { name: "Enregistrer une sauvegarde d’abord" })
    .uncheck();
  await step2.getByRole("button", { name: "Continuer" }).click();
  const step3 = page.getByRole("alertdialog", {
    name: `Désactiver la synchronisation${" "}?`,
  });

  // Meanwhile the relay moved on: the server refuses, and names the phone.
  await phone.pushOne();
  await step3.getByRole("button", { name: "Désactiver" }).click();
  await expect(
    step3.getByText(
      "Pixel 8 n’est pas à jour. Ouvre Pocket sur ce téléphone, puis réessaie.",
    ),
  ).toBeVisible();
  expect((await serverSide(account.pocketId)).mode).toBe("cloud");

  await phone.catchUp();
  await step3.getByRole("button", { name: "Désactiver" }).click();
  await expect(page.getByRole("heading", { name: DATA_HOME })).toBeVisible();
  expect((await serverSide(account.pocketId)).records).toBe(0);
  // The expense the relay never took waits here; turned off from this
  // browser, the card says only what is known.
  await expect(
    page.getByText(
      /^\d+ modifications? n’(ont|a) peut-être pas atteint Pixel 8\.$/,
    ),
  ).toBeVisible();
  expect(await unsent(page, account.pocketId)).toBeGreaterThan(0);
  await shoot(page, "data-home-turned-off-here");

  // Its export holds those changes only.
  const changes = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Exporter ces modifications" })
    .click();
  const only = JSON.parse(
    await readFile(await (await changes).path(), "utf8"),
  ) as { transactions: { amount: number }[] };
  expect(only.transactions.map((t) => t.amount)).toContain(666);
  expect(only.transactions.map((t) => t.amount)).not.toContain(555);

  // Signing out from here: Réglages' dialog, the typed word, the export.
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  const signOut = page.getByRole("alertdialog", {
    name: `Se déconnecter${" "}?`,
  });
  const confirm = signOut.getByRole("button", { name: "Se déconnecter" });
  await expect(confirm).toBeDisabled();
  const exported = page.waitForEvent("download");
  await signOut.getByRole("button", { name: "Exporter mes données" }).click();
  const data = JSON.parse(
    await readFile(await (await exported).path(), "utf8"),
  ) as { transactions: { amount: number }[] };
  expect(data.transactions.some((t) => t.amount === 555)).toBe(true);
  await signOut.getByLabel("Écris SUPPRIMER pour confirmer").fill("SUPPRIMER");
  await confirm.click();
  await expect(page).toHaveURL(/\/connexion/);
  // This browser's copy of the budget is gone.
  const left = await page.evaluate(async () =>
    (await indexedDB.databases()).map((d) => d.name ?? ""),
  );
  expect(left.filter((name) => name.includes(account.pocketId))).toEqual([]);
});

test("sync back on: a browser stopped when it went off never resumes its old copy; Ajouter ce navigateur deletes it (SUPPRIMER with changes waiting) and goes on to pairing", async ({
  browser,
  baseURL,
}) => {
  const { account, page, phone } = await browserAndPhone(
    browser,
    baseURL as string,
  );
  await seedEncrypted(account.pocketId);
  await phone.showKey();
  await unlockStore(page, account.pocketId);
  await page.goto("/plan");
  await expect
    .poll(() => pulledOnce(page, account.pocketId), { timeout: 30_000 })
    .toBe(true);
  // A change the relay never takes before sync goes off.
  await page.route("**/api/sync/changes", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 503, body: "" })
      : route.continue(),
  );
  await addExpense(page, "7,77");

  // Off from the phone (this browser stopped), then on again: the relay
  // holds a new budget's first change.
  await phone.catchUp();
  await phone.setSync(false);
  await phone.setSync(true);
  await phone.pushOne();

  // Pushes go through again: the server refuses this browser's.
  await page.unroute("**/api/sync/changes");
  await page.reload();
  const title = page.getByRole("heading", {
    name: "La synchronisation est de nouveau activée.",
  });
  await expect(title).toBeVisible();
  await expect(page.getByRole("navigation")).toBeHidden();
  expect((await serverSide(account.pocketId)).records).toBe(1);
  expect(await unsent(page, account.pocketId)).toBeGreaterThan(0);
  // How many wait, whatever turned sync off (G-19).
  await expect(
    page.getByText(/^\d+ modifications? n’(ont|a) pas pu être envoyées?\.$/),
  ).toBeVisible();
  await expectAccessible(page, "the stopped browser");
  await shoot(page, "stopped-browser");

  const changes = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Exporter ces modifications" })
    .click();
  const only = JSON.parse(
    await readFile(await (await changes).path(), "utf8"),
  ) as { transactions: { amount: number }[] };
  expect(only.transactions.map((t) => t.amount)).toContain(777);

  await page.getByRole("button", { name: "Ajouter ce navigateur" }).click();
  const ask = page.getByRole("alertdialog", {
    name: /^Supprimer (ces \d+ modifications|cette modification)/,
  });
  const remove = ask.getByRole("button", { name: "Supprimer" });
  await expect(remove).toBeDisabled();
  await ask.getByLabel("Écris SUPPRIMER pour confirmer").fill("SUPPRIMER");
  await remove.click();
  await expect(
    page.getByRole("heading", { name: "Ajoute cet appareil à ton Pocket" }),
  ).toBeVisible();
  await expect(title).toBeHidden();
  expect((await serverSide(account.pocketId)).records).toBe(1);
});

test("a stopped browser added again with its code, read by a phone: closed before the budget came, the next opening has it all, never an empty one", async ({
  browser,
  baseURL,
}) => {
  const { account, page, phone } = await browserAndPhone(
    browser,
    baseURL as string,
  );
  await seedEncrypted(account.pocketId);
  await phone.showKey();
  await unlockStore(page, account.pocketId);
  await page.goto("/plan");
  await expect
    .poll(() => pulledOnce(page, account.pocketId), { timeout: 30_000 })
    .toBe(true);
  await waitForPush(page, account.pocketId);
  await phone.catchUp();
  await phone.setSync(false);
  await phone.setSync(true);
  // The phone puts its budget back.
  await seedEncrypted(account.pocketId);
  const stopped = async () => {
    const { devices } = await phone.api.me();
    return devices.some((d) => d.platform === "web" && d.stoppedAt !== null);
  };
  expect(await stopped()).toBe(true);

  await page.reload();
  await page.getByRole("button", { name: "Ajouter ce navigateur" }).click();
  await page
    .getByRole("alertdialog", { name: /^Ajouter ce navigateur/ })
    .getByRole("button", { name: "Ajouter", exact: true })
    .click();
  const add = page.getByRole("heading", {
    name: "Ajoute cet appareil à ton Pocket",
  });
  await expect(add).toBeVisible();
  // Its rows don't come before the tab is closed.
  await page.route("**/api/sync/changes*", (route) =>
    route.request().method() === "GET" ? route.abort() : route.continue(),
  );
  const code = page.locator("[data-pairing-code]");
  await expect(code).toBeVisible();
  const asked = page.waitForResponse("**/api/devices/key");
  await answerPairing(
    provider,
    phone.api,
    (await code.getAttribute("data-pairing-code")) as string,
    {
      dataKey: E2E_DATA_KEY,
      epoch: 1,
      roster: rosterFrom((await phone.api.me()).devices),
    },
  );
  await expect(add).toBeHidden({ timeout: 15_000 });
  // It said it starts again with the key it was given.
  expect((await asked).request().postDataJSON()).toMatchObject({
    restart: true,
  });
  await expect(page.getByText("Premiers pas")).toHaveCount(0);
  expect(await pulledOnce(page, account.pocketId)).toBe(false);
  const context = page.context();
  await page.close();

  const next = await context.newPage();
  await next.goto("/plan");
  await expect
    .poll(() => pulledOnce(next, account.pocketId), { timeout: 30_000 })
    .toBe(true);
  await expect(
    next.getByRole("heading", { name: "Ajoute cet appareil à ton Pocket" }),
  ).toBeHidden();
  await expect(
    next
      .getByRole("main")
      .getByText(/\d(,\d{2})?\s*€/)
      .first(),
  ).toBeVisible();
  expect(await stopped()).toBe(false);
  await context.close();
});

test("sync back on, nothing waiting: Ajouter ce navigateur asks first, offers the whole export, and Annuler keeps the old copy", async ({
  browser,
  baseURL,
}) => {
  const { account, page, phone } = await browserAndPhone(
    browser,
    baseURL as string,
  );
  await seedEncrypted(account.pocketId);
  await phone.showKey();
  await unlockStore(page, account.pocketId);
  await page.goto("/plan");
  await expect
    .poll(() => pulledOnce(page, account.pocketId), { timeout: 30_000 })
    .toBe(true);
  await waitForPush(page, account.pocketId);
  await phone.catchUp();
  await phone.setSync(false);
  await phone.setSync(true);
  await phone.pushOne();
  await page.reload();
  const add = page.getByRole("button", { name: "Ajouter ce navigateur" });
  await add.click();
  const ask = page.getByRole("alertdialog", { name: /^Ajouter ce navigateur/ });
  await expect(
    ask.getByText(
      "L’ancienne copie de ton budget sera effacée d’ici. Tu l’ajouteras ensuite avec ton téléphone ou tes 12 mots.",
    ),
  ).toBeVisible();
  await expectAccessible(page, "adding a browser again");
  await shoot(page, "add-browser-again");
  const exported = page.waitForEvent("download");
  await ask.getByRole("button", { name: "Exporter mes données" }).click();
  const data = JSON.parse(
    await readFile(await (await exported).path(), "utf8"),
  ) as { accounts: unknown[] };
  expect(data.accounts.length).toBeGreaterThan(0);
  await ask.getByRole("button", { name: "Annuler" }).click();
  await expect(ask).toBeHidden();
  expect(await pulledOnce(page, account.pocketId)).toBe(true);

  await add.click();
  await ask.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Ajoute cet appareil à ton Pocket" }),
  ).toBeVisible();
});
