// Leaving with the browser's store (design §8.5; plan, Task WT1 and the
// wave LB follow-ups): a change the relay hasn't taken is never wiped by a
// sign-out without _SUPPRIMER_ typed (Review Focus 4), and the 401 a
// deletion brings on itself doesn't skip _Supprimer aussi les données de ce
// navigateur ?_ for /connexion. On the example world, its store unlocked.
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { relayState, unsent } from "./store";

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
  await page.route("**/api/sync/changes", (route) =>
    refuse && route.request().method() === "POST"
      ? route.fulfill({ status: 503, body: "" })
      : route.continue(),
  );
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
  await signOut.click();
  await expect(page).toHaveURL(/\/connexion$/);
  expect(await storeKept(page, account.pocketId)).toBe(false);
});

test("deleting the account: a sync's 401 meanwhile doesn't skip the question for /connexion", async ({
  page,
  account,
}) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Supprimer mon compte" }).click();
  const dialog = page.getByRole("alertdialog", {
    name: `Supprimer ton compte${NNB}?`,
  });
  await dialog.getByLabel("Écris SUPPRIMER pour confirmer").fill("SUPPRIMER");
  await dialog.getByRole("button", { name: "Supprimer" }).click();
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
