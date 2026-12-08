// Press-down: the action fires on release, and sliding off before release
// cancels it (10-accessibility § Touch; rebrand § Press-down behavior).
import { E2E_PASSWORD, expect, test } from "./fixtures";

test("sliding off Se connecter submits nothing and the button rises back", async ({
  page,
}) => {
  const logins: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/auth/login")) logins.push(request.url());
  });
  await page.goto("/login");
  // The right password: a release on the button would log in.
  await page.getByLabel("Mot de passe", { exact: true }).fill(E2E_PASSWORD);
  const button = page.getByRole("button", { name: "Se connecter" });
  const box = await button.boundingBox();
  if (!box) throw new Error("no button box");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const translate = () =>
    button.evaluate((el) => getComputedStyle(el).translate);

  await page.mouse.move(x, y);
  await page.mouse.down();
  // Down onto its base (size.pressDepth, 3px).
  await expect.poll(translate).toBe("0px 3px");

  await page.mouse.move(x, y + 200, { steps: 8 });
  // Off the button: it rises back before the release.
  await expect.poll(translate).toBe("none");
  await page.mouse.up();

  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/login/);
  expect(logins).toEqual([]);
});

test("a press that starts on the button's top edge still submits on release", async ({
  page,
}) => {
  await page.goto("/login");
  await page
    .getByLabel("Mot de passe", { exact: true })
    .fill("pas-le-bon-non-plus");
  const button = page.getByRole("button", { name: "Se connecter" });
  const box = await button.boundingBox();
  if (!box) throw new Error("no button box");
  // 1px under the top edge: the button moves 3px down while held.
  await page.mouse.move(box.x + box.width / 2, box.y + 1);
  await page.mouse.down();
  await expect
    .poll(() => button.evaluate((el) => getComputedStyle(el).translate))
    .toBe("0px 3px");
  await page.mouse.up();
  await expect(page.getByText("Mot de passe incorrect")).toBeVisible();
});
