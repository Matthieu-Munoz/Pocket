// What a hold on Add offers (pocket-objects § Add's shortcuts) and the group
// editor's taken colors (plan.md § Group editor), on the example world.
import type { Page } from "@playwright/test";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectAccessible,
  homeForecast,
  shotsDir,
  test,
} from "./fixtures";

test.use({ seed: exampleWorld, hasTouch: true });

const add = (page: Page) =>
  page.locator("[data-add-button]").filter({ visible: true });
// Add is in the page three times (sidebar, rail, dock), each with its pills.
const pill = (page: Page, name: string) =>
  page
    .locator("[data-second-action]")
    .filter({ hasText: name })
    .filter({ visible: true });
const addDialog = (page: Page, name: string) =>
  page.getByRole("dialog", { name });

async function shoot(page: Page, name: string) {
  const dir = shotsDir("add-shortcuts");
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

async function home(page: Page, width: number) {
  await page.setViewportSize({ width, height: 844 });
  await page.goto("/");
  await expect(homeForecast(page)).toBeVisible();
  await page.waitForLoadState("networkidle");
}

/** A real finger: holds Add, then slides onto `name` and lifts. */
async function holdAndSlide(page: Page, name: string | null, shot?: string) {
  const cdp = await page.context().newCDPSession(page);
  const centre = async (target: ReturnType<typeof add>) => {
    const box = await target.boundingBox();
    if (!box) throw new Error("not on screen");
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  // Those of the hold before, still leaving, would end this one as it starts.
  await expect(pill(page, "Virement")).toBeHidden();
  const from = await centre(add(page));
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [from],
  });
  await expect(pill(page, "Virement")).toBeVisible();
  if (name) {
    // Once they have stopped rising.
    await page.waitForTimeout(500);
    const to = await centre(pill(page, name));
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [to],
    });
    await expect(pill(page, name)).toHaveAttribute("data-hot", "true");
    if (shot) await shoot(page, shot);
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
}

test("a finger holds Add, slides onto Virement or Revenu, and Add opens on it", async ({
  page,
}) => {
  await home(page, 390);
  await holdAndSlide(page, "Virement", "hold-390");
  await expect(addDialog(page, "Nouveau virement")).toBeVisible();
  await expect(page).toHaveURL(/\/add\?type=transfer$/);
  await page.goBack();
  await expect(addDialog(page, "Nouveau virement")).toBeHidden();

  await holdAndSlide(page, "Revenu");
  await expect(addDialog(page, "Nouveau revenu")).toBeVisible();
  await page.goBack();
  await expect(addDialog(page, "Nouveau revenu")).toBeHidden();

  // Lifted where it held: they wait for a tap, and Add itself did not open.
  await holdAndSlide(page, null);
  await expect(pill(page, "Tester un achat")).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await page.waitForTimeout(500);
  await expectAccessible(page, "Home, Add held");
  await shoot(page, "held-390");
});

test("offline, the arrow keys walk them and Add still opens on the type", async ({
  page,
  context,
}) => {
  await home(page, 390);
  // And from a page reached inside the app.
  await page
    .getByRole("link", { name: "Plan" })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(/\/plan$/);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1500);
  await context.setOffline(true);
  await add(page).focus();
  await page.keyboard.press("ArrowUp");
  await expect(pill(page, "Tester un achat")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(pill(page, "Virement")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(pill(page, "Revenu")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(addDialog(page, "Nouveau revenu")).toBeVisible();
  await page.goBack();
  await expect(addDialog(page, "Nouveau revenu")).toBeHidden();
  await add(page).focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(addDialog(page, "Nouveau virement")).toBeVisible();
  await context.setOffline(false);
});

for (const [width, name] of [
  [700, "rail"],
  [1440, "sidebar"],
] as const) {
  test(`a mouse on the ${name}'s Add shows them beside it, all on screen`, async ({
    page,
  }) => {
    await home(page, width);
    await add(page).hover();
    await expect(pill(page, "Revenu")).toBeVisible();
    await page.waitForTimeout(500);
    const button = await add(page).boundingBox();
    for (const label of ["Revenu", "Virement", "Tester un achat"]) {
      const box = await pill(page, label).boundingBox();
      expect(box?.x).toBeGreaterThan((button?.x ?? 0) + (button?.width ?? 0));
      expect(box?.y).toBeGreaterThanOrEqual(0);
    }
    await shoot(page, `hover-${name}`);
    await pill(page, "Revenu").click();
    await expect(addDialog(page, "Nouveau revenu")).toBeVisible();
  });
}

// One database for the file, so each run takes a color of its own.
for (const [scheme, color, group] of [
  ["light", "Corail", "Voyages"],
  ["dark", "Orchidée", "Jardin"],
] as const) {
  test(`a new group's colors mark the taken ones (${scheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/plan?panel=groups");
    await page.getByRole("button", { name: "Nouveau groupe" }).click();
    const dialog = page.getByRole("dialog", { name: "Nouveau groupe" });
    await expect(dialog).toBeVisible();
    const colors = dialog.getByRole("group", { name: "Couleur" });
    await expect(colors.getByRole("radio")).toHaveCount(15);
    const note = dialog.getByText("Une icône marque une couleur déjà prise.");
    await expect(note).toBeVisible();
    const taken = colors.getByRole("radio", { name: /déjà utilisée par/ });
    expect(await taken.count()).toBeGreaterThan(0);
    await note.scrollIntoViewIfNeeded();
    await shoot(page, `colors-390-${scheme}`);
    await expectAccessible(page, `Plan, Nouveau groupe (${scheme})`);

    await taken.first().check({ force: true });
    await expect(dialog.getByText(/^Déjà utilisée par .+\.$/)).toBeVisible();

    await dialog.getByRole("radio", { name: color }).check({ force: true });
    await dialog.getByLabel("Nom").fill(group);
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await expect(dialog).toBeHidden();

    // Its own color is now taken, by it.
    await page.getByRole("button", { name: "Nouveau groupe" }).click();
    await expect(
      dialog.getByRole("radio", {
        name: new RegExp(`^${color} ?, déjà utilisée par ${group}$`),
      }),
    ).toHaveCount(1);
  });
}

test("with unsaved changes, Revenu asks before it leaves, like Add", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // The panel beside the list isn't a dialog: Add stays in reach.
  await page.goto("/activity");
  await page
    .getByRole("option", { name: /^Netflix/ })
    .first()
    .click();
  const amount = page
    .getByRole("region", { name: "Détail" })
    .getByRole("textbox", { name: /^Montant/ });
  await amount.fill("8,40");
  const asks = page.getByRole("alertdialog", {
    name: /^Abandonner les modifications/,
  });

  await add(page).hover();
  await pill(page, "Revenu").click();
  await expect(asks).toBeVisible();
  await asks.getByRole("button", { name: "Continuer l’édition" }).click();
  await expect(asks).toBeHidden();
  await expect(amount).toHaveValue("8,40");

  await page.mouse.move(900, 800);
  await add(page).hover();
  await pill(page, "Revenu").click();
  await asks.getByRole("button", { name: "Abandonner" }).click();
  await expect(page).toHaveURL(/\/add\?type=income$/);
});
