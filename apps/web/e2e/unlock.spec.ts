// Getting back in, and out, on a browser that holds no key (pairing.md
// § Web: unlocking a browser, § J’ai mes 12 mots; design §8.5; actions
// round, lane keys): _Se déconnecter_ on the locked, code, words and removed
// pages asks as Réglages does and deletes this browser's copy; the 12 words
// can be pasted, completed, corrected and left; a device renamed with Enter.
// Screenshots with E2E_SHOTS in actions-keys: compact and expanded, light
// and dark.
import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";
import { schema, sql } from "@pocket/db";
import { ERROR_MESSAGES, notInList } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { fileDb } from "./db";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";
import { unsent } from "./store";

// Each test its own account, on the example world, its store opened.
test.use({
  world: "seeded",
  today: "2026-12-10",
  seed: exampleWorld,
  pocket: "test",
});

const NNB = " ";
const UNSENT_ONE =
  "1 modification n’est pas encore envoyée. Attends d’être en ligne pour l’envoyer, sinon elle sera effacée avec le reste.";
const ADD_TITLE = "Ajoute cet appareil à ton Pocket";
const word = (page: Page, n: number) =>
  page.getByLabel(`Mot n° ${n}`, { exact: true });

async function shoot(page: Page, name: string) {
  const dir = shotsDir("actions-keys");
  if (!dir) return skipShots(page, { width: 1280, height: 900 });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.waitForTimeout(200);
      await page.screenshot({ path: `${dir}/${name}-${width}-${scheme}.png` });
    }
  }
  await page.emulateMedia({ colorScheme: "light", reducedMotion: null });
  await page.setViewportSize({ width: 1280, height: 900 });
}

/** Whether this browser still holds the Pocket's store. */
const storeKept = (page: Page, pocketId: string): Promise<boolean> =>
  page.evaluate(
    async (name) => (await indexedDB.databases()).some((d) => d.name === name),
    `pocket-store-${pocketId}`,
  );

/** One expense the relay refuses to take: it stays in this browser. */
async function writeUnsent(page: Page, pocketId: string) {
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
  await expect.poll(() => unsent(page, pocketId)).toBe(1);
}

/**
 * The key gone from this browser (as _Se souvenir_ unchecked, then a
 * reload), on an account that has another device: this one then pairs.
 */
async function loseKey(
  page: Page,
  { pocketId, userId }: { pocketId: string; userId: string },
  forgetful: boolean,
) {
  const db = await fileDb();
  await db.insert(schema.devices).values({
    pocketId: pocketId as never,
    userId: userId as never,
    platform: "android",
    label: "Pixel 8",
    publicKey: randomBytes(32),
  });
  await page.goto("/confidentialite");
  await page.evaluate(
    async ({ pocketId, forgetful }) => {
      if (forgetful)
        localStorage.setItem(`pocket.keys.forgetful.${pocketId}`, "1");
      const name = (await indexedDB.databases()).find((d) =>
        d.name?.startsWith("pocket-key"),
      )?.name;
      if (!name) throw new Error("e2e: no key database");
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      const tx = db.transaction([...db.objectStoreNames], "readwrite");
      for (const store of db.objectStoreNames)
        tx.objectStore(store).delete(pocketId);
      await new Promise((done) => {
        tx.oncomplete = done;
      });
      db.close();
    },
    { pocketId, forgetful },
  );
}

const signOutDialog = (page: Page) =>
  page.getByRole("alertdialog", { name: `Se déconnecter${NNB}?` });

/** The dialog counts the unsent change, waits for SUPPRIMER, then deletes the copy. */
async function signOutLosingOne(page: Page, pocketId: string, shot: string) {
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  const dialog = signOutDialog(page);
  await expect(dialog.getByText(UNSENT_ONE)).toBeVisible({ timeout: 30_000 });
  const confirm = dialog.getByRole("button", { name: "Se déconnecter" });
  await expect(confirm).toBeDisabled();
  await expectAccessible(page, `signing out, ${shot}`);
  await shoot(page, `sign-out-${shot}`);
  expect(await storeKept(page, pocketId)).toBe(true);
  await dialog.getByLabel("Écris SUPPRIMER pour confirmer").fill("SUPPRIMER");
  await confirm.click();
  await expect(page).toHaveURL(/\/connexion$/, { timeout: 30_000 });
  expect(await storeKept(page, pocketId)).toBe(false);
}

test.describe("signing out without the key (design §8.5)", () => {
  test("the locked page lists the unsent change, asks for SUPPRIMER, then deletes the copy", async ({
    app: page,
    account,
  }) => {
    await writeUnsent(page, account.pocketId);
    await loseKey(page, account, true);
    await page.goto("/plan");
    await expect(
      page.getByRole("heading", { name: "Ce navigateur ne garde pas ta clé" }),
    ).toBeVisible();
    await signOutLosingOne(page, account.pocketId, "locked");
  });

  test("the removed browser's page does the same, whichever way it got there", async ({
    app: page,
    account,
  }) => {
    await writeUnsent(page, account.pocketId);
    // Removed from another device: its session's hash is kept as revoked.
    const db = await fileDb();
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`insert into ${schema.revokedSessions} (token_hash, device_id, expires_at)
              select token_hash, device_id, expires_at from ${schema.sessions}
               where user_id = ${account.userId}`,
      );
      await tx.execute(
        sql`update ${schema.devices} set revoked_at = now() where user_id = ${account.userId}`,
      );
      await tx.execute(
        sql`delete from ${schema.sessions} where user_id = ${account.userId}`,
      );
    });
    await page.goto("/plan");
    await expect(page).toHaveURL(/\/unlock\?etat=retire$/);
    await expect(
      page.getByRole("heading", {
        name: "Ce navigateur a été retiré de ton Pocket.",
      }),
    ).toBeVisible();
    await signOutLosingOne(page, account.pocketId, "revoked");
  });

  test("the code and the 12 words offer it too (the wrong Google account)", async ({
    app: page,
    account,
  }) => {
    await loseKey(page, account, false);
    await page.goto("/plan");
    await expect(page.getByRole("heading", { name: ADD_TITLE })).toBeVisible();
    await expect(page.locator("[data-pairing-code]")).toBeVisible();
    await expectAccessible(page, "the code, with its way out");
    await shoot(page, "code");
    await page
      .getByRole("button", { name: "Je n’ai pas mon téléphone" })
      .click();
    await expect(
      page.getByRole("heading", { name: "J’ai mes 12 mots" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Se déconnecter" }).click();
    const dialog = signOutDialog(page);
    const confirm = dialog.getByRole("button", { name: "Se déconnecter" });
    await expect(confirm).toBeEnabled();
    await expect(
      dialog.getByLabel("Écris SUPPRIMER pour confirmer"),
    ).toHaveCount(0);
    await confirm.click();
    await expect(page).toHaveURL(/\/connexion$/);
    expect(await storeKept(page, account.pocketId)).toBe(false);
  });
});

/** The message is what is drawn at its place: the page's own layer doesn't cover it. */
async function expectOnTop(page: Page, text: string) {
  const message = page.getByRole("status").getByText(text, { exact: true });
  await expect(message).toBeVisible();
  await expect
    .poll(() =>
      message.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(
          r.left + r.width / 2,
          r.top + r.height / 2,
        );
        return top !== null && (el === top || el.contains(top));
      }),
    )
    .toBe(true);
}

test.describe("offline, without the key", () => {
  test("the 12 words that can't load say why, over the page, then open once online", async ({
    app: page,
    account,
    context,
  }) => {
    await loseKey(page, account, false);
    await page.goto("/plan");
    await expect(page.locator("[data-pairing-code]")).toBeVisible();
    await context.setOffline(true);
    const words = page.getByRole("button", {
      name: "Je n’ai pas mon téléphone",
    });
    await words.click();
    await expectOnTop(page, "Disponible en ligne");
    await shoot(page, "words-offline");
    await context.setOffline(false);
    await words.click();
    await expect(
      page.getByRole("heading", { name: "J’ai mes 12 mots" }),
    ).toBeVisible();
  });

  test("a sign-out that fails says why over the locked page, and the copy stays", async ({
    app: page,
    account,
    context,
  }) => {
    await expect.poll(() => storeKept(page, account.pocketId)).toBe(true);
    await loseKey(page, account, true);
    await page.goto("/plan");
    await expect(
      page.getByRole("heading", { name: "Ce navigateur ne garde pas ta clé" }),
    ).toBeVisible();
    await context.setOffline(true);
    await page.getByRole("button", { name: "Se déconnecter" }).click();
    const dialog = signOutDialog(page);
    await dialog.getByRole("button", { name: "Se déconnecter" }).click();
    await expect(dialog).toBeHidden();
    await expectOnTop(page, ERROR_MESSAGES.network);
    await shoot(page, "sign-out-offline");
    expect(await storeKept(page, account.pocketId)).toBe(true);
    await context.setOffline(false);
  });
});

test.describe("the 12 words", () => {
  test("pasted, completed, corrected, and left with Retour or the browser's Back", async ({
    app: page,
    account,
  }) => {
    await loseKey(page, account, false);
    await page.goto("/plan");
    const words = page.getByRole("button", {
      name: "Je n’ai pas mon téléphone",
    });
    await words.click();
    const title = page.getByRole("heading", { name: "J’ai mes 12 mots" });
    await expect(title).toBeVisible();

    // Four letters are completed as the field is left.
    await word(page, 1).fill("abei");
    await word(page, 1).press("Tab");
    await expect(word(page, 1)).toHaveValue("abeille");

    // Several words pasted fill the fields from there on.
    await word(page, 2).focus();
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.setData("text/plain", "2. ecole\n3. abeille\n4. zzzzz");
      document.activeElement?.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: data,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    await expect(word(page, 2)).toHaveValue("école");
    await expect(word(page, 3)).toHaveValue("abeille");
    await expect(word(page, 4)).toHaveValue("zzzzz");
    await expect(word(page, 5)).toBeFocused();

    // The unknown word is named, each blank one says so, the first in
    // error has the focus.
    await page.getByRole("button", { name: "Ouvrir mon budget" }).click();
    await expect(page.getByText(notInList("zzzzz"))).toBeVisible();
    await expect(
      page.getByText("Les 4 premières lettres suffisent.", { exact: true }),
    ).toHaveCount(8);
    await expect(word(page, 4)).toBeFocused();
    await expectAccessible(page, "the 12 words, one unknown, eight blank");
    await shoot(page, "words");

    // Retour and the browser's Back lead to the code; the words stay.
    await page.getByRole("button", { name: "Retour" }).click();
    await expect(page.getByRole("heading", { name: ADD_TITLE })).toBeVisible();
    await expect(page).toHaveURL(/\/plan$/);
    await words.click();
    await expect(word(page, 1)).toHaveValue("abeille");
    await page.goBack();
    await expect(page.getByRole("heading", { name: ADD_TITLE })).toBeVisible();
    await expect(page).toHaveURL(/\/plan$/);
  });
});

test.describe("Appareils", () => {
  test("Enter saves a new name, trimmed; a missing name is said", async ({
    app: page,
  }) => {
    await page.goto("/settings");
    const list = page.getByRole("list", { name: "Appareils" });
    await list.getByRole("button", { name: /^Plus d’actions pour/ }).click();
    await page.getByRole("menuitem", { name: "Renommer" }).click();
    const dialog = page.getByRole("dialog", { name: "Renommer" });
    const name = dialog.getByLabel("Nom de l’appareil");
    await name.fill("   ");
    await name.press("Enter");
    await expect(dialog.getByText("Il manque le nom")).toBeVisible();
    await expect(name).toBeFocused();
    await name.fill("  Ordi du salon ");
    await name.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(
      list.getByText("Ordi du salon", { exact: true }),
    ).toBeVisible();
  });

  test("offline: the typed name stays with the reason, and Changer mes mots says why it is off", async ({
    app: page,
    context,
  }) => {
    await page.goto("/settings");
    const list = page.getByRole("list", { name: "Appareils" });
    await list.getByRole("button", { name: /^Plus d’actions pour/ }).click();
    await page.getByRole("menuitem", { name: "Renommer" }).click();
    const dialog = page.getByRole("dialog", { name: "Renommer" });
    await dialog.getByLabel("Nom de l’appareil").fill("Ordi du salon");
    await context.setOffline(true);
    await expect(dialog.getByText("Disponible en ligne")).toBeVisible();
    await expect(dialog.getByLabel("Nom de l’appareil")).toHaveValue(
      "Ordi du salon",
    );
    await shoot(page, "rename-offline");
    await dialog.getByRole("button", { name: "Annuler" }).click();
    const change = page.getByRole("button", {
      name: "Changer mes mots de récupération",
    });
    await expect(change).toBeDisabled();
    await expect(change).toHaveAccessibleDescription("Disponible en ligne");
    await context.setOffline(false);
    await expect(change).toBeEnabled();
  });
});
