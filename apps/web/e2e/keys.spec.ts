// The keys on the web (local-first plan, lane keys-ux, Tasks KX1–KX3;
// screens/recovery-phrase.md, pairing.md, devices.md): a new Pocket made on
// the web keeps its 12 words, shows them hidden first and asks three back;
// another browser opens the budget with the 12 words, or with its code read
// by a phone (the phone is played here, in Node, with the shared crypto);
// _Retirer cet appareil_ with _Il a été perdu ou volé_ changes the key, and
// a third browser then pairs again. Screenshots with E2E_SHOTS in
// lf-keys-ux: compact and expanded, light and dark.
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { createDb, sql } from "@pocket/db";
import {
  answerPairing,
  base64urlToBytes,
  bytesToBase64url,
  createApiClient,
  dataKeyFromWords,
  type FetchLike,
  rosterFrom,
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
import { seedEncrypted } from "./world";

const provider = webCryptoProvider(globalThis.crypto);
const ADD_TITLE = "Ajoute cet appareil à ton Pocket";

async function shoot(page: Page, name: string) {
  const dir = shotsDir("lf-keys-ux");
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

/** One account with `n` web sessions, each in its own browser. */
async function browsers(browser: Browser, baseURL: string, n: number) {
  const account = await createE2eAccount({ sessions: n + 1 });
  const contexts: BrowserContext[] = [];
  const pages: Page[] = [];
  for (let i = 0; i < n; i++) {
    const context = await browser.newContext({
      storageState: sessionState(baseURL, account.tokens[i] as string),
      locale: "fr-FR",
      timezoneId: "Europe/Paris",
    });
    contexts.push(context);
    pages.push(await context.newPage());
  }
  return { account, contexts, pages, spare: account.tokens[n] as string };
}

/** The first browser of a new Pocket: the gate makes its key and words. */
async function firstDevice(page: Page): Promise<string[]> {
  await page.goto("/phrase");
  await page.getByRole("button", { name: "Afficher les mots" }).click();
  const cells = page.getByRole("list", { name: "Tes 12 mots" }).getByRole("listitem");
  await expect(cells).toHaveCount(12);
  const labels = await cells.evaluateAll((els) =>
    els.map((e) => e.getAttribute("aria-label") ?? ""),
  );
  return labels.map((l) => l.replace(/^Mot n° \d+, /, ""));
}

/** Without accents, in capitals: the screens take them as typed. */
const plain = (w: string) =>
  w.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

async function typeWords(page: Page, words: string[]) {
  for (const [i, word] of words.entries()) {
    await page.getByLabel(`Mot n° ${i + 1}`, { exact: true }).fill(plain(word));
  }
  await page.getByRole("button", { name: "Ouvrir mon budget" }).click();
}

/** The account's Pocket id, from the file's database. */
async function pocketOf(userId: string): Promise<string> {
  const db = createDb(process.env.DATABASE_URL as string);
  try {
    const rows = await db.execute(
      sql`select pocket_id from pocket_members where user_id = ${userId}`,
    );
    return (rows.rows[0] as { pocket_id: string }).pocket_id;
  } finally {
    await db.$client.end();
  }
}

async function epochsOf(pocketId: string): Promise<number[]> {
  const db = createDb(process.env.DATABASE_URL as string);
  try {
    const rows = await db.execute(
      sql`select distinct epoch from sync_records where pocket_id = ${pocketId} order by epoch`,
    );
    return rows.rows.map((r) => Number((r as { epoch: number }).epoch));
  } finally {
    await db.$client.end();
  }
}

/** A phone of the account, played in Node: its own session, registered as a device. */
async function phone(baseURL: string, token: string) {
  const api = createApiClient({
    baseUrl: baseURL,
    fetch: ((url, init) => fetch(url, init)) as FetchLike,
    getToken: () => token,
  });
  const pair = await provider.x25519.generate();
  await api.devicesRegister({
    body: {
      platform: "android",
      label: "Pixel 8",
      publicKey: bytesToBase64url(pair.publicKey),
    },
  });
  return api;
}

test.describe("the 12 words", () => {
  test("a new Pocket on the web makes its words: hidden first, then three typed back", async ({
    page,
  }) => {
    await page.goto("/phrase");
    await expect(
      page.getByRole("heading", { name: "Tes 12 mots de récupération" }),
    ).toBeVisible();
    await expect(page.getByText("Personne ne regarde ?")).toBeVisible();
    await expect(
      page.getByText(
        "Sans ces mots, personne ne pourra récupérer tes données, même pas nous.",
      ),
    ).toBeVisible();
    await expectAccessible(page, "the words, hidden");
    await shoot(page, "phrase-hidden");
    await page.getByRole("button", { name: "Afficher les mots" }).click();
    const cells = page
      .getByRole("list", { name: "Tes 12 mots" })
      .getByRole("listitem");
    await expect(cells).toHaveCount(12);
    await expectAccessible(page, "the words, shown");
    await shoot(page, "phrase-shown");
    const words = (
      await cells.evaluateAll((els) =>
        els.map((e) => e.getAttribute("aria-label") ?? ""),
      )
    ).map((l) => l.replace(/^Mot n° \d+, /, ""));

    await page.getByRole("link", { name: "Je les ai notés" }).click();
    await expect(
      page.getByRole("heading", { name: "Vérifions trois mots" }),
    ).toBeVisible();
    const fields = page.getByRole("textbox");
    await expect(fields).toHaveCount(3);
    const asked: number[] = [];
    for (const label of await page.locator("label").allInnerTexts()) {
      const n = /^Mot n° (\d+)/.exec(label.trim());
      if (n) asked.push(Number(n[1]));
    }
    expect(asked).toHaveLength(3);
    // A wrong word is named with its field.
    await fields.nth(0).fill("zzzz");
    for (let i = 1; i < 3; i++) {
      await fields.nth(i).fill(plain(words[(asked[i] as number) - 1] as string));
    }
    await page.getByRole("button", { name: "Vérifier" }).click();
    await expect(
      page.getByText(`Ce n’est pas le mot n° ${asked[0]}.`),
    ).toBeVisible();
    await expectAccessible(page, "verify, one wrong");
    await shoot(page, "verify-wrong");
    // Four letters, no accents, are enough.
    await fields
      .nth(0)
      .fill(plain(words[(asked[0] as number) - 1] as string).slice(0, 4));
    await page.getByRole("button", { name: "Vérifier" }).click();
    await expect(page).toHaveURL(/\/(plan|setup\/start-day)?$/);
    await expect(page.getByText("Mots de récupération vérifiés")).toBeVisible();
  });
});

test.describe("adding a browser", () => {
  test("with the 12 words: an unknown word is named, then the budget opens", async ({
    browser,
    baseURL,
  }) => {
    const { contexts, pages } = await browsers(browser, baseURL as string, 2);
    const [first, second] = pages as [Page, Page];
    const words = await firstDevice(first);

    await second.goto("/plan");
    await expect(second.getByRole("heading", { name: ADD_TITLE })).toBeVisible();
    await expect(second.locator("[data-pairing-code]")).toBeVisible();
    await expect(second.getByText("Valable 5 minutes")).toBeVisible();
    await expect(
      second.getByRole("checkbox", { name: "Se souvenir de ce navigateur" }),
    ).toBeChecked();
    await expectAccessible(second, "a new browser's code");
    await shoot(second, "unlock-code");

    await second.getByRole("button", { name: "Je n’ai pas mon téléphone" }).click();
    await expect(second.getByRole("heading", { name: "J’ai mes 12 mots" })).toBeVisible();
    const typed = [...words];
    typed[0] = "zzzzz";
    await typeWords(second, typed);
    await expect(
      second.getByText("« ZZZZZ » n’est pas dans la liste."),
    ).toBeVisible();
    await expectAccessible(second, "the 12 words, one unknown");
    await shoot(second, "unlock-words");
    await typeWords(second, words);
    await expect(second.getByRole("heading", { name: ADD_TITLE })).toBeHidden();
    await expect(second.getByRole("heading", { name: "J’ai mes 12 mots" })).toBeHidden();
    for (const c of contexts) await c.close();
  });

  test("with its code, read by a phone: the key arrives, sealed with the code's secret", async ({
    browser,
    baseURL,
  }) => {
    const { contexts, pages, spare } = await browsers(
      browser,
      baseURL as string,
      2,
    );
    const [first, second] = pages as [Page, Page];
    const words = await firstDevice(first);
    const api = await phone(baseURL as string, spare);
    const { envelope } = await api.keysEnvelopeGet();
    if (!envelope) throw new Error("no envelope");
    const dataKey = await dataKeyFromWords(
      provider,
      words,
      base64urlToBytes(envelope.blob),
      envelope.epoch,
    );

    await second.goto("/plan");
    const tile = second.locator("[data-pairing-code]");
    await expect(tile).toBeVisible();
    const qr = (await tile.getAttribute("data-pairing-code")) as string;
    expect(qr).toMatch(/^pocket:pair:v1:/);
    const me = await api.me();
    await answerPairing(provider, api, qr, {
      dataKey,
      epoch: envelope.epoch,
      roster: rosterFrom(me.devices),
    });
    await expect(second.getByRole("heading", { name: ADD_TITLE })).toBeHidden({
      timeout: 15_000,
    });
    // The code is read once: the pairing is gone.
    const pairingId = qr.split(":")[3] as string;
    await expect(
      api.pairingsPoll({ params: { id: pairingId } }),
    ).rejects.toMatchObject({ status: 404 });
    for (const c of contexts) await c.close();
  });
});

test.describe("devices", () => {
  test("rename, then remove a lost one: the key changes, a third browser pairs again", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const { account, contexts, pages } = await browsers(
      browser,
      baseURL as string,
      3,
    );
    const [first, second, third] = pages as [Page, Page, Page];
    const words = await firstDevice(first);
    const pocketId = await pocketOf(account.userId);
    // Records in the relay under the first key: the rotation re-seals them.
    const envelopeApi = createApiClient({
      baseUrl: baseURL as string,
      fetch: ((url, init) => fetch(url, init)) as FetchLike,
      getToken: () => account.tokens[3] as string,
    });
    const { envelope } = await envelopeApi.keysEnvelopeGet();
    if (!envelope) throw new Error("no envelope");
    const dataKey = await dataKeyFromWords(
      provider,
      words,
      base64urlToBytes(envelope.blob),
      envelope.epoch,
    );
    expect(await seedEncrypted(pocketId, dataKey)).toBeGreaterThan(0);

    for (const page of [second, third]) {
      await page.goto("/plan");
      await page.getByRole("button", { name: "Je n’ai pas mon téléphone" }).click();
      await typeWords(page, words);
      await expect(page.getByRole("heading", { name: ADD_TITLE })).toBeHidden();
    }

    await first.goto("/devices");
    const list = first.getByRole("list", { name: "Appareils" });
    await expect(list.getByRole("listitem")).toHaveCount(3);
    await expect(list.getByText("Cet appareil")).toBeVisible();
    await expectAccessible(first, "Appareils");
    await shoot(first, "devices");

    // Rename the second browser.
    const others = list.getByRole("button", { name: /^Plus d’actions pour / });
    await others.nth(1).click();
    await first.getByRole("menuitem", { name: "Renommer" }).click();
    await first.getByLabel("Nom de l’appareil").fill("Ordi du salon");
    await first.getByRole("button", { name: "Enregistrer" }).click();
    await expect(list.getByText("Ordi du salon")).toBeVisible();

    // Remove it, lost or stolen.
    await first
      .getByRole("button", { name: "Plus d’actions pour Ordi du salon" })
      .click();
    await first.getByRole("menuitem", { name: "Retirer cet appareil" }).click();
    const dialog = first.getByRole("dialog", { name: "Retirer « Ordi du salon » ?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("checkbox", { name: "Il a été perdu ou volé" }).check();
    await expectAccessible(first, "the revoke dialog");
    await shoot(first, "revoke-dialog");
    await dialog.getByRole("button", { name: "Retirer" }).click();
    await expect(
      first.getByText("Ordi du salon retiré, nouvelle clé en place"),
    ).toBeVisible({ timeout: 60_000 });
    await expect(list.getByRole("listitem")).toHaveCount(2);
    expect(await epochsOf(pocketId)).toEqual([2]);

    // The removed browser is signed out.
    await second.goto("/plan");
    await expect(second).toHaveURL(/\/connexion/);

    // The third browser's key is stale: it pairs again, here with the words.
    await third.goto("/plan");
    await expect(third.getByRole("heading", { name: ADD_TITLE })).toBeVisible({
      timeout: 15_000,
    });
    await third.getByRole("button", { name: "Je n’ai pas mon téléphone" }).click();
    await typeWords(third, words);
    await expect(third.getByRole("heading", { name: ADD_TITLE })).toBeHidden();
    for (const c of contexts) await c.close();
  });
});
