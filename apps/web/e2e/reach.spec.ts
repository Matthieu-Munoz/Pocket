// Every page can be reached by clicks at 390 px (G-28): from Accueil, the
// links a person sees (a menu's too, when its button shows), page after page.
// The pages come from the app's own folders, so a new one without a way in
// fails here. The example world, the clock pinned to Thursday 10 December
// 2026. Read-only.
import { readdirSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import type { Page } from "@playwright/test";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { expect, homePocket, test } from "./fixtures";

test.use({ viewport: { width: 390, height: 844 } });

const APP = join(__dirname, "../src/app");

/** Pages unavailable to this signed-in Thursday fixture, and why. */
const NOT_LED_TO: Record<string, string> = {
  "/check-in": "Home’s weekly slip is due on Sunday (check-in.spec)",
  "/connexion": "signed out only",
  "/unlock": "shown by the key gate, over any page",
  "/appareil": "public, opened by scanning a pairing code (keys.spec)",
  "/kit": "the component gallery, for development",
  "/setup/start-day": "Premiers pas, opened by the first run",
  "/setup/accounts": "Premiers pas",
  "/setup/pots": "Premiers pas, an older step: goes to the plan",
  "/setup/groups": "Premiers pas, an older step: goes to the plan",
  "/setup/lines": "Premiers pas",
  "/setup/already": "Premiers pas",
  "/phrase": "its row shows once this browser holds the words (keys.spec)",
  "/phrase/kit": "from /phrase (keys.spec)",
  "/phrase/new": "after Changer mes mots de récupération (tabs.spec)",
  "/phrase/new/kit": "from /phrase/new (tabs.spec)",
};

/** `/accounts/[id]` and its like, from the folders holding a `page.tsx`. */
function pages(): string[] {
  return readdirSync(APP, { recursive: true, encoding: "utf8" })
    .filter((f) => basename(f) === "page.tsx" && !f.includes("@"))
    .map((f) => relative(APP, join(APP, f)).split(sep).slice(0, -1))
    .map((parts) => `/${parts.filter((p) => !p.startsWith("(")).join("/")}`);
}

const asRegExp = (page: string) =>
  new RegExp(`^${page.replace(/\[[^\]]+\]/g, "[^/]+")}$`);

/** The page's links a person can press, the items of its open-able menus included. */
function links(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const visible = (el: Element | null) =>
      el instanceof HTMLElement &&
      el.checkVisibility({ visibilityProperty: true }) &&
      el.getBoundingClientRect().width > 1;
    return Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]"))
      .filter((a) => {
        const menu = a.closest("[popover]");
        return menu
          ? visible(document.querySelector(`[popovertarget="${menu.id}"]`))
          : visible(a);
      })
      .filter((a) => a.origin === location.origin)
      .map((a) => a.pathname);
  });
}

test("every page can be reached by clicks from Accueil at 390 px", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const all = pages();
  // A fixed segment names its page before a `[id]` does.
  const pageOf = (path: string) =>
    all.find((p) => p === path) ?? all.find((p) => asRegExp(p).test(path));
  const reached = new Set<string>(["/"]);
  const queue = ["/"];
  for (let url = queue.shift(); url; url = queue.shift()) {
    await page.goto(url);
    await expect(page.locator("main").first()).toBeVisible();
    // The shell comes first, its page streams into it.
    await expect(page.locator("main").first()).not.toBeEmpty();
    await expect(page.locator("[data-skeleton]:visible")).toHaveCount(0);
    await expect(page.getByText("Chargement…")).toHaveCount(0);
    const led = await links(page);
    // A closed month's figure is a button: it opens the close.
    if (url === "/") {
      await page
        .getByRole("link", { name: "Mois précédent" })
        .filter({ visible: true })
        .first()
        .click();
      await homePocket(page, "Il restait").getByRole("button").first().click();
      await page.waitForURL("/close/2026-11");
      led.push("/close/2026-11");
    }
    // On a phone Abonnements opens inside Plan. Its saved URL still
    // needs to show the same upcoming payments in the same order.
    if (url === "/plan") {
      await page
        .getByRole("link", { name: "Abonnements", exact: true })
        .click();
      await expect(page).toHaveURL(/\/subscriptions$/);
      const payments = page
        .getByRole("main")
        .locator("button[aria-expanded]")
        .filter({
          hasText: /Téléphone|Netflix|Stockage en ligne/,
        });
      await expect(payments).toHaveCount(3);
      const fromPlan = await payments.allTextContents();
      await page.goto("/plan?panel=subscriptions");
      await expect(payments).toHaveText(fromPlan);
      led.push("/subscriptions");
    }
    // A loan now opens under its bar. A saved loan URL must still open
    // the same panel, with the same payment selected.
    if (url === "/accounts") {
      const car = page.getByRole("button", { name: /^Prêt auto, reste/ });
      const payment = page
        .getByRole("group", { name: "Prêt auto" })
        .getByRole("radio", { name: "216 €" });
      await car.click();
      await expect(payment).toBeChecked();
      const saved = `/accounts/loans/${exampleIds.accounts.pretAuto}`;
      await page.goto(saved);
      await expect(car).toHaveAttribute("aria-expanded", "true");
      await expect(payment).toBeChecked();
      await expect(page).toHaveURL(/\/accounts#loan=/);
      led.push(
        saved,
        `/accounts/${exampleIds.accounts.compteCourant}`,
        `/accounts/pots/${exampleIds.pots.voyage}`,
      );
    }
    // The previous year link lands on the inline timeline.
    if (url === "/ahead") {
      await page.goto("/ahead/year");
      await expect(
        page.getByRole("slider", { name: "Mois affiché" }),
      ).toBeVisible();
      led.push("/ahead/year");
    }
    for (const path of led) {
      const found = pageOf(path);
      if (!found || reached.has(found)) continue;
      reached.add(found);
      // Add opens over the page: its own links are the page's.
      if (found !== "/add") queue.push(path);
    }
  }
  const missing = all.filter((p) => !reached.has(p) && !(p in NOT_LED_TO));
  expect(missing).toEqual([]);
  // The list above stays honest: a page it names that gets a way in leaves it.
  expect(Object.keys(NOT_LED_TO).filter((p) => !all.includes(p))).toEqual([]);
});
