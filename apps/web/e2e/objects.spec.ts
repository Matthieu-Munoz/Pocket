// The Pocket objects' behaviour (docs/design/components/pocket-objects.md),
// on the kit: what a server render can't show. Their words and roles:
// src/ui/objects/objects.test.tsx.
import type { CDPSession, Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const TEST = "Tester un achat";

const part = (page: Page, name: string) =>
  page.locator(`[data-case="${name}"]`);
const pocket = (page: Page) => part(page, "Pocket, SlipStack");

/** The kit, once React answers on it. */
async function openKit(page: Page) {
  await page.goto("/kit");
  await page.waitForFunction(() => {
    const el = document.querySelector("[data-slip-do]");
    return el && Object.keys(el).some((key) => key.startsWith("__reactProps$"));
  });
}

/** The shell's own (the kit draws others). */
const addButton = (page: Page) =>
  page
    .getByRole("button")
    .and(page.locator("[aria-keyshortcuts]"))
    .filter({ visible: true });

async function center(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error("not drawn");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
}

/** Fingers, through the browser's own input: `id` 0 is the first. */
function fingers(cdp: CDPSession) {
  const send = (
    type: "touchStart" | "touchMove" | "touchEnd",
    touchPoints: { x: number; y: number; id: number }[],
  ) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  return send;
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("the pocket: two pages of one height, one read at a time", async ({
    page,
  }) => {
    await openKit(page);
    const it = pocket(page);
    const pages = it.locator("[data-pocket-pages] > div");
    const heights = await pages.evaluateAll((all) =>
      all.map((el) => el.getBoundingClientRect().height),
    );
    expect(heights[0]).toBe(heights[1]);

    const account = it.getByRole("button", { name: /^Compte courant/ });
    await expect(pages.nth(0)).not.toHaveAttribute("inert");
    await expect(pages.nth(1)).toHaveAttribute("inert");
    const first = it.getByRole("button", { name: /page 1 sur 2/ });
    const second = it.getByRole("button", { name: /page 2 sur 2/ });
    await second.click();
    await expect(second).toHaveAttribute("aria-current", "page");
    await expect(account).toBeInViewport();
    await expect(pages.nth(0)).toHaveAttribute("inert");
    await second.press("ArrowLeft");
    await expect(first).toBeFocused();
    await expect(first).toHaveAttribute("aria-current", "page");
  });

  test("a vertical scroll that starts on the pocket scrolls the page; a sideways one turns it", async ({
    page,
  }) => {
    await openKit(page);
    const it = pocket(page);
    await it.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const cdp = await page.context().newCDPSession(page);
    const { x, y } = await center(it.locator("[data-pocket-pages]"));
    const before = await page.evaluate(() => scrollY);
    await cdp.send("Input.synthesizeScrollGesture", {
      x,
      y,
      yDistance: -200,
      gestureSourceType: "touch",
    });
    await expect
      .poll(() => page.evaluate(() => scrollY))
      .toBeGreaterThan(before + 100);
    await expect(it.getByRole("button", { name: /page 1/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    const at = await center(it.locator("[data-pocket-pages]"));
    await cdp.send("Input.synthesizeScrollGesture", {
      x: at.x + 60,
      y: at.y,
      xDistance: -220,
      gestureSourceType: "touch",
    });
    await expect(it.getByRole("button", { name: /page 2/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("blank blue does nothing", async ({ page }) => {
    await openKit(page);
    const { box } = await center(pocket(page).locator(".obj-front"));
    // At the end edge, beside the stroke; then beside the dots.
    await page.mouse.click(box.x + box.width - 8, box.y + 40);
    await page.mouse.click(box.x + box.width - 60, box.y + box.height - 24);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      pocket(page).getByRole("button", { name: /page 1/ }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("a slip is put away once saved, and the focus goes to the next", async ({
    page,
  }) => {
    await openKit(page);
    const it = pocket(page);
    await it.getByRole("button", { name: "slow" }).click();
    const front = it.locator("[data-slip-front]");
    const button = front.locator("[data-slip-do]");
    await expect(front).toContainText("Électricité");
    await button.click();
    // A second tap while it saves does nothing; the slip is still there.
    await button.click({ force: true });
    await expect(front).toContainText("Électricité");
    await expect(page.locator("[data-kit-saves]")).toHaveAttribute(
      "data-kit-saves",
      "1",
    );
    await expect(front).toContainText("Reprendre");
    await expect(button).toBeFocused();
    await button.click();
    await expect(front).toHaveCount(0);
    await expect(
      it.getByRole("button", { name: /Voir le calcul/ }),
    ).toBeFocused();
  });

  test("a failed save leaves the slip, with its error", async ({ page }) => {
    await openKit(page);
    const it = pocket(page);
    await it.getByRole("button", { name: "fails" }).click();
    const front = it.locator("[data-slip-front]");
    await front.locator("[data-slip-do]").click();
    await expect(front.getByRole("alert")).toBeVisible();
    await expect(front).toContainText("Électricité");
    // One behind comes to the front.
    await it
      .getByRole("button", { name: /^Reprendre/ })
      .first()
      // The part that shows above the front one.
      .click({ position: { x: 40, y: 12 } });
    await expect(front).toContainText("Reprendre");
    await expect(front.locator("[data-slip-do]")).toBeFocused();
  });

  test("one line open at a time, and the bar pressed stays in place", async ({
    page,
  }) => {
    await openKit(page);
    const bar = (id: number) =>
      part(page, "SpendingBars")
        .locator("[data-bar] button[aria-expanded]")
        .nth(id);
    const top = async (target: Locator) => (await center(target)).box;
    await bar(0).scrollIntoViewIfNeeded();
    await page.evaluate(() => scrollBy({ top: 300, behavior: "instant" }));
    const first = await top(bar(0));
    await bar(0).click();
    await expect(bar(0)).toHaveAttribute("aria-expanded", "true");
    await page.waitForTimeout(500);
    expect(await top(bar(0))).toEqual(first);

    const third = await top(bar(2));
    await bar(2).click();
    await expect(bar(2)).toHaveAttribute("aria-expanded", "true");
    await expect(bar(0)).toHaveAttribute("aria-expanded", "false");
    await page.waitForTimeout(500);
    const now = await top(bar(2));
    expect(Math.abs(now.y - third.y)).toBeLessThan(1.5);
    expect(now.height).toBe(third.height);
  });

  test("Add: a tap adds; held, it shows the second action", async ({
    page,
  }) => {
    await openKit(page);
    const add = addButton(page);
    const second = page.getByRole("button", { name: TEST });
    const adds = page.locator("[data-kit-adds]");
    const send = fingers(await page.context().newCDPSession(page));
    const { x, y } = await center(add);
    const finger = { x, y, id: 0 };

    await page.touchscreen.tap(x, y);
    await expect(adds).toHaveAttribute("data-kit-adds", "1");

    // Moved before the hold: a scroll. A second finger: neither.
    await send("touchStart", [finger]);
    await send("touchMove", [{ ...finger, y: y - 20 }]);
    await page.waitForTimeout(500);
    await expect(second).toBeHidden();
    await send("touchEnd", []);
    await send("touchStart", [finger]);
    await send("touchStart", [finger, { x: 100, y: 300, id: 1 }]);
    await page.waitForTimeout(500);
    await expect(second).toBeHidden();
    await send("touchEnd", []);

    // Held and lifted on Add: it stays, and nothing was added.
    await send("touchStart", [finger]);
    await expect(second).toBeVisible();
    await send("touchEnd", []);
    await page.waitForTimeout(300);
    await expect(second).toBeVisible();
    await expect(adds).toHaveAttribute("data-kit-adds", "1");
    // A tap elsewhere only puts it away.
    await page.touchscreen.tap(60, 300);
    await expect(second).toBeHidden();

    // Held, slid onto it, lifted: chosen.
    await send("touchStart", [finger]);
    await expect(second).toBeVisible();
    await page.waitForTimeout(300);
    const to = await center(second);
    await send("touchMove", [{ x: to.x, y: to.y + 20, id: 0 }]);
    await send("touchMove", [{ x: to.x, y: to.y, id: 0 }]);
    await expect(second).toHaveAttribute("data-hot", "true");
    await send("touchEnd", []);
    await expect(
      page
        .getByRole("dialog", { name: TEST })
        .getByRole("textbox", { name: "Montant" }),
    ).toBeFocused();
  });
});

for (const [name, width] of [
  ["the rail", 900],
  ["the sidebar", 1280],
] as const)
  test.describe(`on ${name}`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("Add: hover and arrow up show the second action, Escape puts it away", async ({
      page,
    }) => {
      await openKit(page);
      const add = addButton(page);
      const second = page.getByRole("button", { name: TEST });
      await add.hover();
      await expect(second).toBeVisible();
      // Across the gap, then away.
      const to = await center(second);
      await page.mouse.move(to.x, to.y, { steps: 12 });
      await page.waitForTimeout(400);
      await expect(second).toBeVisible();
      await page.mouse.move(width - 50, 600);
      await expect(second).toBeHidden();

      await add.focus();
      await page.keyboard.press("ArrowUp");
      await expect(second).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(second).toBeHidden();
      await expect(add).toBeFocused();
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("dialog", { name: TEST })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(add).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page.locator("[data-kit-adds]")).toHaveAttribute(
        "data-kit-adds",
        "1",
      );
    });
  });
