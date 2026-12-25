// Leaving with the browser's store (design §8.5; plan, Task WT1 and the
// wave LB follow-ups): a change the relay hasn't taken is never wiped by a
// sign-out without _SUPPRIMER_ typed (Review Focus 4), and the 401 a
// deletion brings on itself doesn't skip _Supprimer aussi les données de ce
// navigateur ?_ for /connexion. On the example world, its store unlocked.
import type { Page } from "@playwright/test";
import { browserBack, expect, openSettings, test } from "./fixtures";
import { shoot } from "./keys-kit";
import { createE2eAccount, sessionState } from "./session";
import {
  quietWorld,
  relayState,
  unlockStore,
  unsent,
  waitForPush,
} from "./store";
import { E2E_DATA_KEY, seedEncrypted } from "./world";

const NNB = " ";
const UNSENT_ONE =
  "1 modification n’est pas encore envoyée. Attends d’être en ligne pour l’envoyer, sinon elle sera effacée avec le reste.";

/** Whether this browser still holds the Pocket's store. */
async function storeKept(page: Page, pocketId: string): Promise<boolean> {
  return page.evaluate(
    async (name) => (await indexedDB.databases()).some((d) => d.name === name),
    `pocket-store-${pocketId}`,
  );
}

test("a change the relay hasn't taken: Se déconnecter asks for SUPPRIMER, the copy stays until then", async ({
  app: page,
  account,
}) => {
  // The relay takes no push: the change stays in this browser's outbox.
  await page.route("**/api/sync/changes", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 503, body: "" })
      : route.continue(),
  );
  await page.getByRole("link", { name: "Ajouter une dépense" }).click();
  const add = page.getByRole("dialog", { name: "Nouvelle dépense" });
  await expect(add.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  await page.keyboard.type("4,44");
  await add
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(add).toBeHidden();

  await page.goto("/settings");
  const section = page.getByRole("region", { name: "Compte Google" });
  const openSignOut = async () => {
    await section
      .getByRole("button", { name: "Se déconnecter", exact: true })
      .click();
    const dialog = page.getByRole("alertdialog", {
      name: `Se déconnecter${NNB}?`,
    });
    await expect(dialog.getByText(UNSENT_ONE)).toBeVisible();
    return dialog;
  };

  let dialog = await openSignOut();
  const signOut = dialog.getByRole("button", { name: "Se déconnecter" });
  await expect(signOut).toBeDisabled();
  await dialog.getByRole("button", { name: "Annuler" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/settings$/);
  expect(await storeKept(page, account.pocketId)).toBe(true);

  dialog = await openSignOut();
  await dialog.getByLabel("Écris SUPPRIMER pour confirmer").fill("SUPPRIMER");
  await dialog.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/connexion$/);
  expect(await storeKept(page, account.pocketId)).toBe(false);
});

test("online, Se déconnecter sends the unsent change first, then signs out without SUPPRIMER (design §8.5)", async ({
  app: page,
  account,
}) => {
  // The relay refuses pushes until the dialog opens: the change waits.
  let refuse = true;
  const sending = gate();
  await page.route("**/api/sync/changes", async (route) => {
    if (route.request().method() === "POST") {
      if (refuse) return route.fulfill({ status: 503, body: "" });
      await sending.wait;
    }
    await route.continue();
  });
  await page.getByRole("link", { name: "Ajouter une dépense" }).click();
  const add = page.getByRole("dialog", { name: "Nouvelle dépense" });
  await expect(add.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  await page.keyboard.type("5,55");
  await add
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(add).toBeHidden();
  await page.goto("/settings");
  await expect.poll(() => unsent(page, account.pocketId)).toBe(1);

  refuse = false;
  await page
    .getByRole("region", { name: "Compte Google" })
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  const dialog = page.getByRole("alertdialog", {
    name: `Se déconnecter${NNB}?`,
  });
  const signOut = dialog.getByRole("button", { name: "Se déconnecter" });
  try {
    await dialog.getByLabel("Écris SUPPRIMER pour confirmer").focus();
    await expect(signOut).toBeDisabled();
  } finally {
    sending.release();
  }
  await expect(signOut).toBeEnabled();
  await expect(dialog.getByText(UNSENT_ONE)).toBeHidden();
  await expect(dialog.getByLabel("Écris SUPPRIMER pour confirmer")).toHaveCount(
    0,
  );
  expect(
    (await relayState(account.pocketId))
      .all("transaction")
      .some((t) => t.amount === 555),
  ).toBe(true);
  await expect(dialog.getByRole("button", { name: "Annuler" })).toBeFocused();
  await signOut.click();
  await expect(page).toHaveURL(/\/connexion$/);
  expect(await storeKept(page, account.pocketId)).toBe(false);
});

test("deleting the account: a sync's 401 meanwhile doesn't skip the question for /connexion", async ({
  page,
  account,
}) => {
  await page.goto("/settings");
  const removal = gate(),
    requested = gate();
  await page.route("**/api/me/delete", async (route) => {
    requested.release();
    await removal.wait;
    await route.continue();
  });
  await page.getByRole("button", { name: "Supprimer mon compte" }).click();
  const dialog = page.getByRole("alertdialog", {
    name: `Supprimer ton compte${NNB}?`,
  });
  await dialog.getByLabel("Écris SUPPRIMER pour confirmer").fill("SUPPRIMER");
  await dialog.getByRole("button", { name: "Supprimer" }).click();
  try {
    await requested.wait;
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog:modal")).toBeVisible();
  } finally {
    removal.release();
  }
  const local = page.getByRole("alertdialog", {
    name: `Supprimer aussi les données de ce navigateur${NNB}?`,
  });
  await expect(local).toBeVisible();

  // Back online (or the tab shown again): a sync, which the ended session
  // refuses.
  const refused = page.waitForResponse(
    (r) => r.url().includes("/api/sync/changes") && r.status() === 401,
  );
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await refused;
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/\/settings$/);
  await expect(local).toBeVisible();

  // Garder: the copy stays, and the browser signs in again.
  await local.getByRole("button", { name: "Garder" }).click();
  await expect(page).toHaveURL(/\/connexion$/);
  expect(await storeKept(page, account.pocketId)).toBe(true);
});

test("sign-out stays disabled from the first frame while the browser is still opening", async ({
  app: page,
  account,
}) => {
  await page.route("**/api/sync/changes", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 503, body: "" })
      : route.continue(),
  );
  await page.getByRole("link", { name: "Ajouter une dépense" }).click();
  const add = page.getByRole("dialog", { name: "Nouvelle dépense" });
  await expect(add.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  await page.keyboard.type("5,67");
  await add
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(add).toBeHidden();
  await expect.poll(() => unsent(page, account.pocketId)).toBe(1);

  // The preceding tab hasn't handed off its lock yet. Watch every
  // committed frame, including a brief enabled state before the count.
  await page.addInitScript((id) => {
    void navigator.locks.request(
      `pocket-store-${id}`,
      () =>
        new Promise<void>((release) =>
          window.addEventListener("release-tab", () => release(), {
            once: true,
          }),
        ),
    );
    new MutationObserver(() => {
      if (
        document.querySelector(
          '[role="alertdialog"] button[type="submit"]:enabled',
        )
      )
        document.documentElement.dataset.earlySignOut = "yes";
    }).observe(document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled"],
    });
  }, account.pocketId);
  await page.goto("/settings");
  await page
    .getByRole("region", { name: "Compte Google" })
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  const dialog = page.getByRole("alertdialog", {
    name: `Se déconnecter${NNB}?`,
  });
  await expect(dialog).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await navigator.locks.query()).pending?.some((lock) =>
          lock.name?.startsWith("pocket-store-"),
        ),
      ),
    )
    .toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("release-tab")));
  await expect(dialog.getByText(UNSENT_ONE)).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Se déconnecter" }),
  ).toBeDisabled();
  expect(
    await page.locator("html").getAttribute("data-early-sign-out"),
  ).toBeNull();
  expect(await unsent(page, account.pocketId)).toBe(1);
});

function gate() {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait, release };
}

for (const everywhere of [false, true]) {
  const name = everywhere ? "Se déconnecter partout" : "Se déconnecter";
  test(`${name} stays modal until the confirmed logout finishes`, async ({
    page,
    account,
  }) => {
    const held = gate();
    const started = gate();
    let requests = 0;
    await page.route(
      everywhere ? "**/api/auth/logout-all" : "**/api/auth/logout",
      async (route) => {
        requests++;
        started.release();
        await held.wait;
        await route.continue();
      },
    );
    await openSettings(page);
    const open = page.getByRole("button", { name, exact: true });
    const dialog = page.getByRole("alertdialog");
    await open.click();
    await expect(dialog.getByRole("button", { name: "Annuler" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
    expect(requests).toBe(0);
    await open.click();
    await dialog.getByRole("button", { name: "Se déconnecter" }).click();
    try {
      await started.wait;
      await expect(
        dialog.getByRole("button", { name: "Annuler" }),
      ).toBeDisabled();
      await page.mouse.click(2, 2);
      await expect(dialog).toBeVisible();
      if (everywhere)
        await dialog.evaluate((el) => (el as HTMLDialogElement).requestClose());
      else await page.keyboard.press("Escape");
      await expect(page.locator("dialog:modal")).toBeVisible({ timeout: 1000 });
      const select = page.getByRole("combobox", { name: "Compte par défaut" });
      await select.focus();
      await expect(select).not.toBeFocused();
      expect(await storeKept(page, account.pocketId)).toBe(true);
    } finally {
      held.release();
    }
    await expect(page).toHaveURL(/\/connexion$/);
    expect(await storeKept(page, account.pocketId)).toBe(false);
    expect(requests).toBe(1);
  });
}

test("a later default account edit from another tab survives a held logout", async ({
  page,
  baseURL,
  account: visitor,
  context,
}) => {
  const account = await createE2eAccount({ sessions: 2 });
  const owner = async (token: string) => {
    await context.addCookies(sessionState(baseURL ?? "", token).cookies);
    await unlockStore(page, account.pocketId);
  };
  await seedEncrypted(account.pocketId, E2E_DATA_KEY, quietWorld([]));
  await owner(account.token);
  const version = () =>
    page.evaluate(
      async (id) =>
        (await indexedDB.databases()).find(
          (db) => db.name === `pocket-store-${id}`,
        )?.version,
      account.pocketId,
    );
  const held = gate(),
    sync = gate(),
    started = gate();
  const remote = async () => {
    const s = await relayState(account.pocketId);
    return s
      .all("account")
      .find((a) => a.id === s.all("settings")[0]?.defaultAccountId)?.name;
  };
  await context.route("**/api/sync/changes", async (route) => {
    if (route.request().method() === "POST") await sync.wait;
    await route.continue();
  });
  await page.route("**/api/auth/logout", async (route) => {
    started.release();
    await held.wait;
    await route.continue();
  });
  await page.goto("/settings");
  const other = await context.newPage();
  await other.goto("/settings");
  const select = other.getByRole("combobox", { name: "Compte par défaut" });
  await expect(select).toBeEnabled();
  const previousVersion = await version();
  expect(previousVersion).toBeDefined();
  await page
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Se déconnecter" })
    .click();
  try {
    await started.wait;
    await select.selectOption({ label: "Espèces" });
    await expect.poll(() => unsent(page, account.pocketId)).toBe(1);
    expect(await remote()).toBe("Compte courant");
    held.release();
    await expect(page).toHaveURL(/\/connexion$/);
  } finally {
    held.release();
    sync.release();
  }
  expect(await remote()).toBe("Compte courant");
  expect(await storeKept(page, account.pocketId)).toBe(true);
  expect(await unsent(page, account.pocketId)).toBe(1);
  expect(await version()).toBe(previousVersion);
  await other.close();
  // Only encrypted data stays, without this Pocket's remembered key.
  expect(
    await page.evaluate(async (id) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open("pocket-keys");
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      try {
        return await new Promise<number>((resolve, reject) => {
          const req = db.transaction("keys").objectStore("keys").count(id);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
      } finally {
        db.close();
      }
    }, account.pocketId),
  ).toBe(0);
  // Another signed-in Pocket opens its own settings, leaving the
  // signed-out Pocket's edit untouched.
  await context.addCookies(sessionState(baseURL ?? "", visitor.token).cookies);
  await page.goto("/settings");
  const current = page.getByRole("combobox", { name: "Compte par défaut" });
  await expect(current).toBeEnabled();
  await expect(current.locator("option:checked")).toHaveText("Compte courant");
  expect(await unsent(page, account.pocketId)).toBe(1);
  expect(await remote()).toBe("Compte courant");
  // Returning with a fresh session and the same Pocket key can send it.
  await owner(account.tokens[1] ?? "");
  await page.goto("/settings");
  // The page, the key and the first sync: seconds on a busy machine.
  await expect.poll(remote, { timeout: 20_000 }).toBe("Espèces");
  await expect.poll(() => unsent(page, account.pocketId)).toBe(0);
});

test("failed logout can be retried", async ({ page, account }) => {
  let calls = 0;
  await page.route("**/api/auth/logout", (route) =>
    ++calls === 1
      ? route.fulfill({ status: 503, body: "{}" })
      : route.continue(),
  );
  await openSettings(page);
  const open = page.getByRole("button", {
    name: "Se déconnecter",
    exact: true,
  });
  const dialog = page.getByRole("alertdialog");
  await open.click();
  await dialog.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(dialog).toBeHidden();
  expect(await storeKept(page, account.pocketId)).toBe(true);
  await open.click();
  await dialog.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/connexion$/);
  expect(await storeKept(page, account.pocketId)).toBe(false);
  expect(calls).toBe(2);
});

test("Back during sign-out preserves a later expense on the previous page", async ({
  app: page,
  account,
}) => {
  const started = gate(),
    held = gate(),
    sync = gate();
  const remote = async () =>
    (await relayState(account.pocketId))
      .all("transaction")
      .filter((t) => t.amount === 1763);
  await page.route("**/api/auth/logout", async (route) => {
    started.release();
    await held.wait;
    await route.continue();
  });
  await page.route("**/api/sync/changes", async (route) => {
    if (route.request().method() === "POST") await sync.wait;
    await route.continue();
  });
  await page.getByRole("link", { name: "Réglages", exact: true }).click();
  await page
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Se déconnecter" })
    .click();
  try {
    await started.wait;
    await page.goBack();
    await page.getByRole("link", { name: "Ajouter une dépense" }).click();
    const add = page.getByRole("dialog", { name: "Nouvelle dépense" });
    await expect(add.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
    await page.keyboard.type("17,63");
    await add
      .getByRole("listbox", { name: "C’était quoi ?" })
      .getByRole("option", { name: /^Sans nom, hors plan/ })
      .click();
    await expect(add).toBeHidden();
    await expect.poll(() => unsent(page, account.pocketId)).toBe(1);
    expect(await remote()).toHaveLength(0);
    held.release();
    await expect(page).toHaveURL(/\/connexion$/);
  } finally {
    held.release();
    sync.release();
  }
  expect(await unsent(page, account.pocketId)).toBe(1);
  expect(await remote()).toHaveLength(0);
});

test("choosing Supprimer keeps Garder unavailable until the local wipe finishes", async ({
  page,
  account,
}) => {
  await openSettings(page);
  await page.getByRole("button", { name: "Supprimer mon compte" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByLabel("Écris SUPPRIMER pour confirmer").fill("SUPPRIMER");
  await dialog.getByRole("button", { name: "Supprimer" }).click();
  // The next question: the first dialog, inert, may still be leaving.
  const local = page.getByRole("alertdialog", {
    name: "Supprimer aussi les données de ce navigateur",
  });
  const keep = local.getByRole("button", { name: "Garder" });
  await expect(keep).toBeFocused();
  // Keep the database open as a suspended second tab would.
  await page.evaluate(
    (id) =>
      new Promise<void>((resolve, reject) => {
        const req = indexedDB.open(`pocket-store-${id}`);
        req.onsuccess = () => {
          window.addEventListener("release-store", () => req.result.close(), {
            once: true,
          });
          resolve();
        };
        req.onerror = () => reject(req.error);
      }),
    account.pocketId,
  );
  try {
    await local.getByRole("button", { name: "Supprimer" }).click();
    await expect(keep).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog:modal")).toBeVisible();
  } finally {
    await page.evaluate(() => window.dispatchEvent(new Event("release-store")));
  }
  await expect(page).toHaveURL(/\/connexion$/);
  expect(await storeKept(page, account.pocketId)).toBe(false);
});

/** This page's browser refuses to delete a database, until `allow-delete`. */
const refuseDeletes = (page: Page) =>
  page.evaluate(() => {
    const own = IDBFactory.prototype.deleteDatabase;
    IDBFactory.prototype.deleteDatabase = () => {
      throw new DOMException("refused", "UnknownError");
    };
    window.addEventListener(
      "allow-delete",
      () => {
        IDBFactory.prototype.deleteDatabase = own;
      },
      { once: true },
    );
  });

test("deleting this browser's data: a deletion that fails stays asked with why, and goes on the next try, a turn-off still being checked or not", async ({
  page,
  account,
}) => {
  await openSettings(page);
  await page.evaluate(
    ([key, mark]) => localStorage.setItem(key as string, mark as string),
    [
      `pocket.turnedOffHere.${account.pocketId}`,
      JSON.stringify({
        homeId: account.pocketId,
        homeLabel: "Pixel 8",
        pulledSeq: null,
        kept: false,
      }),
    ],
  );
  await page.getByRole("button", { name: "Supprimer mon compte" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByLabel("Écris SUPPRIMER pour confirmer").fill("SUPPRIMER");
  await dialog.getByRole("button", { name: "Supprimer" }).click();
  const local = page.getByRole("alertdialog", {
    name: "Supprimer aussi les données de ce navigateur",
  });
  await expect(local.getByRole("button", { name: "Garder" })).toBeFocused();
  await refuseDeletes(page);
  const remove = local.getByRole("button", { name: "Supprimer" });
  await remove.click();
  await expect(local.getByRole("alert")).toHaveText(
    "Les données de ce navigateur n’ont pas pu être effacées. Réessaie.",
  );
  await expect(page).toHaveURL(/\/settings$/);
  await shoot(page, "delete-local-failed");

  await page.evaluate(() => window.dispatchEvent(new Event("allow-delete")));
  await remove.click();
  await expect(page).toHaveURL(/\/connexion$/);
  expect(await storeKept(page, account.pocketId)).toBe(false);
  // Everything went: nothing to say on the sign-in page.
  await expect(page.getByText(/entièrement effacé/)).toHaveCount(0);
});

test("a sign-out that couldn't empty the browser says so on the sign-in page, once", async ({
  page,
  account,
}) => {
  await openSettings(page);
  await waitForPush(page, account.pocketId);
  await refuseDeletes(page);
  await page
    .getByRole("region", { name: "Compte Google" })
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await page
    .getByRole("alertdialog", { name: `Se déconnecter${NNB}?` })
    .getByRole("button", { name: "Se déconnecter" })
    .click();
  await expect(page).toHaveURL(/\/connexion$/);
  const said = page.getByText(
    "Ton budget n’a pas pu être entièrement effacé de ce navigateur. Reconnecte-toi, puis déconnecte-toi à nouveau.",
  );
  await expect(said).toBeVisible();
  await shoot(page, "sign-in-wipe-failed");
  await page.reload();
  await expect(page.getByText("Google ne répond pas.")).toBeVisible();
  await expect(said).toHaveCount(0);
});

test("a tab closed while the browser is being emptied: the next page finishes it", async ({
  page,
  account,
}) => {
  await openSettings(page);
  await waitForPush(page, account.pocketId);
  // A deletion that never ends in this tab.
  await page.evaluate(() => {
    IDBFactory.prototype.deleteDatabase = () =>
      new EventTarget() as IDBOpenDBRequest;
  });
  await page
    .getByRole("region", { name: "Compte Google" })
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  const out = page.waitForResponse("**/api/auth/logout");
  await page
    .getByRole("alertdialog", { name: `Se déconnecter${NNB}?` })
    .getByRole("button", { name: "Se déconnecter" })
    .click();
  await out;
  await expect.poll(() => marked(page)).toBe(true);
  // The browser, as a page without the app sees it.
  const beside = await page.context().newPage();
  await beside.goto("/api/health");
  await page.close();
  expect(await marked(beside)).toBe(true);
  expect(await storeKept(beside, account.pocketId)).toBe(true);

  const next = await beside.context().newPage();
  await next.goto("/plan");
  await expect(next).toHaveURL(/\/connexion/);
  await expect.poll(() => storeKept(beside, account.pocketId)).toBe(false);
  await expect.poll(() => marked(beside)).toBe(false);
});

for (const reached of [true, false]) {
  test(`a tab closed before the sign-out answered, which ${reached ? "reached the server: the next page empties the browser" : "never reached it: nothing is erased"}`, async ({
    page,
    account,
  }) => {
    await openSettings(page);
    await waitForPush(page, account.pocketId);
    // Its answer never comes; what is held in the network would leave as the
    // tab closes, so one that never reaches the server is held in the page.
    if (reached)
      await page.route("**/api/auth/logout", async (route) => {
        await route.fetch();
      });
    else
      await page.evaluate(() => {
        const own = window.fetch;
        window.fetch = (input, init) =>
          String(input instanceof Request ? input.url : input).endsWith(
            "/api/auth/logout",
          )
            ? new Promise(() => {})
            : own(input, init);
      });
    const out = reached ? page.waitForRequest("**/api/auth/logout") : null;
    await page
      .getByRole("region", { name: "Compte Google" })
      .getByRole("button", { name: "Se déconnecter", exact: true })
      .click();
    await page
      .getByRole("alertdialog", { name: `Se déconnecter${NNB}?` })
      .getByRole("button", { name: "Se déconnecter" })
      .click();
    await out;
    const beside = await page.context().newPage();
    await beside.goto("/api/health");
    await expect.poll(() => marked(beside)).toBe(true);
    if (reached)
      await expect
        .poll(async () => (await beside.request.get("/api/me")).status())
        .toBe(401);
    await page.close();
    expect(await storeKept(beside, account.pocketId)).toBe(true);

    const next = await beside.context().newPage();
    if (reached) {
      // It can't empty the browser at once: said there.
      await next.addInitScript(() => {
        IDBFactory.prototype.deleteDatabase = () => {
          throw new DOMException("refused", "UnknownError");
        };
      });
      await next.goto("/plan");
      await expect(next).toHaveURL(/\/connexion/);
      await expect(
        next.getByText(
          /^Ton budget est resté sur ce navigateur\. Reconnecte-toi/,
        ),
      ).toBeVisible();
      await shoot(next, "sign-in-wipe-kept");
    } else {
      await next.goto("/plan");
      await expect(next.locator("[data-local-store]")).toHaveAttribute(
        "data-local-store",
        "ready",
      );
      expect(await storeKept(beside, account.pocketId)).toBe(true);
    }
    await expect.poll(() => marked(beside)).toBe(false);
  });
}

/** Asks for the sign-out, which fails for the page: `reached`, its answer alone is lost. */
async function failedSignOut(page: Page, reached: boolean) {
  await page.context().route("**/api/auth/logout", async (route) => {
    if (reached) await route.fetch();
    await route.fulfill({ status: 503, body: "" });
  });
  await page
    .context()
    .route("**/api/me", (route) => route.fulfill({ status: 503, body: "" }));
  await page
    .getByRole("region", { name: "Compte Google" })
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await page
    .getByRole("alertdialog", { name: `Se déconnecter${NNB}?` })
    .getByRole("button", { name: "Se déconnecter" })
    .click();
  await expect(
    page.getByText("Pocket ne répond pas. Réessaie dans un moment."),
  ).toBeVisible();
  expect(await marked(page)).toBe(true);
  await page.context().unroute("**/api/me");
  await page.context().unroute("**/api/auth/logout");
}

const marked = (page: Page) =>
  page.evaluate(() => localStorage.getItem("pocket.wiping") !== null);

/** The session over, the page opened next: this browser still has the budget. */
async function expiresAndKeeps(
  page: Page,
  pocketId: string,
  left: number,
  said = false,
) {
  await page.context().clearCookies();
  const next = await page.context().newPage();
  await next.goto("/plan");
  await expect(next).toHaveURL(/\/connexion/);
  await expect(next.getByText("Google ne répond pas.")).toBeVisible();
  expect(await storeKept(next, pocketId)).toBe(true);
  expect(await unsent(next, pocketId)).toBe(left);
  await expect(
    next.getByText(/resté sur ce navigateur\. Reconnecte-toi/),
  ).toHaveCount(said ? 1 : 0);
  await expect(next.getByText(/entièrement effacé/)).toHaveCount(0);
}

for (const [reached, way] of [
  [false, "a sync"],
  [false, "an edit not sent"],
  [true, "an edit not sent"],
] as const) {
  test(`a sign-out that ${reached ? "landed unheard" : "failed"}, then ${way}: ${reached ? "the budget stays, and the next page says so" : "a session that expires later empties nothing"}`, async ({
    page,
    account,
  }) => {
    await openSettings(page);
    await waitForPush(page, account.pocketId);
    // A second tab of the same browser, open all along.
    const other = await page.context().newPage();
    await openSettings(other);
    // A tab still loading as the session ends leaves for the sign-in page.
    for (const tab of [page, other]) await tab.waitForLoadState("networkidle");
    const edited = way !== "a sync";
    if (edited)
      await page
        .context()
        .route("**/api/sync/changes**", (route) =>
          route.fulfill({ status: 503, body: "" }),
        );
    await failedSignOut(page, reached);
    if (edited)
      await other
        .getByRole("combobox", { name: "Compte par défaut" })
        .selectOption({ label: "Espèces" });
    // Back in view, a tab syncs.
    else
      await expect(async () => {
        for (const tab of [page, other])
          await tab.evaluate(() =>
            document.dispatchEvent(new Event("visibilitychange")),
          );
        expect(await marked(page)).toBe(false);
      }).toPass();
    if (edited) await expect.poll(() => unsent(page, account.pocketId)).toBe(1);
    // An edit alone leaves the mark: the page opened next says what it kept.
    const said = await marked(page);
    if (!edited || reached) expect(said).toBe(edited);
    await expiresAndKeeps(page, account.pocketId, edited ? 1 : 0, said);
  });
}

test("a sign-out that landed unheard, then a new sign-in: the budget in use stays", async ({
  page,
  baseURL,
  context,
}) => {
  const account = await createE2eAccount({ sessions: 2 });
  await seedEncrypted(account.pocketId, E2E_DATA_KEY, quietWorld([]));
  await context.addCookies(sessionState(baseURL ?? "", account.token).cookies);
  await unlockStore(page, account.pocketId);
  await openSettings(page);
  await waitForPush(page, account.pocketId);
  await failedSignOut(page, true);
  // The new session is another device's.
  await context.addCookies(
    sessionState(baseURL ?? "", account.tokens[1] ?? "").cookies,
  );
  // Nobody can say as the next page opens: it goes on, and works.
  await context.route("**/api/me", (route) =>
    route.fulfill({ status: 503, body: "" }),
  );
  const next = await context.newPage();
  await openSettings(next);
  await expect.poll(() => marked(next)).toBe(false);
  await context.unroute("**/api/me");
  await next.goto("/plan");
  await expect(next.locator("[data-local-store]")).toHaveAttribute(
    "data-local-store",
    "ready",
  );
  expect(await storeKept(next, account.pocketId)).toBe(true);
  await expiresAndKeeps(next, account.pocketId, 0);
});

test("the sign-out dialog's file gone with an earlier version: the page is offered anew", async ({
  page,
}) => {
  let gone = 0;
  await page.route("**/_next/static/**/*.js", async (route) => {
    const res = await route.fetch();
    // What only the dialogs that delete this browser's copy say.
    if (!/ments gard/.test(await res.text()))
      return route.fulfill({ response: res });
    gone++;
    return route.fulfill({ status: 404, body: "" });
  });
  await openSettings(page);
  await page
    .getByRole("region", { name: "Compte Google" })
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await expect(
    page.getByText("Pocket a changé de version. Recharge la page."),
  ).toBeVisible();
  expect(gone).toBeGreaterThan(0);
  await shoot(page, "sign-out-file-gone");
  // A script may still be on its way through the handler.
  await page.unrouteAll({ behavior: "wait" });
  await page.getByRole("button", { name: "Recharger" }).click();
  await page
    .getByRole("region", { name: "Compte Google" })
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
});

test("Back closes the dialog open over the page, asking about what was typed in it (WB-30, WB-31)", async ({
  app: page,
}) => {
  await page.getByRole("link", { name: "Réglages", exact: true }).click();
  await expect(page).toHaveURL(/\/settings/);
  const here = page.url();
  const dialog = page.getByRole("dialog");
  const name = dialog.getByLabel("Nom de l’appareil");
  const question = page.getByRole("alertdialog", {
    name: `Abandonner les modifications${NNB}?`,
  });
  const open = async () => {
    await page
      .getByRole("region", { name: "Appareils" })
      .getByRole("button", { name: /^Plus d’actions pour/ })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "Renommer" }).click();
    await expect(dialog).toBeVisible();
  };

  // Nothing typed: Back closes it, the page stays.
  await open();
  await browserBack(page);
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(here);

  // Typed: it asks; Back again is _Continuer_, and nothing is lost.
  await open();
  await name.fill("Jardin");
  await browserBack(page);
  await expect(question).toBeVisible();
  await browserBack(page);
  await expect(question).toBeHidden();
  await expect(name).toHaveValue("Jardin");
  await browserBack(page);
  await question.getByRole("button", { name: "Abandonner" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(here);

  // Nothing is open any more: Back is the browser's again.
  await page.goBack();
  await expect(page).not.toHaveURL(/\/settings/);
});
