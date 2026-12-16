// Press-down: the action fires on release, and sliding off before release
// cancels it (10-accessibility § Touch; rebrand § Press-down behavior).
// Checked on the kit's primary button, with a click counter on it.
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

async function primaryButton(page: Page): Promise<Locator> {
  await page.goto("/kit");
  const button = page
    .getByRole("button", { name: "Enregistrer", exact: true })
    .first();
  // Below the fold on the kit: the mouse works in viewport coordinates.
  await button.scrollIntoViewIfNeeded();
  await button.evaluate((el) => {
    el.setAttribute("data-clicks", "0");
    el.addEventListener("click", () =>
      el.setAttribute(
        "data-clicks",
        String(Number(el.getAttribute("data-clicks")) + 1),
      ),
    );
  });
  return button;
}

const translate = (button: Locator) =>
  button.evaluate((el) => getComputedStyle(el).translate);

test("sliding off the button fires nothing and the button rises back", async ({
  page,
}) => {
  const button = await primaryButton(page);
  const box = await button.boundingBox();
  if (!box) throw new Error("no button box");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  // Down onto its base (size.pressDepth, 3px).
  await expect.poll(() => translate(button)).toBe("0px 3px");

  await page.mouse.move(x, y + 200, { steps: 8 });
  // Off the button: it rises back before the release.
  await expect.poll(() => translate(button)).toBe("none");
  await page.mouse.up();

  await page.waitForTimeout(300);
  await expect(button).toHaveAttribute("data-clicks", "0");
});

test("a press that starts on the button's top edge still fires on release", async ({
  page,
}) => {
  const button = await primaryButton(page);
  const box = await button.boundingBox();
  if (!box) throw new Error("no button box");
  // 1px under the top edge: the button moves 3px down while held.
  await page.mouse.move(box.x + box.width / 2, box.y + 1);
  await page.mouse.down();
  await expect.poll(() => translate(button)).toBe("0px 3px");
  await page.mouse.up();
  await expect(button).toHaveAttribute("data-clicks", "1");
});

test("Add responds inside the pocket and cancels without firing", async ({
  page,
}) => {
  await page.goto("/kit");
  const add = page
    .locator("[data-add-button]")
    .filter({ visible: true })
    .first();
  const plus = add.locator(".icon");
  await add.hover();
  await page.mouse.down();
  await expect(plus).toHaveCSS("rotate", "12deg");
  await page.mouse.move(1, 1);
  await page.mouse.up();
  await expect(plus).toHaveCSS("rotate", "0deg");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await add.hover();
  await page.mouse.down();
  await expect(plus).toHaveCSS("rotate", "none");
  await page.mouse.up();
});
