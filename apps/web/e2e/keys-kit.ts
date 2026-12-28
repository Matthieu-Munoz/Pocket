// What the specs about keys share (keys.spec.ts, tabs.spec.ts): an account's
// browsers, a new Pocket made by the first one, its 12 words typed on
// another, and what the relay holds of it.
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { schema, sql } from "@pocket/db";
import {
  base64urlToBytes,
  bytesToBase64url,
  createApiClient,
  dataKeyFromWords,
  type FetchLike,
  webCryptoProvider,
} from "@pocket/shared";
import { fileDb } from "./db";
import { expect, seeTour, shotsDir, skipShots } from "./fixtures";
import { createE2eAccount, sessionState } from "./session";
import { synced } from "./store-world";
import { seedEncrypted } from "./world";

export const provider = webCryptoProvider(globalThis.crypto);
export const ADD_TITLE = "Ajoute cet appareil à ton Pocket";

/**
 * One account with `n` web sessions, each in its own browser, and a spare
 * one (the phone's). No session is a device yet: each browser registers
 * itself as it opens, so the first to open makes the new Pocket's key.
 */
export async function browsers(browser: Browser, baseURL: string, n: number) {
  const account = await createE2eAccount({ sessions: n + 1, device: false });
  const contexts: BrowserContext[] = [];
  const pages: Page[] = [];
  for (let i = 0; i < n; i++) {
    const context = await browser.newContext({
      storageState: sessionState(baseURL, account.tokens[i] as string),
      locale: "fr-FR",
      timezoneId: "Europe/Paris",
    });
    // The gate's own page comes first here, not the tour (tour.spec.ts).
    await context.addInitScript(seeTour);
    contexts.push(context);
    pages.push(await context.newPage());
  }
  return { account, contexts, pages, spare: account.tokens[n] as string };
}

/** The first browser of a new Pocket: the gate makes its key and words. */
export async function firstDevice(page: Page): Promise<string[]> {
  await page.goto("/phrase");
  return wordsOn(page);
}

/** The words the page shows. */
export async function wordsOn(page: Page): Promise<string[]> {
  const cells = page
    .getByRole("list", { name: "Tes 12 mots" })
    .getByRole("listitem");
  await expect(cells).toHaveCount(12);
  const labels = await cells.evaluateAll((els) =>
    els.map((e) => e.getAttribute("aria-label") ?? ""),
  );
  return labels.map((l) => l.replace(/^Mot n° \d+, /, ""));
}

/** Without accents, in capitals: the screens take them as typed. */
export const plain = (w: string) =>
  w.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

export async function typeWords(page: Page, words: string[]) {
  for (const [i, word] of words.entries()) {
    await page.getByLabel(`Mot n° ${i + 1}`, { exact: true }).fill(plain(word));
  }
  await page.getByRole("button", { name: "Ouvrir mon budget" }).click();
}

/** The account's Pocket id, from the file's database. */
export async function pocketOf(userId: string): Promise<string> {
  const db = await fileDb();
  const m = schema.pocketMembers;
  const [row] = await db
    .select({ pocketId: m.pocketId })
    .from(m)
    .where(sql`${m.userId} = ${userId}`);
  if (!row) throw new Error("no Pocket");
  return row.pocketId;
}

export async function epochsOf(pocketId: string): Promise<number[]> {
  const db = await fileDb();
  const r = schema.syncRecords;
  const rows = await db
    .selectDistinct({ epoch: r.epoch })
    .from(r)
    .where(sql`${r.pocketId} = ${pocketId}`);
  return rows.map((row) => row.epoch).sort();
}

/** A phone of the account, played in Node: its own session, registered as a device. */
export async function phone(baseURL: string, token: string) {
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

/** The Pocket's devices, from the file's database. */
export async function devicesOf(pocketId: string): Promise<string[]> {
  const db = await fileDb();
  const d = schema.devices;
  const rows = await db
    .select({ label: d.label })
    .from(d)
    .where(sql`${d.pocketId} = ${pocketId}`);
  return rows.map((row) => row.label);
}

/**
 * The example world in the relay under the Pocket's own key, pulled by its
 * first browser (`page`, on /phrase), so the next page is past the first run.
 */
export async function seedUnderWords(
  page: Page,
  baseURL: string,
  token: string,
  pocketId: string,
  words: string[],
) {
  const api = await phone(baseURL, token);
  const { envelope } = await api.keysEnvelopeGet();
  if (!envelope) throw new Error("no envelope");
  const dataKey = await dataKeyFromWords(
    provider,
    words,
    base64urlToBytes(envelope.blob),
    envelope.epoch,
  );
  expect(await seedEncrypted(pocketId, dataKey)).toBeGreaterThan(0);
  const since = Date.now();
  await page.reload();
  await synced(page, since);
}

/** One screen in `sec-web`'s shots: compact and expanded, light and dark. */
export async function shoot(page: Page, name: string) {
  const dir = shotsDir("sec-web");
  if (!dir) return skipShots(page, { width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Words typed on the page are never in an image.
  await page.evaluate(() => {
    for (const field of document.querySelectorAll("input"))
      field.style.color = "transparent";
  });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(200);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${colorScheme}.png`,
        // Nor the words the page shows.
        mask: [page.getByRole("list", { name: "Tes 12 mots" })],
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
}
