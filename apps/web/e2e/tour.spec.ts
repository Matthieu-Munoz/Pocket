// The first-run tour and _Découvrir Pocket_ (onboarding design, T-web): on a
// new Pocket and a new browser, by pointer, by finger and by keyboard, left
// in every way there is, and played again. It writes nothing in the budget.
import type { Locator, Page } from "@playwright/test";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectAccessible,
  expectNoSidewaysScroll,
  shotsDir,
  tabTo,
  test,
} from "./fixtures";
import { relayRecords, unsent } from "./store";

const says = (page: Page, name: string | RegExp) =>
  page.getByRole("heading", { level: 1, name });
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name });
const next = (page: Page) => button(page, "Continuer");
const figure = (page: Page) => page.locator("[data-tour-figure]");
const FIRST = "Glisse ta paie dans la poche.";
const LINES = ["Loyer", "Courses", "Sorties", "Voyage"];

const kept = (page: Page) =>
  page.evaluate(() => ({
    discovery: JSON.parse(localStorage.getItem("pocket.discovery") ?? "null"),
    tips: localStorage.getItem("pocket.home.tips"),
  }));

/** Pressed at `from`, a part of the box, taken to `to`, let go unless `hold`. */
async function drag(
  page: Page,
  target: Locator,
  from: [number, number],
  to: [number, number],
  { hold = false } = {},
) {
  const box = await target.boundingBox();
  if (!box) throw new Error("nothing to drag");
  const at = ([x, y]: [number, number]) =>
    [box.x + box.width * x, box.y + y] as const;
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.mouse.move(...at(to), { steps: 8 });
  if (!hold) await page.mouse.up();
}

async function opened(page: Page) {
  await page.goto("/");
  await expect(page).toHaveURL(/\/tour$/);
  await expect(says(page, FIRST)).toBeVisible();
}

/** Through the five gestures with taps; ends on _À toi_. */
async function taps(page: Page) {
  await button(page, /^Glisser le salaire/).click();
  await next(page).click();
  for (const line of LINES)
    await button(page, new RegExp(`^Prévoir ${line}`)).click();
  await next(page).click();
  await button(page, "Ajouter une dépense").click();
  await button(page, "2").click();
  await button(page, "4").click();
  await button(page, "Courses").click();
  await next(page).click();
  await button(page, "Ajouter une dépense").click();
  await button(page, "Tester un achat").click();
  await button(page, "Compris").click();
  await next(page).click();
  await page.getByRole("slider", { name: "Mois" }).press("End");
  await next(page).click();
  await expect(says(page, "À toi.")).toBeVisible();
}

test("by pointer: each gesture made by drawing, then setup, and nothing written", async ({
  page,
  account,
}) => {
  await opened(page);
  await expect(next(page)).toHaveCount(0);

  // Let go too early, it goes back; further, it goes in.
  const pay = button(page, /^Glisser le salaire/);
  await drag(page, pay, [0.5, 20], [0.5, 50]);
  await expect(pay).toBeVisible();
  await expect(next(page)).toHaveCount(0);
  await drag(page, pay, [0.5, 20], [0.5, 90]);
  await expect(says(page, /^2.000 € dans ta poche/)).toBeVisible();
  await expect(figure(page)).toContainText(/2.000/);
  await next(page).click();

  // The figure goes down with the marker, and back up when it is let go.
  const loyer = button(page, /^Prévoir Loyer/);
  await drag(page, loyer, [0.05, 20], [0.25, 20]);
  await expect(figure(page)).toContainText(/2.000/);
  await drag(page, loyer, [0.05, 20], [0.5, 20], { hold: true });
  await expect(figure(page)).toContainText(/1.610/);
  // Taken by the browser (a scroll, a call): put back.
  await loyer.dispatchEvent("pointercancel", { pointerId: 1 });
  await expect(figure(page)).toContainText(/2.000/);
  await page.mouse.up();
  await expect(loyer).toBeVisible();
  for (const line of LINES)
    await drag(
      page,
      button(page, new RegExp(`^Prévoir ${line}`)),
      [0.05, 20],
      [0.6, 20],
    );
  await expect(says(page, /^600 € : ton reste à dépenser/)).toBeVisible();
  await expect(figure(page)).toContainText("600");
  // No text selected on the way.
  expect(await page.evaluate(() => String(getSelection()))).toBe("");
  await next(page).click();
  await expect(page.locator("[data-line]")).toHaveCount(2);

  // A line needs an amount first; then only that line gets shorter.
  await button(page, "Ajouter une dépense").click();
  await button(page, "Courses").click();
  await expect(page.getByText("Indique d’abord un montant.")).toBeVisible();
  await page.keyboard.type("24");
  await button(page, "Courses").click();
  await expect(says(page, /^Ta ligne raccourcit/)).toBeVisible();
  await expect(page.getByText(/^reste 296/)).toBeVisible();
  await expect(figure(page)).toContainText("600");
  await expect(next(page)).toBeFocused();
  await next(page).click();

  // The mouse resting on Add offers the test.
  await button(page, "Ajouter une dépense").hover();
  await button(page, "Tester un achat").click();
  const price = page.getByRole("slider", { name: "Prix" });
  await expect(page.getByText(/^Oui\. Il te restera 480/)).toBeVisible();
  await price.fill("80000");
  await expect(
    page.getByText("Pas d’un coup. En deux fois, oui.", { exact: true }),
  ).toBeVisible();
  await button(page, "Compris").click();
  await expect(says(page, "Tu sais avant d’acheter.")).toBeVisible();
  await next(page).click();

  const months = page.getByRole("slider", { name: "Mois" });
  await drag(page, months, [0.05, 60], [0.5, 60]);
  await expect(months).toHaveAttribute("aria-valuetext", /^mars, 800 euros/);
  await expect(next(page)).toHaveCount(0);
  await drag(page, months, [0.5, 60], [0.98, 60]);
  await expect(says(page, "En juin, le voyage est prêt.")).toBeVisible();
  await next(page).click();

  await expect(says(page, "À toi.")).toBeVisible();
  await expect(figure(page)).toContainText("0");
  expect(await kept(page)).toMatchObject({
    discovery: { tour: true, tried: ["lines", "expense", "test", "upcoming"] },
    tips: "figure colour purchase",
  });
  await button(page, "Préparer mon mois").click();
  await expect(page).toHaveURL(/\/setup\/start-day$/);
  expect(await unsent(page, account.pocketId)).toBe(0);
  expect(await relayRecords(account.pocketId)).toEqual([]);
});

test("by keyboard: every gesture, the focus going on with it", async ({
  page,
}) => {
  await opened(page);
  await tabTo(page, button(page, /^Glisser le salaire/));
  await page.keyboard.press("Enter");
  await expect(next(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(says(page, "Colorie ce qui est prévu.")).toBeFocused();
  for (const line of LINES) {
    await tabTo(page, button(page, new RegExp(`^Prévoir ${line}`)));
    await page.keyboard.press("Space");
  }
  await expect(next(page)).toBeFocused();
  await page.keyboard.press("Enter");

  await tabTo(page, button(page, "Ajouter une dépense"));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Dépense" })).toBeVisible();
  await page.keyboard.type("150,5");
  await tabTo(page, button(page, "Sorties"));
  await page.keyboard.press("Enter");
  await expect(says(page, "Un peu plus que prévu.")).toBeVisible();
  await expect(page.getByText("dépassé")).toBeVisible();
  await expect(next(page)).toBeFocused();
  await page.keyboard.press("Enter");

  await tabTo(page, button(page, "Ajouter une dépense"));
  await page.keyboard.press("ArrowUp");
  await expect(button(page, "Tester un achat")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("slider", { name: "Prix" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("slider", { name: "Prix" })).toHaveAttribute(
    "aria-valuetext",
    "130 euros",
  );
  await tabTo(page, button(page, "Compris"));
  await page.keyboard.press("Enter");
  await expect(next(page)).toBeFocused();
  await page.keyboard.press("Enter");

  const months = page.getByRole("slider", { name: "Mois" });
  await tabTo(page, months);
  await page.keyboard.press("ArrowRight");
  await expect(months).toHaveAttribute("aria-valuetext", /^janvier, 400/);
  await page.keyboard.press("End");
  // The slider keeps the focus: the way back through the months is open.
  await expect(months).toBeFocused();
  await page.keyboard.press("Home");
  await expect(months).toHaveAttribute("aria-valuetext", /^décembre, 200/);
  await tabTo(page, next(page));
  await page.keyboard.press("Enter");
  await expect(says(page, "À toi.")).toBeFocused();
});

test("the way back undoes a gesture, and the way on asks it again", async ({
  page,
}) => {
  await opened(page);
  await expect(button(page, "Geste précédent")).toHaveCount(0);
  await button(page, /^Glisser le salaire/).click();
  await next(page).click();
  await button(page, /^Prévoir Loyer/).click();
  await button(page, "Geste précédent").click();
  await expect(says(page, FIRST)).toBeFocused();
  await expect(button(page, /^Glisser le salaire/)).toBeVisible();
  await expect(next(page)).toHaveCount(0);
});

test("from one gesture to the next the pocket stays where it is, and what leaves fades", async ({
  page,
}) => {
  await opened(page);
  await button(page, /^Glisser le salaire/).click();
  await next(page).click();
  for (const line of LINES)
    await button(page, new RegExp(`^Prévoir ${line}`)).click();
  await expect(says(page, /^600/)).toBeVisible();
  // Every frame from the press until the two lines have gone.
  const frames = await page.evaluate(async () => {
    const front = document.querySelector(".obj-front") as HTMLElement;
    const seen: { top: number; height: number; faded: boolean }[] = [];
    const buttons = [...document.querySelectorAll("button")];
    buttons.find((b) => b.textContent === "Continuer")?.click();
    const start = performance.now();
    while (performance.now() - start < 600) {
      await new Promise(requestAnimationFrame);
      const { top, height } = front.getBoundingClientRect();
      const line = document.querySelector("[data-line=loyer]");
      const opacity = line ? Number(getComputedStyle(line).opacity) : 1;
      seen.push({ top, height, faded: opacity > 0 && opacity < 1 });
    }
    return seen;
  });
  expect(new Set(frames.map((f) => `${f.top} ${f.height}`)).size).toBe(1);
  expect(frames.some((f) => f.faded)).toBe(true);
  await expect(page.locator("[data-line=loyer]")).toHaveCount(0);
});

test("skipped, it is seen and setup opens; Home's tips stay", async ({
  page,
}) => {
  await opened(page);
  await button(page, /^Glisser le salaire/).click();
  await next(page).click();
  await button(page, "Passer").click();
  await expect(page).toHaveURL(/\/setup\/start-day$/);
  expect(await kept(page)).toMatchObject({
    discovery: { tour: true, tried: [] },
    tips: null,
  });
  // The app's own pages lead to setup from now on.
  await page.goto("/plan");
  await expect(page).toHaveURL(/\/setup\/start-day$/);
});

test("reloaded halfway it starts again, reloaded after the end it doesn't", async ({
  page,
}) => {
  await opened(page);
  await button(page, /^Glisser le salaire/).click();
  await next(page).click();
  await button(page, /^Prévoir Loyer/).click();
  expect((await kept(page)).discovery).toBeNull();
  await page.reload();
  await expect(says(page, FIRST)).toBeVisible();
  await taps(page);
  await page.reload();
  await expect(page).toHaveURL(/\/setup\/start-day$/);
});

test("Plus tard keeps the app open for the session only", async ({ page }) => {
  await opened(page);
  await taps(page);
  await button(page, "Plus tard").click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/plan");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/plan$/);
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("/");
  await expect(page).toHaveURL(/\/setup\/start-day$/);
});

/** By the app's own links, so nothing is loaded anew. */
async function playedAgain(page: Page) {
  await page.getByRole("link", { name: "Réglages" }).first().click();
  await page.getByRole("link", { name: /^Découvrir Pocket/ }).click();
  await page.getByRole("link", { name: /^Refaire le tour/ }).click();
  await expect(page).toHaveURL(/\/tour#refaire$/);
  await expect(says(page, FIRST)).toBeVisible();
  await expect(button(page, "Retour")).toBeVisible();
}

test("after Plus tard, Refaire le tour is a replay from its first gesture", async ({
  page,
}) => {
  await opened(page);
  await taps(page);
  await button(page, "Plus tard").click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await playedAgain(page);
  await taps(page);
  await expect(button(page, "Plus tard")).toHaveCount(0);
  await button(page, "Terminer").click();
  await expect(page).toHaveURL(/\/decouvrir$/);
});

test.describe("setup begun, then left", () => {
  // Its first step is saved: a Pocket of its own.
  test.use({ pocket: "test" });
  for (const way of ["skipped", "reloaded at its end"])
    test(`the tour ${way}, then played again: a replay`, async ({ page }) => {
      await opened(page);
      if (way === "skipped") await button(page, "Passer").click();
      else {
        await taps(page);
        await page.reload();
      }
      await expect(page).toHaveURL(/\/setup\/start-day$/);
      await next(page).click();
      await expect(page).toHaveURL(/\/setup\/accounts$/);
      await button(page, "Terminer plus tard").click();
      await expect(page).toHaveURL(/:\d+\/$/);
      await playedAgain(page);
      await button(page, "Passer").click();
      await expect(page).toHaveURL(/\/decouvrir$/);
    });
});

test("every gesture passes axe, at a phone's width and with large text", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await opened(page);
  const check = async (name: string) => {
    await expectAccessible(page, name);
    await expectNoSidewaysScroll(page, name, 320);
  };
  await check("gesture 1");
  await button(page, /^Glisser le salaire/).click();
  await next(page).click();
  await check("gesture 2");
  for (const line of LINES)
    await button(page, new RegExp(`^Prévoir ${line}`)).click();
  await next(page).click();
  await button(page, "Ajouter une dépense").click();
  await check("the expense's sheet");
  await button(page, "9").click();
  await button(page, "Courses").click();
  await check("gesture 3");
  await next(page).click();
  await button(page, "Ajouter une dépense").click();
  await expect(button(page, "Tester un achat")).toBeVisible();
  await check("gesture 4");
  await button(page, "Ajouter une dépense").click();
  await button(page, "Tester un achat").click();
  await check("the test's sheet");
  await button(page, "Compris").click();
  await next(page).click();
  await check("gesture 5");
  await page.getByRole("slider", { name: "Mois" }).press("End");
  await next(page).click();
  await check("À toi");
});

test("on a short phone every line to colour is there, and none is covered", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await opened(page);
  await button(page, /^Glisser le salaire/).click();
  await next(page).click();
  const last = button(page, /^Prévoir Voyage/);
  // Not scrolled: it shows, and what is at its top is the line itself.
  await expect(last).toBeInViewport({ ratio: 0.3 });
  expect(
    await last.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const at = document.elementFromPoint(box.x + box.width / 2, box.y + 8);
      return el.contains(at) || at?.contains(el);
    }),
  ).toBe(true);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/short-2.png` });
});

test("with the text doubled nothing leaves the page, breaks a word or covers another", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const double = () =>
    page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
  const shoot = async (name: string) => {
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/double-${name}.png` });
  };
  /** What is drawn ends inside what holds it. */
  const inside = (what: string, holder: string) =>
    expect
      .poll(() =>
        page.evaluate(
          ([what, holder]) =>
            [...document.querySelectorAll<HTMLElement>(what)]
              .map((el) => {
                const range = document.createRange();
                range.selectNodeContents(el);
                const box = el.closest(holder)?.getBoundingClientRect();
                return range.getBoundingClientRect().right - (box?.right ?? 0);
              })
              .filter((over) => over > 0),
          [what, holder] as const,
        ),
      )
      .toEqual([]);
  await opened(page);
  await double();
  await expectNoSidewaysScroll(page, "gesture 1");
  await inside(".tour-pay-amount", ".tour-pay");
  await shoot("1");
  await button(page, /^Glisser le salaire/).click();
  await next(page).click();
  await inside(".tour-line-end", ".tour-line");
  // Each name on one line.
  const tall = () =>
    page
      .locator(".tour-line-name")
      .evaluateAll((names) => names.filter((n) => n.clientHeight > 60).length);
  await expect.poll(tall).toBe(0);
  await shoot("2");
  for (const line of LINES)
    await button(page, new RegExp(`^Prévoir ${line}`)).click();
  await next(page).click();
  await button(page, "Ajouter une dépense").click();
  await button(page, "9").click();
  await button(page, "0").click();
  await button(page, "0").click();
  await button(page, "Courses").click();
  await expect.poll(tall).toBe(0);
  await shoot("3");
  await next(page).click();
  await button(page, "Ajouter une dépense").click();
  await button(page, "Tester un achat").click();
  await button(page, "Compris").click();
  await next(page).click();
  const months = page.getByRole("slider", { name: "Mois" });
  for (const key of ["Home", "ArrowRight", "ArrowRight", "End"]) {
    await months.press(key);
    await inside(".tour-saved", ".obj-front");
    await expectNoSidewaysScroll(page, `gesture 5, ${key}`);
    // The names that show don't touch.
    await expect
      .poll(() =>
        page.locator(".tour-month").evaluateAll((all) => {
          const ends = all
            .filter((m) => getComputedStyle(m).color !== "rgba(0, 0, 0, 0)")
            .map((m) => {
              const range = document.createRange();
              range.selectNode(m.lastChild as Node);
              return range.getBoundingClientRect();
            });
          return ends.filter(
            (e, i) => i > 0 && e.left < (ends[i - 1]?.right ?? 0),
          ).length;
        }),
      )
      .toBe(0);
    await shoot(`5-${key}`);
  }
});

test("a short window scrolls the pocket and keeps the button in sight", async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await opened(page);
  await button(page, /^Glisser le salaire/).click();
  await next(page).click();
  for (const line of LINES)
    await button(page, new RegExp(`^Prévoir ${line}`)).click();
  await expect(next(page)).toBeInViewport({ ratio: 1 });
  await expect(button(page, "Passer")).toBeInViewport({ ratio: 1 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight > window.innerHeight,
    ),
  ).toBe(true);
});

test("with reduced motion each result is there at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await opened(page);
  await button(page, /^Glisser le salaire/).click();
  expect(await figure(page).textContent()).toMatch(/2.000/);
  await next(page).click();
  for (const line of LINES)
    await button(page, new RegExp(`^Prévoir ${line}`)).click();
  await expect(says(page, /^600/)).toBeVisible();
  expect(await figure(page).textContent()).toContain("600");
});

test.describe("by finger", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("a held + shows the test, and the finger slides onto it", async ({
    page,
  }) => {
    await opened(page);
    await button(page, /^Glisser le salaire/).tap();
    await next(page).tap();
    for (const line of LINES)
      await button(page, new RegExp(`^Prévoir ${line}`)).tap();
    await next(page).tap();
    await button(page, "Ajouter une dépense").tap();
    await button(page, "5").tap();
    await button(page, "Sorties").tap();
    await next(page).tap();
    const add = await button(page, "Ajouter une dépense").boundingBox();
    if (!add) throw new Error("no Add button");
    const cdp = await page.context().newCDPSession(page);
    const touch = (
      type: "touchStart" | "touchMove" | "touchEnd",
      at?: DOMRect,
    ) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: at
          ? [{ x: at.x + at.width / 2, y: at.y + at.height / 2 }]
          : [],
      });
    await touch("touchStart", add as DOMRect);
    const offer = button(page, "Tester un achat");
    await expect(offer).toBeVisible();
    await expect
      .poll(async () => offer.evaluate((el) => el.getAnimations().length))
      .toBe(0);
    await touch("touchMove", (await offer.boundingBox()) as DOMRect);
    await touch("touchEnd");
    await expect(
      page.getByRole("dialog", { name: "Tester un achat" }),
    ).toBeVisible();
  });
});

test.describe("a Pocket already in use", () => {
  test.use({ seed: exampleWorld, pocket: "test" });

  test("is never stopped, and plays the tour again from Découvrir", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page).toHaveURL(/:\d+\/$/);
    await page.goto("/settings");
    await page.getByRole("link", { name: /^Découvrir Pocket/ }).click();
    await expect(page).toHaveURL(/\/decouvrir$/);
    await expect(says(page, "Découvrir Pocket")).toBeVisible();
    // What the budget holds is in ink; the rest is still to try.
    await expect(
      page.getByRole("link", { name: /^Les lignes de ton plan.*déjà essayé/ }),
    ).toBeVisible();
    const upcoming = page
      .getByRole("main")
      .getByRole("link", { name: /^À venir/ });
    await expect(upcoming).not.toHaveAccessibleName(/déjà essayé/);

    // The way out of a replay's first gesture.
    await page.getByRole("link", { name: /^Refaire le tour/ }).click();
    await expect(says(page, FIRST)).toBeVisible();
    await button(page, "Retour").click();
    await expect(page).toHaveURL(/\/decouvrir$/);

    await page.getByRole("link", { name: /^Refaire le tour/ }).click();
    await taps(page);
    await expect(button(page, "Plus tard")).toHaveCount(0);
    await button(page, "Terminer").click();
    await expect(page).toHaveURL(/\/decouvrir$/);
    await expect(upcoming).toHaveAccessibleName(/déjà essayé/);

    // Again without a reload, after a whole tour and after a half-made one:
    // the page Next kept is a new tour each time it is shown.
    await page.getByRole("link", { name: /^Refaire le tour/ }).click();
    await expect(says(page, FIRST)).toBeVisible();
    await expect(button(page, /^Glisser le salaire/)).toBeVisible();
    await button(page, /^Glisser le salaire/).click();
    await next(page).click();
    await button(page, /^Prévoir Loyer/).click();
    await button(page, "Passer").click();
    await expect(page).toHaveURL(/\/decouvrir$/);
    await page.getByRole("link", { name: /^Refaire le tour/ }).click();
    await expect(says(page, FIRST)).toBeVisible();
    await taps(page);
    await button(page, "Terminer").click();
    await expect(page).toHaveURL(/\/decouvrir$/);
  });

  test("Découvrir opens the real places, the purchase test over it", async ({
    page,
  }) => {
    await page.goto("/decouvrir");
    await expect(page.getByRole("link", { name: /^Clôture/ })).toHaveAttribute(
      "href",
      "/close/2026-11",
    );
    await expectAccessible(page, "Découvrir Pocket");
    await expectNoSidewaysScroll(page, "Découvrir Pocket", 320);
    await button(page, /^Tester un achat/).click();
    await expect(
      page.getByRole("dialog", { name: "Tester un achat" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: /^Exporter/ }).click();
    await expect(page).toHaveURL(/\/settings#donnees$/);
    await expect(
      page.getByRole("heading", { name: "Mes données" }),
    ).toBeInViewport();
    // Opened by hand, the tour is a replay too.
    await page.goto("/tour");
    await expect(button(page, "Retour")).toBeVisible();
  });
});

const SHOTS = shotsDir("onboarding-web-tour");
test.describe("shots", () => {
  test.skip(!SHOTS, "E2E_SHOTS takes them");
  for (const scheme of ["light", "dark"] as const)
    for (const [size, viewport] of Object.entries({
      compact: { width: 390, height: 844 },
      expanded: { width: 1280, height: 800 },
    }))
      test(`${size}, ${scheme}`, async ({ page }) => {
        await page.emulateMedia({
          colorScheme: scheme,
          reducedMotion: "reduce",
        });
        await page.setViewportSize(viewport);
        const shoot = async (name: string) => {
          // A sheet fades, reduced motion or not.
          await page.waitForTimeout(400);
          await page.screenshot({
            path: `${SHOTS}/${name}-${size}-${scheme}.png`,
          });
        };
        await opened(page);
        await shoot("tour-1");
        await button(page, /^Glisser le salaire/).click();
        await next(page).click();
        await button(page, /^Prévoir Loyer/).click();
        await shoot("tour-2");
        for (const line of LINES.slice(1))
          await button(page, new RegExp(`^Prévoir ${line}`)).click();
        await next(page).click();
        await button(page, "Ajouter une dépense").click();
        await button(page, "2").click();
        await shoot("tour-3-sheet");
        await button(page, "Courses").click();
        await next(page).click();
        await button(page, "Ajouter une dépense").click();
        await shoot("tour-4");
        await button(page, "Tester un achat").click();
        await shoot("tour-4-sheet");
        await button(page, "Compris").click();
        await next(page).click();
        await page.getByRole("slider", { name: "Mois" }).press("End");
        await shoot("tour-5");
        await next(page).click();
        await shoot("tour-end");
      });
  test.describe("Découvrir", () => {
    test.use({ seed: exampleWorld, pocket: "test" });
    for (const scheme of ["light", "dark"] as const)
      test(`Découvrir, ${scheme}`, async ({ page }) => {
        await page.emulateMedia({
          colorScheme: scheme,
          reducedMotion: "reduce",
        });
        await page.goto("/decouvrir");
        await expect(
          page.getByRole("link", { name: /^Clôture/ }),
        ).toBeVisible();
        for (const [size, viewport] of Object.entries({
          compact: { width: 390, height: 844 },
          expanded: { width: 1280, height: 900 },
        })) {
          await page.setViewportSize(viewport);
          await page.screenshot({
            path: `${SHOTS}/decouvrir-${size}-${scheme}.png`,
            fullPage: true,
          });
        }
      });
  });
});
