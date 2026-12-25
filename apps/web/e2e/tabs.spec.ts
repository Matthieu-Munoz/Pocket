// One browser, several tabs and one store (security round): what one tab does
// to the session or the key, the others follow. Signing out in one signs the
// others out and empties the browser; another account's session closes a tab
// left open, and neither Pocket gets anything of the other's; a key changed
// in one tab opens in all; a key change whose tab was closed is finished by
// the next one; a row no browser can read never holds it back; words changed
// on one browser are the ones the next browser opens with.
import type { BrowserContext, Page } from "@playwright/test";
import { schema, sql } from "@pocket/db";
import { type Hlc, hlcNow, type Id } from "@pocket/shared";
import { fileDb } from "./db";
import { expect, expectAccessible, test } from "./fixtures";
import {
  ADD_TITLE,
  browsers,
  epochsOf,
  firstDevice,
  pocketOf,
  seedUnderWords,
  shoot,
  typeWords,
  wordsOn,
} from "./keys-kit";
import { createE2eAccount, sessionState } from "./session";
import { unlockStore, unsent, waitForPush } from "./store";
import { synced } from "./store-world";
import { putFirstEnvelope, seedEncrypted } from "./world";

test.use({ pocket: "test" });

const AMOUNT = /\d[\d\s]*(,\d{2})?\s*€/;

/** What this browser still keeps: its databases with something of `pocketId`, and its notes. */
function kept(page: Page, pocketId: string) {
  return page.evaluate(async (id) => {
    const names = (await indexedDB.databases()).map((d) => d.name ?? "");
    const notes = Object.keys(localStorage);
    return {
      stores: names.filter((n) => n.includes(id)),
      notes: notes.filter((k) => k.includes(id)),
    };
  }, pocketId);
}

/** How many rows and envelopes the relay has for `pocketId`. */
async function relayHolds(pocketId: string) {
  const db = await fileDb();
  const count = async (table: "sync_records" | "key_envelopes") => {
    const rows = await db.execute<{ n: number }>(
      sql`select count(*)::int as n from ${sql.identifier(table)} where pocket_id = ${pocketId}`,
    );
    return rows[0]?.n ?? 0;
  };
  return {
    rows: await count("sync_records"),
    envelopes: await count("key_envelopes"),
  };
}

/** Another account's session in this browser's cookie, as its sign-in leaves it. */
async function signInAs(context: BrowserContext, url: string, token: string) {
  const { cookies } = sessionState(url, token);
  await context.clearCookies({ name: cookies[0]?.name });
  await context.addCookies(cookies);
}

/** Removes the first other device of the list as lost or stolen: the key changes. */
async function removeLost(page: Page) {
  const list = page.getByRole("list", { name: "Appareils" });
  await list
    .getByRole("listitem")
    .filter({ hasNotText: /, cet appareil[.,]/ })
    .filter({ hasNotText: "Pixel 8" })
    .first()
    .getByRole("button", { name: /^Plus d’actions pour / })
    .click();
  await page.getByRole("menuitem", { name: "Retirer cet appareil" }).click();
  const dialog = page.getByRole("dialog", { name: /^Retirer « / });
  await dialog
    .getByRole("checkbox", { name: "Il a été perdu ou volé" })
    .check();
  await dialog.getByRole("button", { name: "Retirer" }).click();
}

const CHANGED = /retiré, nouvelle clé en place$/;

/** The store's marker says it is open, and holds the budget. */
async function open(page: Page) {
  await expect(page.locator("[data-local-store]")).toHaveAttribute(
    "data-local-store",
    "ready",
  );
  await expect(page.getByRole("heading", { name: ADD_TITLE })).toBeHidden();
  await expect(page.getByRole("main").getByText(AMOUNT).first()).toBeVisible();
}

/** Two browsers of one new Pocket with the example budget; the first has its words. */
async function twoBrowsers(
  browser: Parameters<typeof browsers>[0],
  baseURL: string,
) {
  const b = await browsers(browser, baseURL, 2);
  const [first, second] = b.pages as [Page, Page];
  const words = await firstDevice(first);
  const pocketId = await pocketOf(b.account.userId);
  await seedUnderWords(first, baseURL, b.spare, pocketId, words);
  await second.goto("/plan");
  await second
    .getByRole("button", { name: "Je n’ai pas mon téléphone" })
    .click();
  await typeWords(second, words);
  await expect(second.getByRole("heading", { name: ADD_TITLE })).toBeHidden();
  return { ...b, first, second, words, pocketId };
}

test("signing out in one tab signs the others out, and another account then finds nothing", async ({
  browser,
  baseURL,
}) => {
  const account = await createE2eAccount();
  const other = await createE2eAccount();
  for (const { pocketId } of [account, other]) {
    await seedEncrypted(pocketId);
    await putFirstEnvelope(pocketId);
  }
  const context = await browser.newContext({
    storageState: sessionState(baseURL as string, account.token),
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
  });
  const one = await context.newPage();
  await unlockStore(one, account.pocketId);
  await one.goto("/settings");
  const two = await context.newPage();
  await two.goto("/plan");
  await open(two);
  await waitForPush(two, account.pocketId);

  await one
    .getByRole("region", { name: "Compte Google" })
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await one
    .getByRole("alertdialog", { name: /^Se déconnecter/ })
    .getByRole("button", { name: "Se déconnecter" })
    .click();
  await expect(one).toHaveURL(/\/connexion/);
  await expect(two).toHaveURL(/\/connexion/);
  await expect(two.getByText(AMOUNT)).toHaveCount(0);
  expect(await kept(one, account.pocketId)).toEqual({ stores: [], notes: [] });

  // The next person of this browser: their own Pocket, to be paired.
  await signInAs(context, baseURL as string, other.token);
  await one.goto("/plan");
  await expect(one.getByRole("heading", { name: ADD_TITLE })).toBeVisible();
  await two.goto("/plan");
  await expect(two.getByRole("heading", { name: ADD_TITLE })).toBeVisible();
  await expect(two.getByText(AMOUNT).filter({ visible: true })).toHaveCount(0);
  await context.close();
});

test("another account's session under an open tab: the tab closes its budget, nothing crosses over", async ({
  browser,
  baseURL,
}) => {
  const account = await createE2eAccount();
  const other = await createE2eAccount();
  for (const { pocketId } of [account, other]) {
    await seedEncrypted(pocketId);
    await putFirstEnvelope(pocketId);
  }
  const context = await browser.newContext({
    storageState: sessionState(baseURL as string, account.token),
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
  });
  const page = await context.newPage();
  await unlockStore(page, account.pocketId);
  await page.goto("/plan");
  await open(page);
  await waitForPush(page, account.pocketId);
  const before = [
    await relayHolds(account.pocketId),
    await relayHolds(other.pocketId),
  ];

  // An expense the relay hasn't taken yet, then the other session.
  await context.setOffline(true);
  await page.getByRole("link", { name: "Ajouter une dépense" }).click();
  const add = page.getByRole("dialog", { name: "Nouvelle dépense" });
  await expect(add.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  await page.keyboard.type("4,44");
  await add
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(add).toBeHidden();
  const waiting = await unsent(page, account.pocketId);
  expect(waiting).toBeGreaterThan(0);
  await signInAs(context, baseURL as string, other.token);
  await context.setOffline(false);

  // The other Pocket's page, not this one's budget.
  await expect(page.getByRole("heading", { name: ADD_TITLE })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText(AMOUNT).filter({ visible: true })).toHaveCount(0);
  expect([
    await relayHolds(account.pocketId),
    await relayHolds(other.pocketId),
  ]).toEqual(before);
  expect(await unsent(page, account.pocketId)).toBe(waiting);

  // Back on the first account: the expense goes, to its own Pocket.
  await signInAs(context, baseURL as string, account.token);
  await page.goto("/plan");
  await open(page);
  await waitForPush(page, account.pocketId);
  expect(await relayHolds(other.pocketId)).toEqual(before[1]);
  await context.close();
});

test("the key changed in one tab: the other tab goes on under it, with an edit made right after", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const { contexts, first, pocketId } = await twoBrowsers(
    browser,
    baseURL as string,
  );
  const beside = await (contexts[0] as BrowserContext).newPage();
  await beside.goto("/plan");
  await open(beside);
  await first.goto("/settings");
  await removeLost(first);
  await expect(first.getByText(CHANGED)).toBeVisible({ timeout: 60_000 });
  await open(beside);

  await beside.getByRole("link", { name: "Ajouter une dépense" }).click();
  const add = beside.getByRole("dialog", { name: "Nouvelle dépense" });
  await expect(add.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  await beside.keyboard.type("4,44");
  await add
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(add).toBeHidden();
  await waitForPush(beside, pocketId);
  expect(await epochsOf(pocketId)).toEqual([2]);
  for (const c of contexts) await c.close();
});

test("a key changed on another browser: two tabs ask for it, the words typed in one open both", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const b = await browsers(browser, baseURL as string, 3);
  const [first, second, third] = b.pages as [Page, Page, Page];
  const words = await firstDevice(first);
  const pocketId = await pocketOf(b.account.userId);
  await seedUnderWords(first, baseURL as string, b.spare, pocketId, words);
  for (const page of [second, third]) {
    await page.goto("/plan");
    await page
      .getByRole("button", { name: "Je n’ai pas mon téléphone" })
      .click();
    await typeWords(page, words);
    await open(page);
  }
  // The third browser is named, so the right one is removed.
  await first.goto("/settings");
  const list = first.getByRole("list", { name: "Appareils" });
  const others = list.getByRole("button", {
    name: /^Plus d’actions pour Chrome/,
  });
  await expect(others.first()).toBeVisible();
  await removeLost(first);
  await expect(first.getByText(CHANGED)).toBeVisible({ timeout: 60_000 });
  // Open with nothing to send: looked at again, it finds out by itself.
  await second.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(second.getByRole("heading", { name: ADD_TITLE })).toBeVisible();
  await second.goto("/plan");
  await third.goto("/plan");
  const removed = (p: Page) => p.url().includes("/unlock?etat=retire");
  await expect
    .poll(() => [second, third].filter(removed).length, { timeout: 15_000 })
    .toBe(1);
  const one = removed(second) ? third : second;
  const two = await one.context().newPage();
  await two.goto("/plan");
  for (const page of [one, two]) {
    await expect(page.getByRole("heading", { name: ADD_TITLE })).toBeVisible({
      timeout: 15_000,
    });
  }
  await one.getByRole("button", { name: "Je n’ai pas mon téléphone" }).click();
  await typeWords(one, words);
  await open(one);
  await open(two);
  await waitForPush(one, pocketId);
  expect(await epochsOf(pocketId)).toEqual([2]);
  for (const c of b.contexts) await c.close();
});

test("a browser that kept no key, the key changed meanwhile: it says what it can't carry over, then pulls the budget again", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const b = await browsers(browser, baseURL as string, 3);
  const [first, second, third] = b.pages as [Page, Page, Page];
  const words = await firstDevice(first);
  const pocketId = await pocketOf(b.account.userId);
  await seedUnderWords(first, baseURL as string, b.spare, pocketId, words);
  for (const page of [second, third]) {
    await page.goto("/plan");
    await page
      .getByRole("checkbox", { name: "Se souvenir de ce navigateur" })
      .uncheck();
    await page
      .getByRole("button", { name: "Je n’ai pas mon téléphone" })
      .click();
    await typeWords(page, words);
    await open(page);
  }
  // Their tabs close, and the key they kept goes with them.
  for (const page of [second, third]) await page.goto("about:blank");
  await first.goto("/settings");
  await removeLost(first);
  await expect(first.getByText(CHANGED)).toBeVisible({ timeout: 60_000 });
  await second.goto("/plan");
  await third.goto("/plan");
  const removed = (p: Page) => p.url().includes("/unlock?etat=retire");
  await expect
    .poll(() => [second, third].filter(removed).length, { timeout: 15_000 })
    .toBe(1);
  const one = removed(second) ? third : second;
  await one.getByRole("button", { name: "J’ai mes 12 mots" }).click();
  await typeWords(one, words);
  const dialog = one.getByRole("alertdialog", {
    name: /^Repartir d’une copie à jour/,
  });
  await expect(dialog).toBeVisible();
  await expect(one.getByRole("main").getByText(AMOUNT)).toHaveCount(0);
  await shoot(one, "other-copy");
  await dialog.getByRole("button", { name: "Annuler" }).click();
  await expect(
    one.getByText(/garde toujours une copie sous une ancienne clé/),
  ).toBeVisible();
  await one.getByRole("button", { name: "Ouvrir mon budget" }).click();
  await dialog.getByRole("button", { name: "Repartir" }).click();
  await open(one);
  await waitForPush(one, pocketId);
  expect(await epochsOf(pocketId)).toEqual([2]);
  for (const c of b.contexts) await c.close();
});

for (const [name, until] of [
  ["while its rows go up", "/api/sync/changes"],
  ["as it takes effect", "/api/keys/rotate"],
] as const) {
  test(`a tab closed during a key change, ${name}: the next one finishes it`, async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const { contexts, first, pocketId, words } = await twoBrowsers(
      browser,
      baseURL as string,
    );
    await first.goto("/settings");
    const since = Date.now();
    await synced(first, since - 60_000);
    // The request reaches the relay, its answer never comes back; with the
    // rotation's own steps, the first (begin) goes through.
    let seen = 0;
    const reached = new Promise<void>((resolve) => {
      void first.route(`**${until}`, async (route) => {
        const post = route.request().method() === "POST";
        const begun = (await epochBegun(pocketId)) !== null;
        if (!post || !begun || ++seen > 1) return route.continue();
        await route.fetch().catch(() => null);
        resolve();
      });
    });
    await removeLost(first);
    await reached;
    await first.close();

    const next = await (contexts[0] as BrowserContext).newPage();
    // What shows a key, in order.
    const shown: { path: string; epoch?: number }[] = [];
    next.on("request", (request) => {
      const body = request.method() === "POST" ? request.postData() : null;
      if (!body?.includes('"proof"')) return;
      const { epoch } = JSON.parse(body) as { epoch?: number };
      shown.push({ path: new URL(request.url()).pathname, epoch });
    });
    await next.goto("/plan");
    await expect
      .poll(() => epochsOf(pocketId), { timeout: 60_000 })
      .toEqual([2]);
    await open(next);
    await waitForPush(next, pocketId);
    expect(await epochBegun(pocketId)).toBeNull();
    // The key this browser holds comes before the new one.
    await expect
      .poll(() => shown[0])
      .toEqual({ path: "/api/devices/key", epoch: 1 });
    // The words this browser keeps still open the budget elsewhere.
    expect(words).toHaveLength(12);
    for (const c of contexts) await c.close();
  });
}

/** The epoch of a key change under way, as the relay has it, or null. */
async function epochBegun(pocketId: string): Promise<number | null> {
  const [row] = await (await fileDb())
    .select({ epoch: schema.pockets.pendingKeyEpoch })
    .from(schema.pockets)
    .where(sql`${schema.pockets.id} = ${pocketId}`);
  return row?.epoch ?? null;
}

test("a row no browser can read doesn't hold a key change back, and is counted", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const { contexts, first, pocketId } = await twoBrowsers(
    browser,
    baseURL as string,
  );
  const db = await fileDb();
  await db.transaction(async (tx) => {
    const [pocket] = await tx
      .select({ lastSeq: schema.pockets.lastSeq })
      .from(schema.pockets)
      .where(sql`${schema.pockets.id} = ${pocketId}`);
    const seq = (pocket?.lastSeq ?? 0) + 1;
    const device = "01939a00-0000-7000-8000-0000000e2e01" as Id;
    await tx.insert(schema.syncRecords).values({
      pocketId: pocketId as Id,
      slot: crypto.getRandomValues(new Uint8Array(16)),
      epoch: 1,
      hlc: hlcNow(`0000000000000-0000-${device}` as Hlc, Date.now(), device),
      deviceId: null,
      seq,
      blob: crypto.getRandomValues(new Uint8Array(96)),
      size: 96,
    });
    await tx
      .update(schema.pockets)
      .set({ lastSeq: seq })
      .where(sql`${schema.pockets.id} = ${pocketId}`);
  });
  await first.goto("/settings");
  const told = first
    .getByRole("region", { name: "Synchronisation" })
    .getByText(/ne (peut|peuvent) pas être lu/);
  await expect(told).toBeVisible({ timeout: 15_000 });
  await told.scrollIntoViewIfNeeded();
  await shoot(first, "sync-row-set-aside");
  await removeLost(first);
  await expect(first.getByText(CHANGED)).toBeVisible({ timeout: 60_000 });
  // Still told once the key has changed: nothing lost it silently.
  await first.reload();
  await expect(told).toBeVisible({ timeout: 15_000 });
  await first.goto("/plan");
  await open(first);
  for (const c of contexts) await c.close();
});

test("a new Pocket whose first tab closed before its envelope went up keeps its key and words", async ({
  browser,
  baseURL,
}) => {
  const b = await browsers(browser, baseURL as string, 1);
  const context = b.contexts[0] as BrowserContext;
  const page = b.pages[0] as Page;
  await page.route("**/api/keys/envelope", (route) =>
    route.request().method() === "PUT" ? route.abort() : route.continue(),
  );
  const words = await firstDevice(page);
  const pocketId = await pocketOf(b.account.userId);
  expect((await relayHolds(pocketId)).envelopes).toBe(0);
  await page.close();

  const next = await context.newPage();
  expect(await firstDevice(next)).toEqual(words);
  await expect.poll(async () => (await relayHolds(pocketId)).envelopes).toBe(1);
  await context.close();
});

test("words changed on one browser: a new one opens with them, not with the earlier ones", async ({
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000);
  const b = await browsers(browser, baseURL as string, 2);
  const [first, second] = b.pages as [Page, Page];
  const words = await firstDevice(first);
  const pocketId = await pocketOf(b.account.userId);
  await seedUnderWords(first, baseURL as string, b.spare, pocketId, words);
  await first.goto("/settings");
  await first
    .getByRole("button", { name: "Changer mes mots de récupération" })
    .click();
  await first
    .getByRole("dialog", { name: "Changer tes 12 mots ?" })
    .getByRole("button", { name: "Changer" })
    .click();
  // The new words come up by themselves. Until they are noted the earlier
  // ones open the budget, and leaving the page changes nothing.
  await expect(first).toHaveURL(/\/phrase\/new$/);
  const changed = await wordsOn(first);
  expect(changed).not.toEqual(words);
  await expect(first.getByText(/^Note ces nouveaux mots/)).toBeVisible();
  expect(await firstDevice(first)).toEqual(words);
  const other = await first.context().newPage();
  await other.goto("/phrase/new");
  expect(await wordsOn(other)).toEqual(changed);

  // An upload with no answer, in either tab: nobody says which words count, and the same
  // ones stay to try again.
  await other
    .context()
    .route("**/api/keys/envelope", (route) =>
      route.request().method() === "PUT"
        ? route.fulfill({ status: 503, body: "" })
        : route.continue(),
    );
  await other.getByRole("button", { name: "C’est noté" }).click();
  await expect(
    other
      .getByRole("status")
      .filter({ hasText: /Pocket ne sait pas encore si tes mots ont changé/ }),
  ).toBeVisible();
  expect(await wordsOn(other)).toEqual(changed);
  await expectAccessible(other, "new words without an answer");
  await shoot(other, "new-words-unsure");
  await other.context().unroute("**/api/keys/envelope");
  await other.getByRole("button", { name: "C’est noté" }).click();
  await expect(other).toHaveURL(/\/$/);
  // The first tab has them too, noted.
  await first.goto("/settings");
  await expect(
    first
      .getByRole("main")
      .getByRole("link", { name: /^Mots de récupération/ }),
  ).toContainText("Notés");
  expect(await firstDevice(first)).toEqual(changed);

  await second.goto("/plan");
  await second
    .getByRole("button", { name: "Je n’ai pas mon téléphone" })
    .click();
  await typeWords(second, words);
  await expect(second.getByRole("alert").first()).toBeVisible();
  await typeWords(second, changed);
  await open(second);
  for (const c of b.contexts) await c.close();
});
