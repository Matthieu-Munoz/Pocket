// Abonnements (subscriptions.md) on the example world, in the browser's
// store (local-first), today pinned to 10 December 2026: Téléphone, Netflix
// and Stockage en ligne, so the 12 months from décembre hold 12 + 12 + 1
// payments (phase 3, Task S1).
// Screenshots, with E2E_SHOTS set (fixtures.ts, shotsDir): compact and
// expanded, light and dark.
import type { Page } from "@playwright/test";
import {
  exampleIds,
  exampleWorld,
  exampleWorldSchema,
} from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";

// The example world, in the browser's store.
test.use({ seed: exampleWorld });

async function shoot(page: Page, name: string) {
  const dir = shotsDir("v-web-plan");
  if (!dir) return skipShots(page, { width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${scheme}.png`,
        fullPage: true,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
}

/** The phone's screen as it is (not the full page): a sticky part in place. */
async function shootPhone(page: Page, name: string) {
  const dir = shotsDir("v-web-plan");
  if (!dir) return;
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${dir}/${name}-390-${scheme}.png` });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test("read a month, trial, stop and resume", async ({ app: page }) => {
  await page.goto("/subscriptions");
  const reader = page.getByRole("slider", { name: "Mois par mois" });
  await expect(reader).toHaveAttribute("aria-valuetext", /31,98.*383,75/);
  await shoot(page, "subscriptions");
  await reader.press("Home");
  for (let i = 0; i < 3; i++) await reader.press("ArrowRight");
  await expect(reader).toHaveAttribute("aria-valuetext", /mars 2027.*59,47/);
  await reader.press("Escape");
  await expectAccessible(page, "Abonnements");
  await page.setViewportSize({ width: 390, height: 844 });
  const row = page.getByRole("button", { name: /^Netflix/ });
  await row.click();
  await page.getByRole("button", { name: "Tester sans" }).click();
  await expect(reader).toHaveAttribute("aria-valuetext", /18,49/);
  // The row folded over the button: the focus is on it (WB-47).
  await expect(row).toBeFocused();
  await expectAccessible(page, "Tester sans");
  // The trial's tray sticks to the foot of the phone's screen (RC10, WP-07).
  const stop = page.getByRole("button", { name: "Arrêter Netflix" });
  await expect(stop).toBeInViewport();
  // On a phone it comes after the pocket and the list, held at the foot of
  // the screen, not over the pocket.
  const tray = page.locator(".obj-tray");
  const trayBox = await tray.boundingBox();
  const pocketBox = await page
    .locator("main .obj-pocket")
    .first()
    .boundingBox();
  expect(trayBox?.y ?? 0).toBeGreaterThan(pocketBox?.y ?? Infinity);
  expect(
    Math.abs((trayBox?.y ?? 0) + (trayBox?.height ?? 0) - 844),
  ).toBeLessThanOrEqual(2);
  await shootPhone(page, "trial-tray");
  await stop.click();
  // Among _Arrêtés_ now, where it still opens on its line (PL-80).
  await expect(row).toHaveText(/par an$/);
  await expect(row).toBeFocused();
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(row).toContainText("13,49");
  await expect(row).toBeFocused();
  await row.click();
  await page.getByRole("button", { name: "Tester sans" }).click();
  await stop.click();
  await expect(row).toHaveText(/par an$/);
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.getByRole("link", { name: "Modifier" }).and(page.locator(":visible")),
  ).toHaveAttribute("href", /\/plan#line=/);
  await page.getByRole("button", { name: "Reprendre" }).click();
  await expect(row).toContainText("13,49");
  await expect(row).toBeFocused();
});

/** Netflix due on the 8th, paid `amount` this month. */
function netflixPaid(amount: number) {
  const seed = structuredClone(exampleWorld);
  const line = seed.lines.find((l) => l.id === exampleIds.lines.netflix);
  const [model] = seed.transactions.filter((t) => t.type === "expense");
  if (!line || !model) throw Error("no Netflix");
  line.dueDay = 8;
  seed.transactions.push({
    ...model,
    id: "01939a00-0000-7000-8000-00000000f001" as typeof model.id,
    lineId: line.id,
    amount,
    date: "2026-12-08" as typeof model.date,
    countsFor: "2026-12" as typeof model.countsFor,
    occurrenceMonth: "2026-12" as typeof model.occurrenceMonth,
    source: "automatic",
  });
  return exampleWorldSchema.parse(seed);
}

test.describe("a subscription paid this month", () => {
  test.use({ seed: netflixPaid(1349) });
  test("a row's menu, its payments and Accueil's link (PL-75, PL-76, PL-85)", async ({
    app: page,
  }) => {
    const id = exampleIds.lines.netflix;
    await page.goto(`/subscriptions#open=${id}`);
    const row = page.getByRole("button", { name: /^Netflix/ });
    await expect(row).toHaveAttribute("aria-expanded", "true");
    await expect(row).toBeFocused();
    await shoot(page, "row-open");
    const payments = page
      .getByRole("link", { name: /payés depuis/ })
      .and(page.locator(":not([inert] *)"));
    await expect(payments).toHaveAttribute(
      "href",
      new RegExp(`/activity\\?period=all#line=${id}`),
    );
    await payments.click();
    await expect(page).toHaveURL(/\/activity[?#]/);
    await page.goBack();
    await expect(row).toHaveAttribute("aria-expanded", "true");
    await row.click({ button: "right" });
    const menu = page.getByRole("menu", { name: "Netflix" });
    await expect(menu.getByRole("menuitem")).toHaveText([
      /Tester sans/,
      /Autre prix/,
      /Modifier/,
      /Voir les opérations/,
    ]);
    await menu.getByRole("menuitem", { name: "Autre prix" }).click();
    const sheet = page.getByRole("dialog", { name: /Nouveau prix/ });
    await sheet.locator("input").first().fill("15");
    // The browser's own arrows ask before the price is lost (HZ-16).
    await page.evaluate(() => history.forward());
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Continuer" })
      .click();
    await sheet.locator("input").first().press("Enter");
    await expect(sheet).toBeHidden();
    await expect(row).toContainText("15 €");
  });
});

test.describe("a debit dearer than its price", () => {
  test.use({ seed: netflixPaid(1499) });
  test("can be only once: the price stays, and Annuler brings the slip back (PL-78)", async ({
    app: page,
  }) => {
    await page.goto("/subscriptions");
    const slip = page.locator(".obj-slip", { hasText: "Netflix a augmenté" });
    await expect(slip).toBeVisible();
    await shoot(page, "once");
    await page.setViewportSize({ width: 320, height: 640 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    await slip.getByRole("button", { name: "Juste cette fois" }).click();
    await expect(slip).toBeHidden();
    await expect(page.getByRole("button", { name: /^Netflix/ })).toContainText(
      "13,49 €",
    );
    await page.getByRole("button", { name: "Annuler", exact: true }).click();
    await expect(slip).toBeVisible();
  });
});

test("Escape clears the month before the subscription trial", async ({
  app: page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto("/subscriptions");
  const reader = page.getByRole("slider", { name: "Mois par mois" });
  await page.getByRole("button", { name: /^Netflix/ }).click();
  await page.getByRole("button", { name: "Tester sans" }).click();
  const after = page.getByRole("radio", { name: /Après le 15/ });
  await after.click();
  await reader.press("Home");
  for (let i = 0; i < 11; i++) await reader.press("ArrowRight");
  await expect(reader).toHaveAttribute(
    "aria-valuetext",
    /novembre 2027.*15,99/,
  );
  await reader.press("Escape");
  await expect(reader).toBeFocused();
  await expect(reader).toHaveAttribute("aria-valuetext", /sans Netflix.*18,49/);
  await expect(after).toHaveAttribute("aria-checked", "true");
  await reader.press("Home");
  await expect(reader).toHaveAttribute("aria-valuetext", /décembre.*29,48/);
  await after.press("Escape");
  await expect(reader).toHaveAttribute("aria-valuetext", /sans Netflix.*18,49/);
  await reader.press("Escape");
  await expect(after).toHaveCount(0);
  await expect(reader).toHaveAttribute("aria-valuetext", /31,98/);
});

function yearlySubscriptions(name: string) {
  const seed = structuredClone(exampleWorld);
  const lines = seed.lines.filter((l) => l.subscription);
  for (const [i, line] of lines.entries()) {
    Object.assign(line, {
      amount: i === 2 ? 3000 : 1206,
      frequency: "yearly",
      anchorMonth: "2027-03",
      dueDay: 25 + i,
    });
    if (i === 1) line.name = name;
  }
  return exampleWorldSchema.parse(seed);
}

test.describe("long yearly subscription", () => {
  const name = "Médiathèque de la communauté de communes";
  test.use({ seed: yearlySubscriptions(name) });
  test("the single name and stop action fit on a small phone", async ({
    app: page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
    await page.setViewportSize({ width: 320, height: 480 });
    await page.goto("/subscriptions");
    const row = page.getByRole("button", { name: /^Médiathèque/ });
    await row.click();
    await page.getByRole("button", { name: "Tester sans" }).click();
    const stop = page.getByRole("button", {
      name: `Arrêter ${name}`,
      exact: true,
    });
    await expect(stop).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const label = `Par mois, sans ${name}`;
    const heading = page.getByText(label, { exact: true });
    await expect(
      page.getByRole("slider", { name: "Mois par mois" }),
    ).toHaveAttribute("aria-valuetext", new RegExp(`${label}.*3,51`));
    const dir = shotsDir("v-web-plan");
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: width === 320 ? 480 : 900 });
      await page.keyboard.press("Home");
      await expect(heading).toBeInViewport({ ratio: 1 });
      await expect(stop).toBeInViewport({ ratio: 1 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      if (dir)
        await page.screenshot({ path: `${dir}/trial-long-${width}-dark.png` });
    }
    await page.setViewportSize({ width: 320, height: 480 });
    await stop.click();
    await expect(row).toHaveText(/par an$/);
    await expect(page.getByRole("button", { name: "Reprendre" })).toBeVisible();
  });
});

test.describe("unbroken subscription name", () => {
  const name = "MédiathèqueIntercommunaleDeBoisGuillaume";
  test.use({ seed: yearlySubscriptions(name) });
  test("a stopped name wraps beside Reprendre", async ({ app: page }) => {
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
    await page.setViewportSize({ width: 320, height: 480 });
    await page.goto("/subscriptions");
    const row = page.getByRole("button", { name: /^Médiathèque/ });
    await row.click();
    await page.getByRole("button", { name: "Tester sans" }).click();
    await page.getByRole("button", { name: `Arrêter ${name}` }).click();
    const resume = page.getByRole("button", { name: "Reprendre" });
    await expect(resume).toBeVisible();
    await page.reload();
    await expect(resume).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.keyboard.press("End");
    await expect(page.getByText(name, { exact: true })).toBeInViewport();
    const dir = shotsDir("v-web-plan");
    if (dir)
      await page.screenshot({ path: `${dir}/stopped-unbroken-320-dark.png` });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
    await expect(resume).toBeInViewport({ ratio: 1 });
    await resume.click();
    await expect(row).toBeVisible();
  });
});

test("a row's menu opens with the network gone, once the screen is up", async ({
  app: page,
}) => {
  await page.goto("/subscriptions");
  const row = page.getByRole("button", { name: /^Netflix/ });
  await row.waitFor();
  await page.waitForLoadState("networkidle");
  await page.context().setOffline(true);
  await row.click({ button: "right" });
  await expect(page.getByRole("menu", { name: "Netflix" })).toBeVisible();
  await page.context().setOffline(false);
});

test("an existing bill can join without a duplicate", async ({ app: page }) => {
  await page.goto("/subscriptions");
  await page.getByRole("button", { name: "Nouveau" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Nom").fill("elec");
  // It can also be another one: the form is free again (B5).
  await sheet
    .getByRole("button", { name: "Créer un autre abonnement" })
    .click();
  await expect(
    sheet.getByRole("button", { name: "Ajouter au plan" }),
  ).toBeVisible();
  await sheet.getByLabel("Nom").fill("");
  await sheet.getByLabel("Nom").fill("loye");
  await expect(
    sheet.getByRole("button", { name: "L’ajouter ici" }),
  ).toBeVisible();
  await sheet.getByLabel("Nom").fill("elec");
  await sheet.getByRole("button", { name: "Ajouter au plan" }).waitFor();
  await page.keyboard.press("Escape");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Abandonner" })
    .click();
  await page.getByRole("button", { name: "Nouveau" }).click();
  await sheet.getByLabel("Nom").fill("elec");
  // Enter doesn't choose between the two: the button does.
  await sheet.getByLabel("Nom").press("Enter");
  await expect(
    sheet.getByRole("button", { name: "Créer un autre abonnement" }),
  ).toBeVisible();
  await sheet.getByRole("button", { name: "L’ajouter ici" }).click();
  await expect(page.getByRole("button", { name: /^Électricité/ })).toHaveCount(
    1,
  );
});
test("new yearly subscription, reminder and price", async ({ app: page }) => {
  await page.goto("/subscriptions");
  await page.getByRole("button", { name: "Nouveau" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Nom").fill("Cinéma");
  await sheet.locator("input").first().fill("60");
  await sheet.getByRole("radio", { name: "Tous les ans" }).click();
  await sheet.getByRole("button", { name: "Ajouter au plan" }).click();
  const row = page.getByRole("button", { name: /^Cinéma/ });
  await row.click();
  await page.getByLabel("Me prévenir").first().selectOption("week");
  await page.getByRole("button", { name: "Autre prix" }).click();
  await sheet.locator("input").first().fill("75");
  await sheet.getByRole("button", { name: "Changer le prix" }).click();
  await expect(row).toContainText("75 €");
});

for (const mode of ["no-preference", "reduce"] as const) {
  test(`trying two subscriptions is reversible and respects ${mode}`, async ({
    app: page,
  }) => {
    await page.emulateMedia({ reducedMotion: mode });
    await page.goto("/subscriptions");
    const ink = page.locator(".obj-total > [aria-hidden]").first();
    await expect(ink).toContainText("31,98");
    await page.getByRole("button", { name: /^Netflix/ }).click();
    await ink.evaluate((node) => {
      const values = new Set<number>();
      new MutationObserver(() => {
        values.add(Number(node.textContent?.replace(/\D/g, "")));
      }).observe(node, { subtree: true, characterData: true, childList: true });
      Object.assign(window, { trialValues: values });
    });
    await page.getByRole("button", { name: "Tester sans" }).click();
    await expect(ink).toContainText("18,49");
    const values = await page.evaluate(() => [
      ...(window as unknown as { trialValues: Set<number> }).trialValues,
    ]);
    expect(
      values.some((n) => n > 1849 && n < 3198),
      values.join(","),
    ).toBe(mode === "no-preference");
    await page.getByRole("button", { name: /^Téléphone/ }).click();
    await page.getByRole("button", { name: "Tester sans" }).click();
    await expect(ink).toContainText("2,50");
    await page.getByRole("radio", { name: "Après le prochain" }).click();
    await expect(
      page.getByRole("radio", { name: "Après le prochain" }),
    ).toHaveAttribute("aria-checked", "true");
    // The lock's tray: one reminder, no remaining-to-pay sentence (WP-06).
    await expect(
      page.getByText("Pense à les résilier de ton côté."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Tout garder" }).click();
    await expect(ink).toContainText("31,98");
  });
}

test("the final payment can be kept and a trial can never stop it twice", async ({
  app: page,
}) => {
  await page.goto("/subscriptions");
  const reader = page.getByRole("slider", { name: "Mois par mois" });
  await reader.press("Home");
  await expect(reader).toHaveAttribute("aria-valuetext", /2 paiements/);
  await reader.press("Escape");
  const row = page.getByRole("button", { name: /^Netflix/ });
  await row.click();
  await page.getByRole("button", { name: "Tester sans" }).click();
  await page.getByRole("radio", { name: /Après le 15/ }).click();
  await page.getByRole("button", { name: "Arrêter Netflix" }).click();
  await expect(row).toContainText("dernier paiement");
  await row.click();
  await expect(page.getByRole("button", { name: "Tester sans" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("button", { name: "Autre prix" })).toHaveCount(0);
  // The row's: the trial's tray, inert, may still be leaving with its own.
  await page
    .getByRole("button", { name: "Le garder" })
    .and(page.locator(":not([inert] *)"))
    .click();
  await expect(row).not.toContainText("dernier paiement");
  await expect(reader).toHaveAttribute("aria-valuetext", /31,98/);
});

test("the new sheet's pick rows, days from 1er, and a guarded Escape", async ({
  app: page,
}) => {
  await page.goto("/subscriptions");
  await page.getByRole("button", { name: "Nouveau" }).first().click();
  const sheet = page.getByRole("dialog", { name: "Nouvel abonnement" });
  const day = sheet.getByLabel("Jour");
  await expect(day.locator("option").first()).toHaveText("1er");
  await expect(day.locator("option").last()).toHaveText("31");
  await sheet.getByRole("radio", { name: "Tous les ans" }).click();
  await expect(sheet.getByLabel("Mois")).toBeVisible();
  // Nothing typed yet: the lock asks for what is missing.
  await sheet.getByRole("button", { name: "Ajouter au plan" }).click();
  await expect(sheet.getByRole("alert")).toHaveText("Il manque le montant");
  await sheet.getByLabel("Nom").fill("Cinéma");
  await page.keyboard.press("Escape");
  const ask = page.getByRole("alertdialog");
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "Abandonner" }).click();
  await expect(sheet).toBeHidden();
});

// WT1: Plan's header on _Septembre_ (the longest name, closed: its check
// too) keeps the name whole beside _+ Ligne_ on a 360 phone (seeded here,
// the plan world has no closed month).
test("Plan's header at 360 keeps Septembre whole beside + Ligne", async ({
  app: page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/plan?month=2026-09");
  const name = page.locator("header.month-header h1 .truncate").first();
  await expect(name).toContainText("Septembre");
  expect(await name.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  // Septembre is closed: its check shows, on the name's row.
  const check = page
    .locator("header.month-header h1 .icon")
    .filter({ hasText: "task_alt" });
  await expect(check).toBeVisible();
  const [c, n] = await Promise.all([check.boundingBox(), name.boundingBox()]);
  expect(
    Math.abs(
      (c?.y ?? 0) + (c?.height ?? 0) / 2 - ((n?.y ?? 0) + (n?.height ?? 0) / 2),
    ),
  ).toBeLessThan(12);
  await expect(
    page.getByRole("button", { name: "Ajouter une ligne au plan" }),
  ).toBeVisible();
});

test.describe("a payment changes while the stop tray is open", () => {
  const seed = structuredClone(exampleWorld);
  const lines = seed.lines.filter((l) =>
    ["Salaire", "Netflix", "Téléphone"].includes(l.name),
  );
  for (const line of lines) {
    Object.assign(line, {
      startMonth: "2026-12",
      anchorMonth: "2026-12",
      automatic: line.name === "Salaire",
    });
    if (line.name === "Netflix")
      Object.assign(line, { amount: 1357, dueDay: 9 });
    if (line.name === "Téléphone")
      Object.assign(line, { amount: 500, dueDay: 23 });
  }
  test.use({
    seed: exampleWorldSchema.parse({
      ...seed,
      lines,
      transactions: [],
      closes: [],
      carried: [],
      pendingTransfers: [],
    }),
  });

  for (const group of [true, false]) {
    test(`reject the stale ${group ? "group" : "single"} stop without moving its last payment`, async ({
      app: page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({
        reducedMotion: group ? "reduce" : "no-preference",
      });
      await page.goto("/subscriptions");
      const netflix = page.getByRole("button", { name: /^Netflix/ });
      await expect(netflix).toContainText("9 déc.");
      const tryWithout = page.getByRole("button", { name: "Tester sans" });
      await netflix.click();
      await tryWithout.click();
      if (group) {
        await page.getByRole("button", { name: /^Téléphone/ }).click();
        await tryWithout.click();
      }
      const after = page.getByRole("radio", { name: /^Après/ });
      await after.click();
      await expect(after).toHaveAttribute("aria-checked", "true");
      const dir = shotsDir("v-web-plan");
      const capture = async (step: string) => {
        if (!dir) return;
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${dir}/stale-${group}-${step}.png` });
      };
      await capture("before");
      const home = await page.context().newPage();
      try {
        await home.goto("/");
        const slip = home
          .locator("[data-slip-front]")
          .filter({ hasText: "Netflix" });
        await slip.locator("[data-slip-do]").click();
        const sheet = home.getByRole("dialog", {
          name: "Montant de la facture",
        });
        await expect(
          sheet.getByRole("textbox", { name: "Montant" }),
        ).toHaveValue("13,57");
        await sheet.getByRole("button", { name: "Valider" }).click();
        await expect(sheet).toBeHidden();
        await page.bringToFront();
        await expect(netflix).toContainText("9 janv.");
        await expect(after).toHaveAttribute("aria-checked", "true");
        await capture("settled");
        await page
          .getByRole("button", {
            name: group ? "Arrêter ces 2" : "Arrêter Netflix",
          })
          .click();
        await expect
          .soft(page.getByText("Le plan a changé. Vérifie les montants."))
          .toBeVisible();
        await capture("applied");
        await page.reload();
        await expect(netflix).toContainText("9 janv.");
        await capture("saved");
        await expect(
          page.getByRole("slider", { name: "Mois par mois" }),
        ).toHaveAttribute("aria-valuetext", /18,57.*222,84/);
        await expect(page.getByText(/dernier paiement/)).toHaveCount(0);
      } finally {
        await home.close();
      }
    });
  }
});

test.describe("an earlier account debit remains due in this budget month", () => {
  const seed = structuredClone(exampleWorld);
  const account = seed.accounts.find((a) => a.name === "Compte courant");
  if (!account) throw Error("missing account");
  Object.assign(account, {
    monthStart: [{ fromMonth: "2026-09", startDay: 9 }],
  });
  for (const line of seed.lines.filter((l) => l.subscription)) {
    if (line.name === "Netflix")
      Object.assign(line, {
        automatic: false,
        amount: 1357,
        dueDay: 7,
        startMonth: "2026-11",
        anchorMonth: "2026-11",
      });
    else if (line.name === "Téléphone")
      Object.assign(line, {
        automatic: false,
        amount: 500,
        dueDay: 23,
        startMonth: "2026-12",
        anchorMonth: "2026-12",
      });
    else line.subscription = false;
  }
  test.use({
    seed: exampleWorldSchema.parse({
      ...seed,
      transactions: [],
      closes: [],
      carried: [],
      pendingTransfers: [],
    }),
  });

  for (const after of [false, true]) {
    test(`keep December 7 visible when stopping ${after ? "after January 7" : "now"}`, async ({
      app: page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({
        reducedMotion: after ? "reduce" : "no-preference",
      });
      await page.goto("/subscriptions");
      const december = page.getByRole("button", { name: /^Netflix.*7 déc\./ });
      const january = page.getByRole("button", { name: /^Netflix.*7 janv\./ });
      const section = page.locator("section").filter({
        has: page.getByRole("heading", { name: "D’ici au 4 janvier" }),
      });
      async function checkDue() {
        await expect(section).toContainText("18,57");
        await expect(december).toContainText("13,57");
        await expect(
          section.getByRole("button", { name: /^Téléphone/ }),
        ).toContainText(/5\s*€/);
      }
      await checkDue();
      await december.click();
      await page.getByRole("button", { name: "Tester sans" }).click();
      if (after)
        await page.getByRole("radio", { name: /Après le 7 janv/ }).click();
      await checkDue();
      await december.click();
      await expect(december).toHaveAttribute("aria-expanded", "true");
      await expect(january).toHaveAttribute("aria-expanded", "false");
      await expect(
        section.getByRole("button", { name: "Modifier" }),
      ).toHaveCount(0);
      await january.click();
      await expect(december).toHaveAttribute("aria-expanded", "false");
      await expect(january).toHaveAttribute("aria-expanded", "true");
      await page.getByRole("button", { name: "Arrêter Netflix" }).click();
      await expect(
        page.getByText("Arrêt enregistré dans le plan"),
      ).toBeVisible();
      await page.reload();
      await checkDue();
      if (after) await expect(january).toContainText("dernier paiement");
      else {
        // Stopped: it has no date any more.
        await expect(january).toHaveCount(0);
        await expect(
          page.getByRole("button", { name: "Reprendre" }),
        ).toBeVisible();
      }
    });
  }
});
