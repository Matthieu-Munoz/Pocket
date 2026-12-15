// The web's first unlock with the key derivation (Phase 7, Task C4; ledger
// F3-3): a browser that doesn't remember the key, the Pocket's 12 words
// typed on _J'ai mes 12 mots_, with the synthetic year in the relay. Timed
// from the tap on _Ouvrir mon budget_: the words' check and the key's
// derivation (until the store opens), the first sync of the year, Home
// shown. Desktop as is, and "mobile": a 390 px viewport with the CPU slowed
// 4× (Lighthouse's mobile throttling). Figures go to stdout as `F3-3 …`
// lines and to /private/tmp/pocket-perf/web-unlock.json.
//
//   pnpm --filter @pocket/web e2e --config ../../scripts/perf/web/playwright.config.ts first-unlock
import { mkdirSync, writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { createDb, schema } from "@pocket/db";
import { envelopeForWords, newPhrase, webCryptoProvider } from "@pocket/shared";
import { expect, test } from "../../../apps/web/e2e/fixtures";
import { sessionState } from "../../../apps/web/e2e/session";
import { E2E_DATA_KEY } from "../../../apps/web/e2e/world";

const provider = webCryptoProvider(globalThis.crypto);

type Marks = { store: Record<string, number>; syncedAt: number | null };

declare global {
  interface Window {
    __unlock: Marks;
  }
}

/** The store's phases and its first complete sync, by `performance.now()`. */
function observe() {
  const marks: Marks = { store: {}, syncedAt: null };
  window.__unlock = marks;
  const read = () => {
    const el = document.querySelector("[data-local-store]");
    if (!el) return;
    const phase = el.getAttribute("data-local-store") ?? "";
    if (!(phase in marks.store)) marks.store[phase] = performance.now();
    if (
      marks.syncedAt === null &&
      (el.getAttribute("data-local-synced-at") ?? "") !== ""
    ) {
      marks.syncedAt = performance.now();
    }
  };
  new MutationObserver(read).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-local-store", "data-local-synced-at"],
  });
}

/**
 * The Pocket's recovery envelope for the seeded key (the key the relay's
 * year is sealed with), under new words: what the first device's words
 * would open. Returns the words.
 */
async function recoveryWords(pocketId: string): Promise<string[]> {
  const words = newPhrase(provider);
  const blob = await envelopeForWords(provider, words, E2E_DATA_KEY, 1);
  const db = createDb(process.env.DATABASE_URL as string);
  try {
    await db
      .insert(schema.keyEnvelopes)
      .values({ pocketId, kind: "recovery", epoch: 1, blob });
  } finally {
    await db.$client.end();
  }
  return words;
}

/** Without accents, in capitals: the screen takes them as typed. */
const plain = (w: string) =>
  w.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

const results: Record<string, unknown> = {};
function report(name: string, value: unknown) {
  results[name] = value;
  console.log(`F3-3 ${name} ${JSON.stringify(value)}`);
}

async function slowDown(page: Page, mobile: boolean) {
  if (!mobile) return;
  await page.setViewportSize({ width: 390, height: 844 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
}

for (const mobile of [false, true]) {
  const label = mobile ? "mobile" : "desktop";
  test(`first unlock with the 12 words and a year, ${label}`, async ({
    browser,
    baseURL,
    account,
  }) => {
    const words = await recoveryWords(account.pocketId);
    // A browser that remembers no key: the fixtures' `page` would unlock it.
    const context = await browser.newContext({
      storageState: sessionState(baseURL as string, account.token),
      locale: "fr-FR",
      timezoneId: "Europe/Paris",
    });
    const page = await context.newPage();
    await page.addInitScript(observe);
    await slowDown(page, mobile);
    await page.goto("/");
    await page
      .getByRole("button", { name: "Je n’ai pas mon téléphone" })
      .click({ timeout: 60_000 });
    await expect(
      page.getByRole("heading", { name: "J’ai mes 12 mots" }),
    ).toBeVisible();
    for (const [i, word] of words.entries()) {
      await page
        .getByLabel(`Mot n° ${i + 1}`, { exact: true })
        .fill(plain(word));
    }
    const tapAt = await page.evaluate(() => performance.now());
    const t0 = Date.now();
    await page.getByRole("button", { name: "Ouvrir mon budget" }).click();
    await expect
      .poll(async () => page.evaluate(() => window.__unlock.syncedAt), {
        timeout: 240_000,
      })
      .not.toBeNull();
    await expect(page).toHaveTitle(/Accueil/, { timeout: 120_000 });
    await expect(page.locator("main")).toContainText("€", {
      timeout: 120_000,
    });
    const homeShownWall = Date.now() - t0;
    const marks = await page.evaluate(() => window.__unlock);
    const since = (at: number | undefined | null) =>
      at === undefined || at === null ? -1 : Math.round(at - tapAt);
    report(`${label} first-unlock`, {
      // The words checked, the key derived, the store opened.
      ready: since(marks.store.ready),
      firstSync: since(marks.syncedAt),
      homeShownWall,
    });
    await context.close();
  });
}

test.afterAll(() => {
  mkdirSync("/private/tmp/pocket-perf", { recursive: true });
  writeFileSync(
    "/private/tmp/pocket-perf/web-unlock.json",
    JSON.stringify(results, null, 2),
  );
});
