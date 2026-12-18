// The Pocket objects' behaviour (docs/design/components/pocket-objects.md),
// on the kit: what a server render can't show. Their words and roles:
// src/ui/objects/objects.test.tsx.
import type { CDPSession, Locator, Page } from "@playwright/test";
import { expect, shotsDir, test } from "./fixtures";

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
    await expect(second).toHaveAttribute("aria-current", "true");
    await expect(account).toBeInViewport();
    await expect(pages.nth(0)).toHaveAttribute("inert");
    await second.press("ArrowLeft");
    await expect(first).toBeFocused();
    await expect(first).toHaveAttribute("aria-current", "true");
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
      "true",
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
      "true",
    );
  });

  test("the page follows the finger the whole way, past the middle and back", async ({
    page,
  }) => {
    await openKit(page);
    const row = pocket(page).locator("[data-pocket-pages]");
    await row.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const send = fingers(await page.context().newCDPSession(page));
    const { box, y } = await center(row);
    const from = box.x + box.width - 20;
    const scrolled = async () => {
      await page.waitForTimeout(40);
      return row.evaluate((el) => el.scrollLeft);
    };
    await send("touchStart", [{ x: from, y, id: 0 }]);
    const off: number[] = [];
    // Past the middle, then back before it, the finger still down.
    const path = [...Array(30).keys()].map((i) => (i + 1) * 10);
    for (const moved of [...path, ...path.slice(10, -1).reverse()]) {
      await send("touchMove", [{ x: from - moved, y, id: 0 }]);
      off.push(moved - (await scrolled()));
    }
    // What the browser takes to call it a scroll, and no more.
    expect(Math.min(...off)).toBeGreaterThanOrEqual(-1);
    expect(Math.max(...off)).toBeLessThanOrEqual(20);
    await send("touchEnd", []);
    await expect.poll(scrolled).toBe(0);
    await expect(
      pocket(page).getByRole("button", { name: /page 1/ }),
    ).toHaveAttribute("aria-current", "true");
  });

  test("the pocket turned keeps its page", async ({ page }) => {
    await openKit(page);
    const it = pocket(page);
    const row = it.locator("[data-pocket-pages]");
    await it.getByRole("button", { name: /page 2/ }).click();
    const off = () =>
      row.evaluate((el) => Math.abs(el.scrollLeft - el.clientWidth));
    await expect.poll(off).toBeLessThan(1);
    for (const width of [340, 420]) {
      await page.setViewportSize({ width, height: 844 });
      await expect.poll(off).toBeLessThan(1);
      await expect(it.getByRole("button", { name: /page 2/ })).toHaveAttribute(
        "aria-current",
        "true",
      );
    }
  });

  for (const reducedMotion of ["no-preference", "reduce"] as const)
    test(`a synced figure fades out on its own line (${reducedMotion})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      await openKit(page);
      const it = part(page, "FigureButton, synced");
      const press = (name: string) =>
        it.getByRole("button", { name, exact: true });
      for (const before of ["figure", "four digits"]) {
        await press(before).click();
        await expect(press(before)).toHaveAttribute("aria-pressed", "true");
        await expect(it.locator("[data-motion]")).toHaveCount(0);
        // From the pocket's own corner: the page under it may scroll.
        const at = (selector: string) =>
          it.locator(".obj-front").evaluate((front, s) => {
            const from = front.getBoundingClientRect();
            const box = front.querySelector(s)?.getBoundingClientRect();
            if (!box) throw new Error(`no ${s}`);
            return [
              box.left - from.left,
              box.top - from.top,
              box.right - from.left,
              box.bottom - from.top,
            ].map(Math.round);
          }, selector);
        const rest = await at(".obj-figure-text");
        const cents = await at(".obj-figure-cents");
        // Held 40 ms into the fade, in the frame that starts it.
        await it.evaluate(async (el, name) => {
          const button = [...el.querySelectorAll("button")].find(
            (b) => b.textContent === name,
          );
          button?.click();
          await new Promise(requestAnimationFrame);
          for (const a of el.getAnimations({ subtree: true })) {
            a.pause();
            a.currentTime = 40;
          }
        }, "two digits");
        await expect(it.locator("[data-motion=fade]")).toBeVisible();
        // Where it was and as it was, cents included: one line.
        expect(await at(".m-crossfade-out .obj-figure-text")).toEqual(rest);
        expect(await at(".m-crossfade-out .obj-figure-cents")).toEqual(cents);
        await it.screenshot({
          path: test.info().outputPath(`fade-${before}.png`),
        });
        await it.evaluate((el) => {
          for (const a of el.getAnimations({ subtree: true })) a.finish();
        });
        await expect(it.locator("[data-motion]")).toHaveCount(0);
      }
    });

  test("_À faire_: two presses save once, and the focus goes to the next", async ({
    page,
  }) => {
    await openKit(page);
    await part(page, "Pocket, short")
      .getByRole("button", { name: /^et \d autres$/ })
      // The part that shows above the others.
      .click({ position: { x: 40, y: 12 } });
    const sheet = page.getByRole("dialog", { name: "À faire" });
    const rows = sheet.getByRole("listitem");
    const saves = page.locator("[data-kit-saves]");
    const count = await rows.count();
    const button = (row: number) => rows.nth(row).getByRole("button");
    const name = async (row: number) =>
      (await button(row).getAttribute("aria-label")) ?? "";
    const [first, second, third] = [
      await name(0),
      await name(1),
      await name(2),
    ];
    const named = (it: string) =>
      sheet.getByRole("button", { name: it, exact: true });

    // Pressed again once saved, the list not told yet.
    await named(second).evaluate(async (el: HTMLElement) => {
      el.focus();
      el.click();
      await new Promise((done) => setTimeout(done, 150));
      if (el.isConnected) el.click();
    });
    await expect(saves).toHaveAttribute("data-kit-saves", "1");
    await expect(named(second)).toHaveCount(0);
    await expect(named(third)).toBeFocused();
    // Another one saved meanwhile doesn't bring it back.
    await named(first).click();
    await expect(named(third)).toBeFocused();
    await expect(named(second)).toHaveCount(0);
    await expect(rows).toHaveCount(count - 2);
    await page.waitForTimeout(800);
    await expect(rows).toHaveCount(count - 2);
    await expect(saves).toHaveAttribute("data-kit-saves", "2");
    // The last one gone: the one before it.
    const last = count - 3;
    const before = await name(last - 1);
    await button(last).click();
    await expect(named(before)).toBeFocused();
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
    ).toHaveAttribute("aria-current", "true");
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

  test("saved and still to do, a slip is there again: in the stack, then in _À faire_", async ({
    page,
  }) => {
    await openKit(page);
    const it = pocket(page);
    await it.getByRole("button", { name: "stays" }).click();
    const front = it.locator("[data-slip-front]");
    const button = front.locator("[data-slip-do]");
    const at = (await center(front)).box;
    await button.click();
    await expect(page.locator("[data-kit-saves]")).toHaveAttribute(
      "data-kit-saves",
      "1",
    );
    await expect(button).toBeEnabled();
    await expect(button).toBeFocused();
    await expect(front).toContainText("Électricité");
    // Back in its place, not left behind the pocket.
    await expect
      .poll(async () => Math.round((await center(front)).box.y - at.y))
      .toBe(0);

    await part(page, "Pocket, short")
      .getByRole("button", { name: /^et \d autres$/ })
      .click({ position: { x: 40, y: 12 } });
    const rows = page.getByRole("dialog", { name: "À faire" }).locator("li");
    const count = await rows.count();
    const first = rows.first().getByRole("button");
    const name = (await first.getAttribute("aria-label")) ?? "";
    await first.click();
    await expect(rows).toHaveCount(count - 1);
    await expect(rows).toHaveCount(count);
    await expect(rows.first().getByRole("button")).toHaveAccessibleName(name);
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

// The shared parts measured against the locks' CSS (findings ledger WS-03,
// RC10, RC13): `.pick` (prototypes/plan/plan.css, cpt.css), `.tray`
// (plan.css), `.nil` (activite/act.css, abonnements/rap.css).
test.describe("the parts, as the locks draw them", () => {
  const style = (target: Locator, props: string[]) =>
    target.evaluate((el, names) => {
      const s = getComputedStyle(el);
      return Object.fromEntries(names.map((n) => [n, s.getPropertyValue(n)]));
    }, props);

  test("PickRow: 116 | 1fr | 24, 50px high, the rule above; the short one 54 and 52", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openKit(page);
    const rows = part(page, "PickRow").locator("label");
    const name = rows.nth(0);
    const s = await style(name, [
      "grid-template-columns",
      "height",
      "border-top-width",
      "border-top-color",
    ]);
    expect(s["grid-template-columns"]).toMatch(/^116px \d+(\.\d+)?px 24px$/);
    expect(s.height).toBe("50px");
    expect(s["border-top-width"]).toBe("1px");
    const rule = await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--color-rule")
        .trim()
        .toLowerCase(),
    );
    expect(rule).toBe("#e1dff1");
    expect(s["border-top-color"]).toBe("rgb(225, 223, 241)");
    // The name in pencil, the value in 500, the select's chevron.
    await expect(rows.nth(1).getByText("expand_more")).toBeAttached();
    await expect(name.getByText("expand_more")).toHaveCount(0);
    // Focus underlines the row in the action ink.
    await name.locator("input").focus();
    expect((await style(name, ["box-shadow"]))["box-shadow"]).toContain(
      "inset",
    );
    const short = rows.nth(2);
    const t = await style(short, ["grid-template-columns", "height"]);
    expect(t["grid-template-columns"]).toMatch(/^54px /);
    expect(t.height).toBe("52px");
  });

  test("Tray: the object fill, 20px top corners and the tray shadow; from 1200, 16 all round", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openKit(page);
    const tray = part(page, "Tray").locator(".obj-tray");
    const s = await style(tray, [
      "border-top-left-radius",
      "border-bottom-left-radius",
      "box-shadow",
      "padding-top",
      "position",
    ]);
    expect(s["border-top-left-radius"]).toBe("20px");
    expect(s["border-bottom-left-radius"]).toBe("0px");
    expect(s["box-shadow"]).toMatch(/0px -8px 24px -12px/);
    expect(s["padding-top"]).toBe("14px");
    expect(s.position).toBe("sticky");
    // The choice is the kit's plain segmented buttons, the primary first.
    await expect(tray.getByRole("radiogroup", { name: "Quand" })).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 900 });
    const w = await style(tray, ["border-bottom-left-radius", "padding-top"]);
    expect(w["border-bottom-left-radius"]).toBe("16px");
    expect(w["padding-top"]).toBe("16px");
  });

  test("EmptyState lock: one sentence in pencil, gap 14, padding 56/16, centred", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openKit(page);
    const nil = page
      .getByText("Rien ce mois-ci pour l’instant", { exact: true })
      .locator("..");
    const s = await style(nil, [
      "row-gap",
      "padding-top",
      "padding-bottom",
      "padding-left",
      "text-align",
      "justify-items",
      "color",
    ]);
    expect(s).toMatchObject({
      "row-gap": "14px",
      "padding-top": "56px",
      "padding-bottom": "56px",
      "padding-left": "16px",
      "text-align": "center",
      "justify-items": "center",
    });
    const pencil = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--color-pencil)";
      document.body.append(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });
    expect(s.color).toBe(pencil);
  });

  test("PocketClose is a 48dp target; SheetError is an alert with Réessayer; ClosedMonthNote a 48dp link", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openKit(page);
    const close = part(page, "PocketClose").getByRole("button", {
      name: "Tout afficher",
    });
    await expect(close).toBeVisible();
    await close.click();
    await expect(close).toHaveCount(0);
    const errors = part(page, "SheetError").getByRole("alert");
    await expect(errors).toHaveCount(2);
    await expect(errors.first().getByRole("button")).toHaveText("Réessayer");
    await expect(errors.nth(1).getByRole("button")).toHaveCount(0);
    const note = part(page, "ClosedMonthNote").getByRole("link");
    await expect(note).toContainText("Modifié après clôture");
    await expect(note).toHaveClass(/touch-target/);
  });

  test("the parts' screenshots, light and dark, 390 and 1280", async ({
    page,
  }) => {
    const dir = shotsDir("web-objects");
    test.skip(!dir, "E2E_SHOTS is not set");
    for (const scheme of ["light", "dark"] as const)
      for (const width of [390, 1280]) {
        await page.emulateMedia({
          colorScheme: scheme,
          reducedMotion: "reduce",
        });
        await page.setViewportSize({ width, height: 900 });
        await openKit(page);
        for (const name of [
          "PickRow",
          "Tray",
          "PocketClose",
          "SheetError",
          "ClosedMonthNote",
          "PocketSkeleton, MonthHeaderSkeleton",
        ])
          await part(page, name).screenshot({
            path: `${dir}/kit-${name.split(",")[0]}-${width}-${scheme}.png`,
          });
        await page
          .getByText("Rien ce mois-ci pour l’instant", { exact: true })
          .locator("..")
          .screenshot({
            path: `${dir}/kit-EmptyState-lock-${width}-${scheme}.png`,
          });
      }
  });
});
