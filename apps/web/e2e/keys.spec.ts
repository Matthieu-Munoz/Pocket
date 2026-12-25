// The keys on the web (local-first plan, lane keys-ux, Tasks KX1–KX3;
// screens/recovery-phrase.md, pairing.md, devices.md): a new Pocket made on
// the web keeps its 12 words and shows them at once, _C’est noté_ and on;
// another browser opens the budget with the 12 words, or with its code read
// by a phone (the phone is played here, in Node, with the shared crypto);
// _Retirer cet appareil_ with _Il a été perdu ou volé_ changes the key, and
// a third browser then pairs again. Screenshots with E2E_SHOTS in
// lf-keys-ux: compact and expanded, light and dark.
import type { BrowserContext, Page } from "@playwright/test";
import {
  answerPairing,
  base64urlToBytes,
  dataKeyFromWords,
  KEYS_COPY,
  parsePairingQr,
  rosterFrom,
} from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";
import {
  ADD_TITLE,
  browsers,
  devicesOf,
  epochsOf,
  firstDevice,
  phone,
  plain,
  pocketOf,
  provider,
  seedUnderWords,
  typeWords,
  wordsOn,
} from "./keys-kit";
import { SIGNED_OUT } from "./session";
import { unlockStore } from "./store";
import { synced } from "./store-world";
import { seedEncrypted } from "./world";

// Each test its own account: a new Pocket, its key made in the browser (not
// the on-plan world's Pocket and its test key).
test.use({ pocket: "test" });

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
        // Never save a live pairing code, a partly correct recovery entry
        // or a word grid, even for disposable accounts.
        mask: [
          page.locator("[data-pairing-code]"),
          page.locator("input"),
          page.getByRole("list", { name: "Tes 12 mots" }),
        ],
        path: `${dir}/${name}-${width}-${scheme}.png`,
        fullPage: true,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1280, height: 900 });
}

/**
 * Before a shot of the words: the public test vector's words drawn over this
 * account's (no saved image holds a Pocket's own words, throwaway or not).
 */
async function showTestWords(page: Page) {
  await page.getByRole("list", { name: "Tes 12 mots" }).evaluate(
    (list, words) => {
      for (const [i, cell] of Array.from(list.children).entries()) {
        const text = cell.lastElementChild?.firstChild;
        if (text) text.nodeValue = (words[i] as string).normalize("NFC");
      }
    },
    [...CRYPTO_VECTORS.recovery.words],
  );
}

/** Paper outlives what is only true for now: the words and their date, nothing the screen says around them. */
async function expectPaperKit(page: Page) {
  const forNow = page.getByText(/Ces mots ne remplacent pas encore/);
  await expect(forNow).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.getByText(/^Créé le /)).toBeVisible();
  await expect(forNow).toBeHidden();
  await expect(page.getByRole("link", { name: "Retour" })).toBeHidden();
  await page.emulateMedia({ media: null });
}

test.describe("a browser's first sign-in", () => {
  test("registers it once, with two tabs opened together", async ({
    browser,
    baseURL,
  }) => {
    const { account, contexts } = await browsers(browser, baseURL as string, 1);
    const context = contexts[0] as BrowserContext;
    const tabs = [await context.newPage(), await context.newPage()];
    await Promise.all(tabs.map((tab) => tab.goto("/phrase")));
    for (const tab of tabs) {
      await expect(
        tab.getByRole("list", { name: "Tes 12 mots" }),
      ).toBeVisible();
    }
    // Once more after a reload: the session's device, not a new one.
    await (tabs[0] as Page).reload();
    await expect(
      (tabs[0] as Page).getByRole("list", { name: "Tes 12 mots" }),
    ).toBeVisible();
    expect(await devicesOf(await pocketOf(account.userId))).toHaveLength(1);
  });
});

test.describe("the 12 words", () => {
  // G-1: no row leads there without words; typed by hand it has nothing to
  // show. This browser has its key (the seeded budget), not the words.
  test("without words on this browser, /phrase and its pages go to Réglages", async ({
    browser,
    baseURL,
  }) => {
    const { account, contexts, pages } = await browsers(
      browser,
      baseURL as string,
      1,
    );
    const page = pages[0] as Page;
    const pocketId = await pocketOf(account.userId);
    await seedEncrypted(pocketId);
    await unlockStore(page, pocketId);
    for (const url of ["/phrase", "/phrase/verify", "/phrase/kit"]) {
      await page.goto(url);
      await expect(page).toHaveURL("/settings");
    }
    for (const c of contexts) await c.close();
  });

  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    test(`a late first sync never replays the readable recovery screen (${reducedMotion})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      let release!: () => void;
      const pending = new Promise<void>((resolve) => {
        release = resolve;
      });
      let pulls = 0;
      await page.route("**/api/sync/changes*", async (route) => {
        if (route.request().method() === "GET") {
          pulls++;
          await pending;
        }
        await route.continue();
      });
      try {
        await page.goto("/phrase");
        await expect(
          page.getByRole("list", { name: "Tes 12 mots" }).getByRole("listitem"),
        ).toHaveCount(12);
        await expect.poll(() => pulls).toBeGreaterThan(0);
        await expectAccessible(page, "waiting for first sync");
        const article = page
          .locator("article")
          .filter({ has: page.locator("[data-recovery-actions]") });
        const replay = await article.evaluateHandle((el) => {
          const state = {
            replayed: false,
            observer: new MutationObserver(() => {
              if (el.querySelector(".pocket-arrive")) state.replayed = true;
            }),
          };
          state.observer.observe(el, {
            subtree: true,
            attributes: true,
            attributeFilter: ["class"],
          });
          return state;
        });
        release();
        await synced(page);
        await expectAccessible(page, "after first sync");
        expect(
          await replay.evaluate((state) => {
            state.observer.disconnect();
            return state.replayed;
          }),
        ).toBe(false);
        await replay.dispose();
      } finally {
        release();
      }
    });
  }

  test("a new Pocket on the web makes its words: visible at once, then Premiers pas in one click", async ({
    page,
  }) => {
    await page.goto("/phrase");
    const title = page.getByRole("heading", {
      name: "Tes 12 mots de récupération",
    });
    await expect(title).toBeVisible();
    await expect(title).toBeFocused();
    await expect(
      page.getByText(
        "Écris-les sur papier, dans l’ordre. Ils rouvrent ton budget si tu perds ton téléphone.",
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Sans ces mots, personne ne pourra récupérer tes données, même pas nous.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Tes 12 mots" }).getByRole("listitem"),
    ).toHaveCount(12);
    await expectAccessible(page, "the words");
    // A late skeleton swap can start after Axe has sampled the page.
    // Exercise that exact arrival at its first frame in both modes.
    const actions = page.locator("[data-recovery-actions]");
    for (const reducedMotion of ["no-preference", "reduce"] as const) {
      await page.emulateMedia({ reducedMotion });
      const opacity = await actions.evaluate((row) => {
        row.classList.add("pocket-arrive");
        try {
          return getComputedStyle(row).opacity;
        } finally {
          row.classList.remove("pocket-arrive");
        }
      });
      expect(opacity).toBe("1");
    }
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await showTestWords(page);
    await shoot(page, "phrase");

    await page.getByRole("button", { name: "C’est noté" }).click();
    await expect(page).toHaveURL("/setup/start-day");
  });

  test("signing out with the words made here not noted: they are offered first, then SUPPRIMER is asked for", async ({
    page,
  }) => {
    await page.goto("/phrase");
    await expect(
      page.getByRole("list", { name: "Tes 12 mots" }).getByRole("listitem"),
    ).toHaveCount(12);
    await page.goto("/settings");
    const dialog = page.getByRole("alertdialog", { name: /^Se déconnecter/ });
    const ask = () =>
      page
        .getByRole("region", { name: "Compte Google" })
        .getByRole("button", { name: "Se déconnecter", exact: true })
        .click();
    await ask();
    await expect(
      dialog.getByText(
        "Tes 12 mots ne sont pas encore notés. Sans eux ni un autre appareil, ton budget ne pourra plus être ouvert.",
      ),
    ).toBeVisible();
    const go = dialog.getByRole("button", { name: "Se déconnecter" });
    await expect(go).toBeDisabled();
    await expectAccessible(page, "signing out before the words are noted");
    await shoot(page, "sign-out-words");
    await dialog.getByRole("button", { name: "Voir mes mots" }).click();
    await expect(page).toHaveURL(/\/phrase$/);
    await page.goto("/settings");
    await ask();
    await dialog.getByRole("textbox").fill("SUPPRIMER");
    await go.click();
    await expect(page).toHaveURL(/\/connexion/);
  });

  test("the old check's address lands on the words; Réglages says whether they are noted and opens them again", async ({
    page,
  }) => {
    const main = page.getByRole("main");
    const row = main.getByRole("link", { name: /^Mots de récupération/ });
    const words = page.getByRole("list", { name: "Tes 12 mots" });
    await page.goto("/phrase/verify");
    await expect(page).toHaveURL("/phrase");
    await expect(words).toBeVisible();

    // Leaving without _C’est noté_ notes nothing.
    await page.goto("/settings");
    await expect(row).toContainText("Pas encore notés");
    await row.click();
    await page.getByRole("button", { name: "C’est noté" }).click();
    await expect(page).toHaveURL("/setup/start-day");

    await page.goto("/settings");
    await expect(row).toContainText("Notés");
    await expect(row).not.toContainText("Pas encore");
    await row.click();
    await expect(page).toHaveURL("/phrase");
    await expect(words.getByRole("listitem")).toHaveCount(12);
    // The words read again: the same way out works again.
    await page.getByRole("button", { name: "C’est noté" }).click();
    await expect(page).toHaveURL("/setup/start-day");
  });

  test("printing the kit counts as noting them", async ({ page }) => {
    await page.goto("/phrase");
    await expect(page.getByRole("list", { name: "Tes 12 mots" })).toBeVisible();
    await page
      .getByRole("link", { name: "Imprimer le kit de récupération" })
      .click();
    await expect(page).toHaveURL("/phrase/kit");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Kit de récupération Pocket",
      }),
    ).toBeVisible();
    // The printable kit (Phase 7, WA1: a screen no spec checked with axe).
    await expectAccessible(page, "the recovery kit");
    // Black on white whatever the theme (recovery-phrase.md § The recovery
    // kit; RW5): printed from a dark-themed browser, the words stay black.
    await page.emulateMedia({ media: "print", colorScheme: "dark" });
    const kit = page.locator(".pocket-kit");
    const word = kit.getByRole("listitem").first();
    const printed = await word.evaluate((li) => {
      const kitBox = li.closest(".pocket-kit") as HTMLElement;
      return {
        word: getComputedStyle(li).color,
        border: getComputedStyle(li).borderTopColor,
        paper: getComputedStyle(kitBox).backgroundColor,
        title: getComputedStyle(kitBox.querySelector("h1") as Element).color,
        adjust: getComputedStyle(li).printColorAdjust,
        shown: getComputedStyle(li).visibility,
        shell: getComputedStyle(document.body.firstElementChild as Element)
          .visibility,
      };
    });
    expect(printed).toEqual({
      word: "rgb(0, 0, 0)",
      border: "rgb(0, 0, 0)",
      paper: "rgb(255, 255, 255)",
      title: "rgb(0, 0, 0)",
      adjust: "exact",
      shown: "visible",
      shell: "hidden",
    });
    const shots = shotsDir("web-kit");
    if (shots) {
      await page.screenshot({
        path: `${shots}/kit-print-dark.png`,
        mask: [kit.locator("li")],
      });
    }
    await page.emulateMedia({ media: "screen", colorScheme: null });
    // Headless Chromium opens no print dialog: its end is played here.
    const status = page
      .getByRole("main")
      .getByRole("link", { name: /^Mots de récupération/ });
    await expect(async () => {
      await page.goto("/phrase/kit");
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "Kit de récupération Pocket",
        }),
      ).toBeVisible();
      await expect(page.getByText(/•••@/)).toBeVisible();
      await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
      await page.goto("/settings");
      await expect(status).toContainText("Notés", { timeout: 2_000 });
      await expect(status).not.toContainText("Pas encore", { timeout: 1_000 });
    }).toPass({ timeout: 30_000 });
  });
  test("new words: printing their kit doesn't put them in place, the kit leads back to C’est noté, which does", async ({
    page,
  }) => {
    const words = await firstDevice(page);
    await page.goto("/settings");
    await page
      .getByRole("button", { name: "Changer mes mots de récupération" })
      .click();
    await page
      .getByRole("dialog", { name: "Changer tes 12 mots ?" })
      .getByRole("button", { name: "Changer" })
      .click();
    await expect(page).toHaveURL(/\/phrase\/new$/);
    const changed = await wordsOn(page);
    await shoot(page, "new-words");
    await page
      .getByRole("link", { name: "Imprimer le kit de récupération" })
      .click();
    await expect(page).toHaveURL(/\/phrase\/new\/kit$/);
    await expect(page.getByText(/•••@/)).toBeVisible();
    // Headless Chromium opens no print dialog: its end is played here.
    const sent: string[] = [];
    page.on("request", (r) => {
      if (r.method() === "PUT" && r.url().endsWith("/api/keys/envelope"))
        sent.push(r.url());
    });
    expect(sent).toEqual([]);
    await expect(
      page.getByText(
        "Ces mots ne remplacent pas encore les anciens. Reviens en arrière, puis choisis « C’est noté ».",
      ),
    ).toBeVisible();
    await expectAccessible(page, "the new words' kit");
    await expectPaperKit(page);
    // No saved image holds a Pocket's own words.
    await page.locator(".pocket-kit ol").evaluate((list) => {
      for (const cell of list.children)
        if (cell.lastChild) cell.lastChild.nodeValue = "mot";
    });
    await shoot(page, "new-words-kit");
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await page.getByRole("link", { name: "Retour" }).click();
    await expect(page).toHaveURL(/\/phrase\/new$/);
    expect(await wordsOn(page)).toEqual(changed);
    expect(sent).toEqual([]);
    await page.getByRole("button", { name: "C’est noté" }).click();
    await expect(page).not.toHaveURL(/\/phrase/);
    expect(sent).toHaveLength(1);
    await page.goto("/settings");
    await expect(
      page
        .getByRole("main")
        .getByRole("link", { name: /^Mots de récupération/ }),
    ).toContainText("Notés");
    const now = await firstDevice(page);
    expect(now).toEqual(changed);
    expect(now).not.toEqual(words);
  });
  test("the kit prints even when the account doesn't answer; Imprimer again and Retour (WX14)", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { prints: number };
      w.prints = 0;
      window.print = () => {
        w.prints += 1;
      };
    });
    await page.goto("/phrase");
    await expect(page.getByRole("list", { name: "Tes 12 mots" })).toBeVisible();
    await page.route("**/api/me", (route) =>
      route.fulfill({ status: 500, body: "{}" }),
    );
    await page.goto("/phrase/kit");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Kit de récupération Pocket",
      }),
    ).toBeVisible();
    const prints = () =>
      page.evaluate(() => (window as unknown as { prints: number }).prints);
    await expect.poll(prints).toBe(1);
    const again = page.getByRole("button", {
      name: "Imprimer le kit de récupération",
    });
    await again.click();
    await expect.poll(prints).toBe(2);
    // The row keeps to the kit's content: Imprimer ends on its right edge,
    // only Retour's text button sits flush at the start (as reading-back).
    const edges = await again.evaluate((button) => {
      const kit = button.closest(".pocket-kit") as HTMLElement;
      const box = kit.getBoundingClientRect();
      const pad = Number.parseFloat(getComputedStyle(kit).paddingRight);
      return {
        right: box.right - pad - button.getBoundingClientRect().right,
        width: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(Math.abs(edges.right)).toBeLessThanOrEqual(0.5);
    expect(edges.width).toBeLessThanOrEqual(0);
    // Neither is on the paper.
    await page.emulateMedia({ media: "print" });
    await expect(again).toBeHidden();
    await page.emulateMedia({ media: "screen" });
    await page.getByRole("link", { name: "Retour" }).click();
    await expect(page).toHaveURL("/phrase");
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
    await expect(
      second.getByRole("heading", { name: ADD_TITLE }),
    ).toBeVisible();
    await expect(second.locator("[data-pairing-code]")).toBeVisible();
    await expect(second.getByText("Valable 5 minutes")).toBeVisible();
    await expect(
      second.getByRole("checkbox", { name: "Se souvenir de ce navigateur" }),
    ).toBeChecked();
    await expectAccessible(second, "a new browser's code");
    await shoot(second, "unlock-code");

    // Keyboard only (Phase 7, WA1): the way that needs no camera is the
    // first stop after the steps, before the remember checkbox.
    const noPhone = second.getByRole("button", {
      name: "Je n’ai pas mon téléphone",
    });
    const checkbox = second.getByRole("checkbox", {
      name: "Se souvenir de ce navigateur",
    });
    await noPhone.focus();
    await second.keyboard.press("Tab");
    await expect(checkbox).toBeFocused();
    await second.keyboard.press("Shift+Tab");
    await expect(noPhone).toBeFocused();
    await second.keyboard.press("Enter");
    await expect(
      second.getByRole("heading", { name: "J’ai mes 12 mots" }),
    ).toBeVisible();
    // The first word's field takes the focus, then each Tab the next one.
    const typed = [...words];
    typed[0] = "zzzzz";
    await second.getByLabel("Mot n° 1", { exact: true }).focus();
    for (const [i, word] of typed.entries()) {
      await expect(
        second.getByLabel(`Mot n° ${i + 1}`, { exact: true }),
      ).toBeFocused();
      await second.keyboard.type(plain(word));
      await second.keyboard.press("Tab");
    }
    await second.keyboard.press("Enter");
    await expect(
      second.getByText("« ZZZZZ » n’est pas dans la liste."),
    ).toBeVisible();
    await expectAccessible(second, "the 12 words, one unknown");
    await shoot(second, "unlock-words");
    await typeWords(second, words);
    await expect(second.getByRole("heading", { name: ADD_TITLE })).toBeHidden();
    await expect(
      second.getByRole("heading", { name: "J’ai mes 12 mots" }),
    ).toBeHidden();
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
    // An address on this server (owner round 4): any scanner opens it.
    expect(
      qr.startsWith(`${new URL(baseURL as string).origin}/appareil#v1:`),
    ).toBe(true);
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
    const pairingId = parsePairingQr(qr).pairingId;
    await expect(
      api.pairingsPoll({ params: { id: pairingId } }),
    ).rejects.toMatchObject({ status: 404 });
    for (const c of contexts) await c.close();
  });
});

// The code's address opened in a browser (owner round 4; pairing.md § The
// code's page): a phone without Pocket, or a scanner that shows the web.
test.describe("the code's public page", () => {
  test.use({ storageState: SIGNED_OUT });
  const { id, publicKey, secret } = {
    id: "0193a5b2-7c00-7000-8000-0000000000aa",
    publicKey: "FbYJk4ZN6W6KASsA1K5bKB-Rfl0Odvak2KuO0_gxqBo",
    secret: "yM_W3eTr8vkABw4VHCMqMQ",
  };
  const CODE = `v1:${id}:${publicKey}:${secret}`;

  test("signed out: what the code is for and Ouvrir dans Pocket; the code leaves the address bar and reaches no one", async ({
    page,
    request,
  }) => {
    const answer = await request.get("/appareil", { maxRedirects: 0 });
    expect(answer.status()).toBe(200);
    expect(await answer.text()).toMatch(/<meta name="robots" content="noindex/);

    const said: string[] = [];
    const sent: string[] = [];
    page.on("console", (message) => said.push(message.text()));
    page.on("request", (r) =>
      sent.push(
        `${r.url()} ${JSON.stringify(r.headers())} ${r.postData() ?? ""}`,
      ),
    );
    const opened = await page.goto(`/appareil#${CODE}`);
    expect(opened?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: KEYS_COPY.codePageTitle }),
    ).toBeVisible();
    await expect(page.getByText(KEYS_COPY.codePageBody)).toBeVisible();
    const open = page.getByRole("link", { name: KEYS_COPY.openInPocket });
    await expect(open).toHaveAttribute("href", `pocket://appareil#${CODE}`);
    await expect
      .poll(() => page.evaluate(() => location.href))
      .not.toContain("#");
    expect(new URL(page.url()).pathname).toBe("/appareil");
    await page.waitForLoadState("networkidle");
    await expectAccessible(page, "the code's public page");
    expect(sent.length).toBeGreaterThan(0);
    for (const part of [id, publicKey, secret]) {
      expect(sent.filter((line) => line.includes(part))).toEqual([]);
      expect(said.filter((line) => line.includes(part))).toEqual([]);
    }
    expect(said.filter((t) => /Content Security Policy/i.test(t))).toEqual([]);
    await shoot(page, "code-page");
  });

  test("no code, or a broken one: Ce code est incomplet; a whole one after it opens", async ({
    page,
  }) => {
    const open = page.getByRole("link", { name: KEYS_COPY.openInPocket });
    for (const hash of ["", `#v1:${id}:${publicKey}`, `#v2${CODE.slice(2)}`]) {
      await page.goto("about:blank");
      await page.goto(`/appareil${hash}`);
      await expect(page.getByText(KEYS_COPY.codeIncomplete)).toBeVisible();
      await expect(open).toHaveCount(0);
    }
    await shoot(page, "code-page-incomplete");
    // The same tab, another code scanned: only the # changes.
    await page.evaluate((code) => {
      location.hash = code;
    }, CODE);
    await expect(open).toHaveAttribute("href", `pocket://appareil#${CODE}`);
    await expect(page.getByText(KEYS_COPY.codeIncomplete)).toHaveCount(0);
  });

  test("/.well-known/assetlinks.json: JSON, no redirect", async ({
    request,
  }) => {
    const res = await request.get("/.well-known/assetlinks.json", {
      maxRedirects: 0,
    });
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toMatch(/^application\/json\b/);
    expect((await res.json())[0].target.package_name).toBe(
      "fr.matthieumnz.pocket",
    );
  });
});

test.describe("Réglages", () => {
  test("from Accueil, by clicks only: the sync switch, Mots de récupération, Appareils, at 390 and 1280px; /devices lands on Appareils", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const { account, contexts, pages, spare } = await browsers(
      browser,
      baseURL as string,
      1,
    );
    const page = pages[0] as Page;
    const words = await firstDevice(page);
    await seedUnderWords(
      page,
      baseURL as string,
      spare,
      await pocketOf(account.userId),
      words,
    );
    const main = page.getByRole("main");
    for (const [width, height] of [
      [390, 844],
      [1280, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      const opened = Date.now();
      await page.goto("/");
      // Home loaded: a click before it hydrates can freeze the tab (filed
      // in the lane's report, older than this test).
      await synced(page, opened);
      await page.getByRole("link", { name: "Réglages" }).click();
      await expect(main.getByRole("heading", { level: 2 })).toHaveText([
        "Budget",
        "Rappels",
        "Synchronisation",
        "Appareils",
        "Mes données",
        "Compte Google",
      ]);
      const sync = main.getByRole("region", { name: "Synchronisation" });
      await expect(
        sync.getByRole("switch", { name: "Synchroniser mes appareils" }),
      ).toBeChecked();
      const devices = main
        .getByRole("region", { name: "Appareils" })
        .getByRole("list", { name: "Appareils" });
      // This browser and the phone played in Node.
      await expect(devices.getByRole("listitem")).toHaveCount(2);
      await expectAccessible(page, `Réglages with its devices, ${width}px`);
      await sync.getByRole("link", { name: /^Mots de récupération/ }).click();
      await expect(page).toHaveURL("/phrase");
      const title = page.getByRole("heading", {
        name: "Tes 12 mots de récupération",
      });
      await expect(title).toBeVisible();
      // Never against the window's edge (G-20).
      const box = await title.boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(16);
      await page.goBack();
      await expect(page).toHaveURL("/settings");
    }
    await shoot(page, "settings");

    // The old address: the section, on screen.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/devices");
    await expect(page).toHaveURL("/settings#appareils");
    await expect(
      main.getByRole("heading", { level: 2, name: "Appareils" }),
    ).toBeInViewport();
    for (const c of contexts) await c.close();
  });

  test("a new Pocket, setup not begun: /devices still lands on Appareils, the rest opens Premiers pas", async ({
    browser,
    baseURL,
  }) => {
    const { contexts, pages } = await browsers(browser, baseURL as string, 1);
    const page = pages[0] as Page;
    await firstDevice(page);
    const opened = Date.now();
    await page.goto("/devices");
    // The first run is decided once the store has pulled to the end.
    await synced(page, opened);
    await expect(
      page.getByRole("main").getByRole("list", { name: "Appareils" }),
    ).toBeInViewport();
    await expect(page).toHaveURL("/settings#appareils");
    await shoot(page, "settings-before-setup");
    await page.goto("/");
    await expect(page).toHaveURL("/setup/start-day");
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
    await seedUnderWords(
      first,
      baseURL as string,
      account.tokens[3] as string,
      pocketId,
      words,
    );

    for (const page of [second, third]) {
      await page.goto("/plan");
      await page
        .getByRole("button", { name: "Je n’ai pas mon téléphone" })
        .click();
      await typeWords(page, words);
      await expect(page.getByRole("heading", { name: ADD_TITLE })).toBeHidden();
    }

    await first.goto("/settings");
    const list = first.getByRole("list", { name: "Appareils" });
    // The three browsers and the phone played in Node.
    await expect(list.getByRole("listitem")).toHaveCount(4);
    // Three browsers of one name: the day each was added tells them apart.
    await expect(list.getByText(/^Cet appareil · ajouté le /)).toBeVisible();
    await expect(
      list.getByText(/^Vu aujourd’hui · ajouté le \d{1,2}(er)? \S+$/),
    ).toHaveCount(2);
    await expect(list.getByText("Vu aujourd’hui", { exact: true })).toHaveCount(
      1,
    );
    await expectAccessible(first, "Appareils");
    await shoot(first, "devices");

    // Rename one of the other browsers (the list's last two are theirs:
    // seen before the phone).
    const others = list.getByRole("button", {
      name: /^Plus d’actions pour Chrome/,
    });
    await others.last().click();
    await first.getByRole("menuitem", { name: "Renommer" }).click();
    await first.getByLabel("Nom de l’appareil").fill("Ordi du salon");
    await first.getByRole("button", { name: "Enregistrer" }).click();
    await expect(
      list.getByText("Ordi du salon", { exact: true }),
    ).toBeVisible();

    // Remove it, lost or stolen.
    await first
      .getByRole("button", { name: "Plus d’actions pour Ordi du salon" })
      .click();
    await first.getByRole("menuitem", { name: "Retirer cet appareil" }).click();
    const dialog = first.getByRole("dialog", {
      name: "Retirer « Ordi du salon » ?",
    });
    await expect(dialog).toBeVisible();
    await dialog
      .getByRole("checkbox", { name: "Il a été perdu ou volé" })
      .check();
    await expectAccessible(first, "the revoke dialog");
    await shoot(first, "revoke-dialog");
    await dialog.getByRole("button", { name: "Retirer" }).click();
    await expect(
      first.getByText("Ordi du salon retiré, nouvelle clé en place"),
    ).toBeVisible({ timeout: 60_000 });
    await expect(list.getByRole("listitem")).toHaveCount(3);
    expect(await epochsOf(pocketId)).toEqual([2]);

    // The removed browser is told so (401 device_revoked: the revoked
    // page, not the sign-in); the other one's key is stale: it pairs
    // again, here with the words.
    await second.goto("/plan");
    await third.goto("/plan");
    const removed = (p: Page) => p.url().includes("/unlock?etat=retire");
    await expect
      .poll(() => [second, third].filter(removed).length, { timeout: 15_000 })
      .toBe(1);
    const gone = removed(second) ? second : third;
    await expect(
      gone.getByRole("heading", {
        name: "Ce navigateur a été retiré de ton Pocket.",
      }),
    ).toBeVisible();
    await expectAccessible(gone, "the removed browser");
    const kept = removed(second) ? third : second;
    await expect(kept.getByRole("heading", { name: ADD_TITLE })).toBeVisible({
      timeout: 15_000,
    });
    await kept
      .getByRole("button", { name: "Je n’ai pas mon téléphone" })
      .click();
    await typeWords(kept, words);
    await expect(kept.getByRole("heading", { name: ADD_TITLE })).toBeHidden();
    for (const c of contexts) await c.close();
  });

  test("a browser not remembered removes a lost one: it keeps its budget under the new key, no pairing again", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const { account, contexts, pages, spare } = await browsers(
      browser,
      baseURL as string,
      2,
    );
    const [first, second] = pages as [Page, Page];
    const words = await firstDevice(first);
    const pocketId = await pocketOf(account.userId);
    const envelopeApi = await phone(baseURL as string, spare);
    const { envelope } = await envelopeApi.keysEnvelopeGet();
    if (!envelope) throw new Error("no envelope");
    const dataKey = await dataKeyFromWords(
      provider,
      words,
      base64urlToBytes(envelope.blob),
      envelope.epoch,
    );
    expect(await seedEncrypted(pocketId, dataKey)).toBeGreaterThan(0);

    // The second browser opens Appareils with the words, not remembered:
    // its key lives in the tab's memory only.
    await second.goto("/settings");
    await second
      .getByRole("checkbox", { name: "Se souvenir de ce navigateur" })
      .uncheck();
    await second
      .getByRole("button", { name: "Je n’ai pas mon téléphone" })
      .click();
    await typeWords(second, words);
    await expect(second.getByRole("heading", { name: ADD_TITLE })).toBeHidden();

    // It removes the first one, lost: the key changes.
    const list = second.getByRole("list", { name: "Appareils" });
    const other = list
      .getByRole("listitem")
      // Its spoken label, not the menu's _Retirer cet appareil_.
      .filter({ hasNotText: /, cet appareil[.,]/ })
      .filter({ hasNotText: "Pixel 8" });
    await other.getByRole("button", { name: /^Plus d’actions pour / }).click();
    await second
      .getByRole("menuitem", { name: "Retirer cet appareil" })
      .click();
    const dialog = second.getByRole("dialog", { name: /^Retirer « / });
    await dialog
      .getByRole("checkbox", { name: "Il a été perdu ou volé" })
      .check();
    await dialog.getByRole("button", { name: "Retirer" }).click();

    // It holds no words: the new key's are shown and noted before it takes
    // effect. Until then the ones the person has open the budget.
    await expect(second).toHaveURL(/\/phrase$/, { timeout: 60_000 });
    await expect(
      second.getByText(
        "Note ces nouveaux mots : ils remplaceront les anciens. D’ici là, garde les deux.",
      ),
    ).toBeVisible();
    // The rows under the new key wait beside the ones in use.
    expect(await epochsOf(pocketId)).toEqual([1, 2]);
    const opens = async (typed: string[]) => {
      const now = (await envelopeApi.keysEnvelopeGet()).envelope;
      if (!now) return null;
      const blob = base64urlToBytes(now.blob);
      return dataKeyFromWords(provider, typed, blob, now.epoch).then(
        () => now.epoch,
        () => null,
      );
    };
    expect(await opens(words)).toBe(1);
    const labels = await second
      .getByRole("list", { name: "Tes 12 mots" })
      .getByRole("listitem")
      .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? ""));
    const made = labels.map((l) => l.replace(/^Mot n° \d+, /, ""));
    await expectAccessible(second, "the new words");
    await shoot(second, "phrase-to-note");
    await second
      .getByRole("link", { name: "Imprimer le kit de récupération" })
      .click();
    await expect(second).toHaveURL(/\/phrase\/kit$/);
    await expectPaperKit(second);
    await second.getByRole("link", { name: "Retour" }).click();
    await expect(second).toHaveURL(/\/phrase$/);
    // Noted while the server doesn't answer: the page stays, and it, Réglages
    // and the sign-out say that the old ones count.
    const envelopes = "**/api/keys/envelope";
    await second.route(envelopes, (route) =>
      route.request().method() === "PUT"
        ? route.fulfill({ status: 503, body: "" })
        : route.continue(),
    );
    await second.getByRole("button", { name: "C’est noté" }).click();
    await expect(
      second.getByRole("status").filter({
        hasText:
          "Tes mots n’ont pas changé : les anciens ouvrent toujours ton budget. Pocket réessaiera : garde aussi les nouveaux.",
      }),
    ).toBeVisible();
    await expect(second).toHaveURL(/\/phrase$/);
    expect(await opens(words)).toBe(1);
    await expectAccessible(second, "noted words that wait");
    await shoot(second, "phrase-waits");
    await second.getByRole("link", { name: "Réglages" }).first().click();
    const row = second
      .getByRole("main")
      .getByRole("link", { name: /^Mots de récupération/ });
    await expect(row).toContainText("En attente");
    await shoot(second, "settings-words-wait");
    await second
      .getByRole("region", { name: "Compte Google" })
      .getByRole("button", { name: "Se déconnecter", exact: true })
      .click();
    const leaving = second.getByRole("alertdialog", {
      name: /^Se déconnecter/,
    });
    await expect(
      leaving.getByText(/^Tes nouveaux mots n’ont pas remplacé les anciens\./),
    ).toBeVisible();
    await expect(
      leaving.getByRole("button", { name: "Se déconnecter" }),
    ).toBeDisabled();
    await shoot(second, "sign-out-words-wait");
    await leaving.getByRole("button", { name: "Annuler" }).click();
    // It answers again: an edit is synced, and the change goes on by itself.
    await second.unroute(envelopes);
    await second
      .getByRole("combobox", { name: "Compte par défaut" })
      .selectOption({ index: 1 });
    await expect
      .poll(() => epochsOf(pocketId), { timeout: 60_000 })
      .toEqual([2]);
    expect(await opens(made)).toBe(2);
    expect(await opens(words)).toBeNull();

    await expect(row).toContainText("Notés");

    // No reload, so the new key is still in the tab: the store opened again
    // under it and pulled the re-sealed records; no pairing page.
    const marker = second.locator("[data-local-store]");
    await expect(marker).toHaveAttribute("data-local-store", "ready");
    await expect(marker).not.toHaveAttribute("data-local-synced-at", "");
    await expect(second.getByRole("heading", { name: ADD_TITLE })).toBeHidden();
    await second.getByRole("link", { name: "Réglages" }).first().click();
    await expect(list.getByText("Cet appareil", { exact: true })).toBeVisible();
    for (const c of contexts) await c.close();
  });
});
