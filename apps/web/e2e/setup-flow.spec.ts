// Premiers pas in four steps (onboarding design § Setup): from an empty
// Pocket to Home, a setup stopped at a step that is gone, and a save that
// fails. Screenshots with E2E_SHOTS set: 390 and 1280 px, light and dark.
import type { Page } from "@playwright/test";
import type { SetupStep } from "@pocket/shared";
import type { ExampleWorld } from "@pocket/shared/fixtures/example-world";
import { firstMonthWorld } from "../src/ui/first-month/first-month.testing";
import {
  expect,
  expectAccessible,
  homeForecast,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";
import { expectNothingCut, expectNothingCutNarrow } from "./narrow";
import { pocketOf, relayState, waitForPush } from "./store";

const world = firstMonthWorld();
const NONE = { accounts: [], pots: [], groups: [], lines: [] };

/** An empty Pocket whose setup is at `step`. */
const at = (
  setupStep: SetupStep,
  more: Partial<ExampleWorld> = {},
): ExampleWorld => ({
  ...world,
  ...NONE,
  transactions: [],
  settings: { ...world.settings, setupStep, defaultAccountId: null },
  ...more,
});

test.use({ world: "seeded", today: "2026-12-10", pocket: "test" });

const main = (page: Page) => page.getByRole("main");
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const field = (page: Page, name: string) =>
  main(page).getByRole("textbox", { name, exact: true });
const step = (page: Page, n: number) =>
  page.getByRole("heading", {
    level: 1,
    name: new RegExp(`^Étape ${n} sur 4, `),
  });
/** The step's own foot: the one left stays in the page, hidden. */
const strip = (page: Page) =>
  page.locator("[data-pinned]").filter({ visible: true });
const bar = (page: Page, name: string) =>
  main(page).locator(".obj-bar").filter({ hasText: name });

async function shoot(page: Page, name: string) {
  const dir = shotsDir("setup-flow");
  if (!dir) return skipShots(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const size = page.viewportSize();
  for (const [width, height] of [
    [390, 844],
    [1280, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(250);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${colorScheme}.png`,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  if (size) await page.setViewportSize(size);
}

/** 320 px, then 130 % text on a 390 px phone: nothing is cut or scrolls sideways. */
async function expectRoom(page: Page, name: string) {
  await expectNothingCutNarrow(page, name);
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "130%";
  });
  await page.waitForTimeout(250);
  await expectNothingCut(page, `${name}-130`);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "";
  });
  if (size) await page.setViewportSize(size);
}

/** Every write to the browser's store fails after `kept` more, until undone. */
async function failWrites(page: Page, kept: number) {
  await page.evaluate((kept) => {
    const proto = IDBDatabase.prototype;
    const real = proto.transaction;
    let left = kept;
    proto.transaction = function (this: IDBDatabase, ...args) {
      if (args[1] === "readwrite" && left-- <= 0)
        throw new DOMException("no room", "QuotaExceededError");
      return real.apply(this, args);
    } as typeof real;
    (window as unknown as { heal: () => void }).heal = () => {
      proto.transaction = real;
    };
  }, kept);
  return () =>
    page.evaluate(() => (window as unknown as { heal: () => void }).heal());
}

const stored = async (page: Page) => {
  await waitForPush(page);
  return relayState(pocketOf(page));
};

test.describe("an empty Pocket", () => {
  test.use({ seed: at("start-day") });

  test("the four steps, end to end", async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/setup/start-day");
    await expect(step(page, 1)).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Étape précédente" }),
    ).toHaveCount(0);
    await expectAccessible(page, "step 1");
    await expectRoom(page, "step-1");
    await shoot(page, "1-day");
    // Another day has its small list in its own row, as locked.
    const day = page.getByRole("combobox", { name: "Un autre jour" });
    await expect(day).toBeHidden();
    const other = page.getByRole("radio", { name: "Un autre jour" });
    await other.check();
    await expect(day).toHaveValue("27");
    await expect(main(page)).toContainText("du 27 novembre au 26 décembre");
    const middle = async (of: typeof day) => {
      const box = await of.boundingBox();
      return box ? box.y + box.height / 2 : Number.NaN;
    };
    expect(Math.abs((await middle(day)) - (await middle(other)))).toBeLessThan(
      2,
    );
    // Large text too: the list hides none of its words.
    const size = page.viewportSize();
    await page.setViewportSize({ width: 360, height: 800 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    const words = await main(page)
      .getByText("Un autre jour", { exact: true })
      .evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect().right;
      });
    expect(words).toBeLessThanOrEqual((await day.boundingBox())?.x ?? 0);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
    });
    if (size) await page.setViewportSize(size);
    await day.selectOption("12");
    await expect(main(page)).toContainText("du 12 ");
    await expectAccessible(page, "step 1, another day");
    await expectRoom(page, "step-1-other");
    await shoot(page, "1-other-day");
    await page.getByRole("radio", { name: "Le 5" }).check();
    await expect(day).toBeHidden();
    await button(page, "Continuer").click();

    // _Compte courant_ is there; the others are one tap away.
    await expect(page).toHaveURL("/setup/accounts");
    await expect(step(page, 2)).toBeVisible();
    await field(page, "Compte courant").fill("1482,35");
    await button(page, "Compte épargne").click();
    await expect(field(page, "Compte épargne")).toBeFocused();
    await expect(main(page).locator("#ajouter-savings")).toHaveCount(0);
    await expectAccessible(page, "step 2");
    await expectRoom(page, "step-2");
    await shoot(page, "2-accounts");
    // Back and forth, nothing typed is lost and nothing is saved yet.
    await page.getByRole("link", { name: "Étape précédente" }).click();
    await expect(page).toHaveURL("/setup/start-day");
    await button(page, "Continuer").click();
    await expect(field(page, "Compte courant")).toHaveValue(/^1\s?482,35$/);
    await button(page, "Continuer").click();

    await expect(page).toHaveURL("/setup/lines");
    await expect(step(page, 3)).toBeVisible();
    await expect(strip(page)).toContainText("Marge prévue pour un mois—");
    await expectAccessible(page, "step 3, empty");
    await shoot(page, "3-plan-empty");
    const sheet = page.getByRole("dialog");
    const add = async (name: string, amount: string, check?: string) => {
      await button(page, name).click();
      await expect(sheet).toBeVisible();
      if (check) await expect(sheet).toContainText(check);
      const go = sheet.getByRole("button", { name: "Ajouter au plan" });
      await expect(go).toBeDisabled();
      await sheet.getByRole("textbox", { name: "Montant" }).fill(amount);
      await go.click();
      await expect(sheet).toBeHidden();
      // The button that opened it is gone: the bar takes the focus.
      await expect(bar(page, name)).toBeFocused();
      await expect(button(page, name)).toHaveCount(0);
    };
    await add("Salaire", "2400", "reçu le 5");
    await add("Loyer", "780", "prélevé le 5");
    await button(page, "Téléphone").click();
    await sheet.getByRole("button", { name: "Un jour plus tard" }).click();
    await expect(sheet).toContainText("prélevé le 13");
    await sheet.getByRole("button", { name: "Un jour plus tôt" }).click();
    await sheet.getByRole("textbox", { name: "Montant" }).fill("16");
    await expectAccessible(page, "a usual line's sheet");
    await shoot(page, "3-sheet");
    await page.keyboard.press("Enter");
    await expect(sheet).toBeHidden();
    await add("Courses", "300", "au fil du mois");
    await add(
      "Épargne",
      "80",
      "Pocket crée la poche Épargne dans ton compte épargne.",
    );
    await expect(strip(page)).toContainText(/1\s224\s€/);
    await expect(main(page).locator(".obj-bar")).toHaveCount(5);
    await expectAccessible(page, "step 3");
    await expectRoom(page, "step-3");
    await shoot(page, "3-plan");

    // It reopens on what it says, changes, and goes.
    await bar(page, "Loyer").click();
    await expect(sheet.getByRole("textbox", { name: "Montant" })).toHaveValue(
      "780",
    );
    await sheet.getByRole("textbox", { name: "Montant" }).fill("3000");
    await sheet.getByRole("button", { name: "Enregistrer" }).click();
    await expect(sheet).toBeHidden();
    await expect(strip(page)).toContainText(/996\s€ de trop/);
    await bar(page, "Loyer").click();
    await sheet.getByRole("button", { name: "Supprimer" }).click();
    await expect(button(page, "Loyer")).toBeFocused();
    await expect(bar(page, "Loyer")).toHaveCount(0);
    await button(page, "Annuler").click();
    await expect(bar(page, "Loyer")).toBeVisible();

    // _Autre ligne_ is Plan's editor.
    await button(page, "Autre ligne").click();
    await expect(
      page.getByRole("dialog", { name: "Nouvelle ligne" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await button(page, "Continuer").click();

    await expect(page).toHaveURL("/setup/already");
    await expect(step(page, 4)).toBeVisible();
    await expect(strip(page)).toContainText("Reste à dépenser aujourd’hui");
    await expectAccessible(page, "step 4");
    await expectRoom(page, "step-4");
    await shoot(page, "4-already");
    await button(page, "Commencer").click();
    await expect(page).toHaveURL("/");
    await expect(homeForecast(page)).toBeVisible();

    const state = await stored(page);
    expect(state.all("account").map((a) => a.name)).toEqual([
      "Compte courant",
      "Compte épargne",
    ]);
    expect(state.all("group")).toHaveLength(10);
    expect(state.all("line")).toHaveLength(5);
    expect(state.all("pot").map((p) => p.name)).toEqual(["Épargne"]);
  });
});

test.describe("a save that fails halfway", () => {
  test.use({ seed: at("accounts") });

  test("the accounts, then a line and its pot: another press makes one of each", async ({
    page,
  }) => {
    await page.goto("/setup/accounts");
    await field(page, "Compte courant").fill("1200");
    await button(page, "Espèces").click();
    await field(page, "Espèces").fill("50");
    let heal = await failWrites(page, 1);
    await button(page, "Continuer").click();
    const alert = main(page).getByRole("alert").filter({ hasText: /./ });
    await expect(alert).toBeVisible();
    await expect(page).toHaveURL("/setup/accounts");
    await expectAccessible(page, "step 2, a save that failed");
    await shoot(page, "2-failed");
    await heal();
    await alert.getByRole("button", { name: "Réessayer" }).click();
    await expect(page).toHaveURL("/setup/lines");

    await button(page, "Épargne").click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText(
      "Pocket crée un compte épargne et sa poche.",
    );
    await sheet.getByRole("textbox", { name: "Montant" }).fill("80");
    heal = await failWrites(page, 11);
    await sheet.getByRole("button", { name: "Ajouter au plan" }).click();
    await expect(
      sheet.getByRole("alert").filter({ hasText: /./ }),
    ).toBeVisible();
    await shoot(page, "3-sheet-failed");
    await heal();
    await sheet.getByRole("button", { name: "Ajouter au plan" }).click();
    await expect(sheet).toBeHidden();
    await expect(bar(page, "Épargne")).toHaveCount(1);

    const state = await stored(page);
    expect(
      state
        .all("account")
        .map((a) => a.name)
        .sort(),
    ).toEqual(["Compte courant", "Compte épargne", "Espèces"]);
    expect(state.all("group")).toHaveLength(10);
    expect(state.all("pot")).toHaveLength(1);
    expect(state.all("line")).toHaveLength(1);
  });
});

for (const [name, seed, groups] of [
  ["Poches", at("pots", { accounts: world.accounts }), 10],
  ["Groupes, none chosen yet", at("groups", { accounts: world.accounts }), 10],
  [
    "Groupes, some chosen",
    at("groups", {
      accounts: world.accounts,
      groups: world.groups.slice(0, 2),
    }),
    2,
  ],
] as const)
  test.describe(`a setup stopped at ${name}`, () => {
    test.use({ seed });

    test("reopens at the plan, from Home and from its old address", async ({
      page,
    }) => {
      await page.goto("/");
      await page
        .getByRole("link", { name: "Reprendre les premiers pas" })
        .click();
      await expect(page).toHaveURL("/setup/lines");
      await expect(step(page, 3)).toBeVisible();
      await page.goto(`/setup/${name === "Poches" ? "pots" : "groups"}`);
      await expect(page).toHaveURL("/setup/lines");
      // What was chosen stays; the starter groups come only with none.
      await button(page, "Continuer").click();
      await expect(page).toHaveURL("/setup/already");
      const state = await stored(page);
      expect(state.all("group")).toHaveLength(groups);
    });
  });
