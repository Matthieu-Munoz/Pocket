// Signing in and out on the web (local-first plan, Task WA1; screens/sign-in.md,
// settings.md § Compte Google): the signed-out state, /connexion and its
// notes, Google's button, the public pages, signing out here and everywhere,
// and deleting the account.
//
// Google is never reached: its script is replaced by a stand-in that draws a
// button and hands the page an ID token, and `POST auth/google/token` is
// answered here (the server's verification of real tokens is the
// auth-server lane's, in route tests). The dev sign-in runs only under
// `--dev` (`next dev`, POCKET_DEV_SIGN_IN set by world.ts): the suite's
// production build answers 404 for it, and a test says so. Accounts and
// sessions come from session.ts. Screenshots, with E2E_SHOTS set, in
// lf-web-auth: compact and expanded, light and dark.
import type { BrowserContext, Page, Route } from "@playwright/test";
import { sql } from "@pocket/db";
import { fileDb } from "./db";
import {
  expect,
  expectAccessible,
  openSettings,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";
import {
  createE2eAccount,
  SIGNED_OUT,
  type StorageState,
  sessionState,
} from "./session";
import { quietWorld, unlockStore } from "./store";
import { synced } from "./store-world";
import { E2E_DATA_KEY, seedEncrypted } from "./world";

const NNB = " ";
const GSI = "https://accounts.google.com/gsi/client";
/** `pnpm e2e --dev`: `next dev`, with the dev sign-in on. */
const DEV = process.env.E2E_DEV === "1";

/** Google Identity Services' stand-in: a button that signs in as `credential`. */
const GSI_STUB = `
window.google = { accounts: { id: {
  initialize(config) { window.__gsi = config; },
  renderButton(parent, options) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Continuer avec Google";
    button.dataset.width = String(options.width);
    button.style.cssText = "height:40px;width:100%;border-radius:20px;border:1px solid #747775;background:#fff;color:#1f1f1f;font:500 14px sans-serif";
    button.onclick = () => window.__gsi.callback({ credential: "stub.id.token" });
    parent.append(button);
  },
} } };`;

async function stubGoogle(page: Page | BrowserContext) {
  await page.route(GSI, (route) =>
    route.fulfill({ contentType: "text/javascript", body: GSI_STUB }),
  );
}

async function shoot(page: Page, name: string) {
  const dir = shotsDir("lf-web-auth");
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

/** The note slot's text, or "" when it is empty. */
const note = (page: Page) => page.getByRole("status").first();

test.describe("signed out", () => {
  test.use({ storageState: SIGNED_OUT });

  test("a page sends to /connexion with next; the card, in both themes, passes axe", async ({
    page,
  }) => {
    await stubGoogle(page);
    await page.goto("/plan?month=2026-12");
    await expect(page).toHaveURL(
      /\/connexion\?next=%2Fplan%3Fmonth%3D2026-12$/,
    );
    await expect(page).toHaveTitle(/Connexion/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Pocket" }),
    ).toBeVisible();
    await expect(page.getByText("Ton budget personnel")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Continuer avec Google" }),
    ).toBeVisible();
    await expect(note(page)).toBeEmpty();
    // The dev sign-in's form: only with POCKET_DEV_SIGN_IN (`--dev`).
    await expect(page.getByText("E-mail de test")).toHaveCount(DEV ? 1 : 0);
    await expectAccessible(page, "/connexion, light");
    await page.emulateMedia({ colorScheme: "dark" });
    await expectAccessible(page, "/connexion, dark");
    await page.emulateMedia({ colorScheme: "light" });
    await shoot(page, "connexion");

    await page.getByRole("link", { name: "Confidentialité" }).click();
    await expect(page).toHaveURL(/\/confidentialite$/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Confidentialité" }),
    ).toBeVisible();
  });

  test("Google's button posts its ID token, then lands on next; a cancelled deletion says so", async ({
    page,
    context,
    baseURL,
  }) => {
    await stubGoogle(page);
    // An account whose Pocket is set up, its key in this browser: a brand
    // new one would open its store and leave for Premiers pas (the first-run
    // gate), racing the checks below on Réglages.
    const { token, userId, email, pocketId } = await createE2eAccount();
    await seedEncrypted(pocketId, E2E_DATA_KEY, quietWorld([]));
    await unlockStore(page, pocketId);
    let posted: unknown = null;
    await page.route("**/api/auth/google/token", async (route: Route) => {
      posted = route.request().postDataJSON();
      // The server would set the cookie; this answer sets a real session's.
      await context.addCookies(
        (sessionState(baseURL ?? "", token) as StorageState).cookies,
      );
      await route.fulfill({
        json: {
          client: "web",
          expiresAt: new Date(Date.now() + 864e5).toISOString(),
          user: { id: userId, name: "Camille", email, pictureUrl: null },
          deletionCancelled: true,
        },
      });
    });
    // An earlier sign-out nobody saw end, and nobody can say now.
    const me = "**/api/me";
    await page.route(me, (route) => route.fulfill({ status: 503, body: "" }));
    const mark = {
      pocketId,
      through: 0,
      confirmed: false,
      asked: { seen: 0, at: Date.now() },
    };
    await page.evaluate(
      (m) => localStorage.setItem("pocket.wiping", m),
      JSON.stringify(mark),
    );
    const marked = () =>
      page.evaluate(() => localStorage.getItem("pocket.wiping") !== null);
    await page.goto("/connexion?next=%2Fsettings");
    const google = page.getByRole("button", { name: "Continuer avec Google" });
    await expect(google).toBeVisible();
    expect(await marked()).toBe(true);
    // The sign-in itself ends it, before any page opens the budget.
    await page.addInitScript(() => {
      const at = localStorage.getItem("pocket.wiping");
      if (location.pathname === "/settings")
        sessionStorage.setItem("test.marked", String(at !== null));
    });
    await google.click();
    await expect(page).toHaveURL(/\/settings$/);
    expect(
      await page.evaluate(() => sessionStorage.getItem("test.marked")),
    ).toBe("false");
    await page.unroute(me);
    expect(posted).toMatchObject({ idToken: "stub.id.token", client: "web" });
    expect((posted as { nonce: string }).nonce).toMatch(/^[\w-]{22}$/);
    await expect(
      page.getByText("Ta demande de suppression est annulée."),
    ).toBeVisible();
    // Read once: a reload doesn't say it again.
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Compte Google" }),
    ).toBeVisible();
    await expect(
      page.getByText("Ta demande de suppression est annulée."),
    ).toHaveCount(0);
  });

  test("the refusals are neutral notes: sign-up closed, Pocket full, too many tries", async ({
    page,
  }) => {
    await stubGoogle(page);
    const answers = [
      {
        status: 403,
        json: { error: { code: "not_allowed", message: "x" } },
        note: "Pocket n’accepte pas encore de nouveaux comptes.",
      },
      {
        status: 403,
        json: { error: { code: "full", message: "x" } },
        note: "Pocket est complet pour le moment. Réessaie plus tard.",
      },
      {
        status: 429,
        headers: { "Retry-After": "540" },
        json: { error: { code: "rate_limited", message: "x" } },
        note: "Trop d’essais. Réessaie dans 9 minutes.",
      },
    ];
    for (const answer of answers) {
      await page.unroute("**/api/auth/google/token");
      await page.route("**/api/auth/google/token", (route) =>
        route.fulfill({
          status: answer.status,
          headers: answer.headers,
          json: answer.json,
        }),
      );
      await page.goto("/connexion");
      await page.getByRole("button", { name: "Continuer avec Google" }).click();
      await expect(note(page)).toContainText(answer.note);
      await expect(page).toHaveURL(/\/connexion$/);
    }
    // Never red near the door.
    await expect(page.locator(".text-error")).toHaveCount(0);
    await expectAccessible(page, "/connexion with a note");
    await shoot(page, "connexion-note");
  });

  test("Google's script not loading: Google ne répond pas", async ({
    page,
  }) => {
    await page.route(GSI, (route) => route.abort());
    await page.goto("/connexion");
    await expect(note(page)).toContainText(
      "Google ne répond pas. Réessaie dans un instant.",
    );
  });

  test("a dead cookie: back to /connexion with the expired note, the cookie cleared", async ({
    page,
    context,
    baseURL,
  }) => {
    await stubGoogle(page);
    await context.addCookies(
      (sessionState(baseURL ?? "", "not-a-live-session") as StorageState)
        .cookies,
    );
    await page.goto("/activity");
    await expect(page).toHaveURL(/\/connexion\?next=%2Factivity&expired=1$/);
    await expect(note(page)).toContainText(
      "Ta connexion a expiré. Reconnecte-toi pour envoyer tes modifications.",
    );
    expect(
      (await context.cookies()).filter((c) => c.name === "pocket_session"),
    ).toEqual([]);
  });

  test("the privacy and deletion pages are public, and pass axe", async ({
    page,
  }) => {
    await page.goto("/confidentialite");
    await expect(page).toHaveURL(/\/confidentialite$/);
    await expect(page.getByText("OVH, en France")).toBeVisible();
    // Signed out, no way back but the browser's (WC6).
    await expect(page.getByRole("button", { name: "Retour" })).toHaveCount(0);
    await expectAccessible(page, "/confidentialite");
    await shoot(page, "confidentialite");

    await page.goto("/compte/supprimer");
    await expect(
      page.getByRole("heading", { level: 1, name: "Supprimer ton compte" }),
    ).toBeVisible();
    await expectAccessible(page, "/compte/supprimer");
    await page.getByRole("link", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(/\/connexion\?next=%2Fsettings$/);
  });
});

test.describe("the dev sign-in, through the real route", () => {
  test.use({ storageState: SIGNED_OUT });

  test("the production build refuses it: 404, and no test form", async ({
    page,
    baseURL,
  }) => {
    test.skip(DEV, "next dev has POCKET_DEV_SIGN_IN on");
    const response = await page.request.post("/api/auth/dev", {
      data: { email: "door@pocket.test", client: "web" },
      headers: { origin: baseURL ?? "" },
    });
    expect(response.status()).toBe(404);
    expect(response.headers()["set-cookie"]).toBeUndefined();
    await stubGoogle(page);
    await page.goto("/connexion");
    await expect(
      page.getByRole("button", { name: "Continuer avec Google" }),
    ).toBeVisible();
    await expect(page.getByText("E-mail de test")).toHaveCount(0);
  });

  test("POCKET_DEV_SIGN_IN: the test form posts, the server sets the cookie, and a signed-in page loads", async ({
    page,
    context,
  }) => {
    test.skip(
      !DEV,
      "the production build refuses the dev sign-in: run with --dev",
    );
    await stubGoogle(page);
    const email = `dev-${Date.now()}@pocket.test`;
    await page.goto("/connexion?next=%2Fsettings");
    await page.getByLabel("E-mail de test").fill(email);
    const answered = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/auth/dev") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Connexion de test" }).click();
    const response = await answered;
    expect(response.status()).toBe(200);
    expect(await response.headerValue("set-cookie")).toMatch(
      /^pocket_session=[^;]+; HttpOnly; Secure; SameSite=Lax; Path=\//,
    );
    const cookie = (await context.cookies()).find(
      (c) => c.name === "pocket_session",
    );
    expect(cookie).toMatchObject({ httpOnly: true, secure: true });

    // The cookie the server set is the session: a signed-in page loads.
    await expect(page).toHaveURL(/\/settings$/);
    const section = page.getByRole("region", { name: "Compte Google" });
    await expect(section.getByText(email)).toBeVisible();
    await page.reload();
    await expect(section.getByText(email)).toBeVisible();
  });
});

test.describe("signed in", () => {
  /**
   * A fresh account's own browsers, so signing them out touches no other
   * test. Its Pocket is set up (the example plan, with nothing that logs
   * itself, so no write waits to be sent at the sign-out) and every browser
   * holds the test key: a Pocket before setup opens Premiers pas first
   * (setup.md § Entry points).
   */
  async function freshBrowser(
    browser: import("@playwright/test").Browser,
    baseURL: string,
    sessions = 1,
  ) {
    const account = await createE2eAccount({ sessions });
    await seedEncrypted(account.pocketId, E2E_DATA_KEY, quietWorld([]));
    const contexts = await Promise.all(
      account.tokens.map((token) =>
        browser.newContext({
          baseURL,
          locale: "fr-FR",
          timezoneId: "Europe/Paris",
          storageState: sessionState(baseURL, token),
        }),
      ),
    );
    const pages = await Promise.all(contexts.map((c) => c.newPage()));
    for (const page of pages) await unlockStore(page, account.pocketId);
    const close = () => Promise.all(contexts.map((c) => c.close()));
    return { account, page: pages[0] as Page, pages, close };
  }

  test("a signed-in visitor of /connexion goes on to next", async ({
    page,
  }) => {
    await page.goto("/connexion?next=%2Fsettings");
    await expect(page).toHaveURL(/\/settings$/);
  });

  test("Réglages › Compte Google: the account, then Se déconnecter lands on /connexion", async ({
    browser,
    baseURL,
  }) => {
    const { account, page, close } = await freshBrowser(browser, baseURL ?? "");
    await openSettings(page);
    const section = page.getByRole("region", { name: "Compte Google" });
    await expect(section.getByText(account.email)).toBeVisible();
    await expect(section.getByText("Camille")).toBeVisible();
    await shoot(page, "settings-account");

    await section
      .getByRole("button", { name: "Se déconnecter", exact: true })
      .click();
    const dialog = page.getByRole("alertdialog", {
      name: `Se déconnecter${NNB}?`,
    });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByText(
        // The only device of its Pocket: no other is named.
        "Ton budget sera effacé de cet appareil. Il reste chiffré sur le serveur.",
      ),
    ).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Annuler" })).toBeFocused();
    await expectAccessible(page, "the sign-out dialog");
    await dialog.getByRole("button", { name: "Se déconnecter" }).click();
    await expect(page).toHaveURL(/\/connexion$/);
    // Signed out for good: the cookie went with the session.
    await page.goto("/plan");
    await expect(page).toHaveURL(/\/connexion\?next=%2Fplan$/);
    await close();
  });

  test("Se déconnecter partout ends the other browsers' sessions too", async ({
    browser,
    baseURL,
  }) => {
    const { pages, close } = await freshBrowser(browser, baseURL ?? "", 2);
    const [here, elsewhere] = pages as [Page, Page];
    // Two browsers of the same Pocket, both signed in.
    await here.goto("/settings");
    const everywhere = here.getByRole("button", {
      name: "Se déconnecter partout",
    });
    await expect(everywhere).toBeVisible();
    await elsewhere.goto("/plan");
    // Both stores synced and idle, and the first-run gate settled: no sync
    // of theirs is in flight when the sessions end, so the other browser's
    // next contact with the server is the navigation below (one in flight
    // would get the 401 and leave for /connexion by itself, aborting it).
    await synced(here);
    await synced(elsewhere);
    await expect(elsewhere).toHaveURL(/\/plan$/);

    await everywhere.click();
    await expect(
      here
        .getByRole("alertdialog")
        .getByText("sur le serveur et sur tes autres appareils."),
    ).toBeVisible();
    await here
      .getByRole("alertdialog")
      .getByRole("button", { name: "Se déconnecter" })
      .click();
    await expect(here).toHaveURL(/\/connexion$/);

    await elsewhere.goto("/activity");
    await expect(elsewhere).toHaveURL(
      /\/connexion\?next=%2Factivity&expired=1$/,
    );
    await close();
  });

  test("Supprimer mon compte: the typed SUPPRIMER, then signed out with the deletion asked", async ({
    browser,
    baseURL,
  }) => {
    const { account, page, close } = await freshBrowser(browser, baseURL ?? "");
    await openSettings(page);
    await page.getByRole("button", { name: "Supprimer mon compte" }).click();
    const dialog = page.getByRole("alertdialog", {
      name: `Supprimer ton compte${NNB}?`,
    });
    await expect(dialog).toBeVisible();
    const confirm = dialog.getByRole("button", { name: "Supprimer" });
    await expect(confirm).toBeDisabled();
    const field = dialog.getByLabel("Écris SUPPRIMER pour confirmer");
    await field.fill("supprimer");
    await expect(confirm).toBeDisabled();
    await field.fill("SUPPRIMER");
    await expect(confirm).toBeEnabled();
    await expectAccessible(page, "the delete-account dialog");
    await shoot(page, "settings-delete");
    await confirm.click();
    // Then this browser's copy (local-first, 09-content): Garder first.
    const local = page.getByRole("alertdialog", {
      name: `Supprimer aussi les données de ce navigateur${NNB}?`,
    });
    await expect(local).toBeVisible();
    await expect(local.getByRole("button", { name: "Garder" })).toBeFocused();
    await expectAccessible(page, "delete this browser's data too");
    await local.getByRole("button", { name: "Supprimer" }).click();
    await expect(page).toHaveURL(/\/connexion$/);

    const db = await fileDb();
    const rows = await db.execute<{ asked: boolean; sessions: number }>(
      sql`select u.deletion_requested_at is not null as asked,
                 (select count(*)::int from sessions s where s.user_id = u.id) as sessions
            from users u where u.id = ${account.userId}`,
    );
    expect([...rows]).toEqual([{ asked: true, sessions: 0 }]);
    await close();
  });
});
