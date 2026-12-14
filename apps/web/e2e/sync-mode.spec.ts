// Cloud Sync off on the web (local-first plan, lane local-only, Tasks LO1 and
// LO2; design §8.3–§8.5, screens/sync.md): the data home is a phone, so a
// browser shows _Tes données sont sur un autre appareil_ in place of the
// app; _J’ai activé la synchronisation_ asks again and goes on to pairing
// once sync is back on. The web's switch turns sync off in one dialog of
// three steps (the phone, the backup file, the confirmation) and the server
// copy goes. A browser left with changes it couldn't send lists them with
// their plain export, and deletes them only with SUPPRIMER typed; so does a
// browser that turned sync off itself, for the changes the phone may not
// have pulled; signing out from the data home asks as Réglages does. The phone
// is played in Node with the shared client. Screenshots with E2E_SHOTS in
// lf-local-only: compact and expanded, light and dark.
import { readFile } from "node:fs/promises";
import type { Browser, Page } from "@playwright/test";
import { createDb, schema, sql } from "@pocket/db";
import {
  bytesToBase64url,
  createApiClient,
  envelopeForWords,
  type FetchLike,
  newPhrase,
  openFileWithRecoveryKey,
  phraseEntropy,
  recoveryKeyOf,
  webCryptoProvider,
} from "@pocket/shared";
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
  const pair = await provider.x25519.generate();
  const device = await api.devicesRegister({
    body: {
      platform: "android",
      label: "Pixel 8",
      publicKey: bytesToBase64url(pair.publicKey),
    },
  });
  return { api, id: device.id };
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
  const db = createDb(process.env.DATABASE_URL as string);
  try {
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
  } finally {
    await db.$client.end();
  }
}

test("sync off with the phone as the home: a new browser shows the data-home screen, then pairs once sync is back on", async ({
  browser,
  baseURL,
}) => {
  const { page, phone } = await browserAndPhone(browser, baseURL as string);
  await phone.api.pocketSyncMode({
    body: { mode: "local", homeDeviceId: phone.id },
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: DATA_HOME })).toBeVisible();
  await expect(
    page.getByText(
      "Ton Pocket est sur ton téléphone Pixel 8 (vu aujourd’hui). La synchronisation est désactivée, donc cet appareil ne peut pas les voir.",
    ),
  ).toBeVisible();
  // A place, not a link.
  await expect(page.getByText("Réglages › Synchronisation")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Installer l’app Android" }),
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
  await phone.api.pocketSyncMode({ body: { mode: "cloud" } });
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
  // The Pocket's 12 words: the backup opens with them alone.
  const words = newPhrase(provider);
  const envelope = await envelopeForWords(provider, words, E2E_DATA_KEY, 1);
  await phone.api.keysEnvelopePut({
    body: { kind: "recovery", epoch: 1, blob: bytesToBase64url(envelope) },
  });
  await unlockStore(page, account.pocketId);

  await page.goto("/devices");
  const switchRow = page.getByRole("switch", {
    name: "Synchroniser mes appareils",
  });
  await expect(switchRow).toBeChecked();
  await switchRow.click();

  const step1 = page.getByRole("dialog", {
    name: `Quel appareil garde ton budget${" "}?`,
  });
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
  const download = page.waitForEvent("download");
  await step2.getByRole("button", { name: "Continuer" }).click();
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
  const body = JSON.parse(new TextDecoder().decode(opened.plain));
  expect(opened.pocketId).toBe(account.pocketId);
  expect(body.records.length).toBeGreaterThan(20);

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

  // Sync goes off on the phone; this browser learns it at its next contact.
  await phone.api.pocketSyncMode({
    body: { mode: "local", homeDeviceId: phone.id },
  });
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
  const data = JSON.parse(
    await readFile(await (await changes).path(), "utf8"),
  ) as { transactions: { amount: number }[] };
  expect(data.transactions.some((t) => t.amount === 444)).toBe(true);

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

test("the web turns sync off after sending a change the phone may not have pulled: it stays here as unsent; signing out from the data home asks SUPPRIMER, offers the export, and deletes this browser's copy", async ({
  browser,
  baseURL,
}) => {
  const { account, page } = await browserAndPhone(browser, baseURL as string);
  await seedEncrypted(account.pocketId);
  await unlockStore(page, account.pocketId);

  // An expense, sent within seconds: the relay has it, the phone hasn't
  // pulled it (it was last seen when it registered, a moment ago).
  await page.goto("/plan");
  await page.getByRole("link", { name: "Ajouter une dépense" }).click();
  const add = page.getByRole("dialog", { name: "Nouvelle dépense" });
  await expect(add.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  await page.keyboard.type("5,55");
  await add
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(add).toBeHidden();
  await waitForPush(page, account.pocketId);

  await page.goto("/devices");
  await page
    .getByRole("switch", { name: "Synchroniser mes appareils" })
    .click();
  const step1 = page.getByRole("dialog", {
    name: `Quel appareil garde ton budget${" "}?`,
  });
  await step1.getByRole("radio", { name: /Pixel 8/ }).check();
  await step1.getByRole("button", { name: "Continuer" }).click();
  const step2 = page.getByRole("dialog", { name: "Sauvegarde chiffrée" });
  await step2
    .getByRole("checkbox", { name: "Enregistrer une sauvegarde d’abord" })
    .uncheck();
  await step2.getByRole("button", { name: "Continuer" }).click();
  await page
    .getByRole("alertdialog", { name: `Désactiver la synchronisation${" "}?` })
    .getByRole("button", { name: "Désactiver" })
    .click();

  await expect(page.getByRole("heading", { name: DATA_HOME })).toBeVisible();
  expect((await serverSide(account.pocketId)).records).toBe(0);
  // The expense and what it wrote with it wait here, listed.
  await expect(
    page.getByText(
      new RegExp(
        `^\\d+ modifications? n’(ont|a) pas pu être envoyées?${NBSP}: la synchronisation a été désactivée sur Pixel 8\\.$`,
      ),
    ),
  ).toBeVisible();
  expect(await unsent(page, account.pocketId)).toBeGreaterThan(0);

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
