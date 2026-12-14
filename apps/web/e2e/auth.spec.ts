// Signing in and out on the web (local-first plan, Task WA1; screens/sign-in.md,
// settings.md § Compte Google): the signed-out state, /connexion and its
// notes, Google's button, the public pages, signing out here and everywhere,
// and deleting the account.
//
// Google is never reached: its script is replaced by a stand-in that draws a
// button and hands the page an ID token, and `POST auth/google/token` is
// answered here (the server's verification of real tokens is the
// auth-server lane's, in route tests). The dev sign-in can't run either: the
// suite runs on a production build, where it answers 404. Accounts and
// sessions come from session.ts. Screenshots, with E2E_SHOTS set, in
// lf-web-auth: compact and expanded, light and dark.
import type { BrowserContext, Page, Route } from "@playwright/test";
import { createDb, sql } from "@pocket/db";
import {
  expect,
  expectAccessible,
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

const NNB = " ";
const GSI = "https://accounts.google.com/gsi/client";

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
    await expect(page.getByText("E-mail de test")).toHaveCount(0);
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
    let posted: unknown = null;
    await page.route("**/api/auth/google/token", async (route: Route) => {
      posted = route.request().postDataJSON();
      // The server would set the cookie; this answer sets a real session's.
      const { token, userId, email } = await createE2eAccount();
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
    await page.goto("/connexion?next=%2Fsettings");
    await page.getByRole("button", { name: "Continuer avec Google" }).click();
    await expect(page).toHaveURL(/\/settings$/);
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
      "Ta session a expiré. Reconnecte-toi pour envoyer tes modifications.",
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

test.describe("signed in", () => {
  /** A fresh account's own browser, so signing it out touches no other test. */
  async function freshBrowser(
    browser: import("@playwright/test").Browser,
    baseURL: string,
    sessions = 1,
  ) {
    const account = await createE2eAccount({ sessions });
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
    await page.goto("/settings");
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
        "Ton budget sera effacé de cet appareil. Il reste chiffré sur le serveur et sur tes autres appareils.",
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
    await elsewhere.goto("/plan");
    await expect(elsewhere).toHaveURL(/\/(plan|setup\/start-day)$/);

    await here.goto("/settings");
    await here.getByRole("button", { name: "Se déconnecter partout" }).click();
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
    await page.goto("/settings");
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
    await expect(page).toHaveURL(/\/connexion$/);

    const db = createDb(process.env.DATABASE_URL ?? "");
    try {
      const rows = await db.execute<{ asked: boolean; sessions: number }>(
        sql`select u.deletion_requested_at is not null as asked,
                   (select count(*)::int from sessions s where s.user_id = u.id) as sessions
              from users u where u.id = ${account.userId}`,
      );
      expect([...rows]).toEqual([{ asked: true, sessions: 0 }]);
    } finally {
      await db.$client.end();
    }
    await close();
  });
});
