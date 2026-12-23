// The top bar and the navigation dock (bars spec, 2026-12-09) on the example
// world, the clock pinned to Thursday 10 December 2026 (the seeded
// project): Home, Activité and Plan at 375 and 1280 px, the dock's
// reselect, the back-to-now accessory, the spacing against the lab, axe.
// Writes a synced row and exercises a subscription stop followed by Undo.

import type { Page } from "@playwright/test";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { expect, expectAccessible, shotsDir, test } from "./fixtures";
import { runOnRelay } from "./store";

// The example world, in the browser's store.
test.use({ seed: exampleWorld });

const COMPACT = { width: 375, height: 812 };
const WIDE = { width: 1280, height: 900 };

async function settle(page: Page) {
  // The screens stream: their skeleton (with its "Chargement…" status)
  // already shows the title, while the content still waits, hidden, to
  // replace it. Measure and scroll the content, not the skeleton.
  await expect(page.getByText("Chargement…")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
}

const dock = (page: Page) => page.locator("nav.pocket-dock");
const box = async (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        top: r.top,
        bottom: r.bottom,
        left: r.left,
        right: r.right,
        height: r.height,
        width: r.width,
      };
    });

/** Scrolls the window (as far as it goes) and lets the header's toggled state follow. */
async function scrollTo(page: Page, y: number) {
  // Again while the page still moves (its height, or a restored position).
  await page.waitForFunction((top) => {
    const there = Math.min(
      top,
      document.documentElement.scrollHeight - window.innerHeight,
    );
    if (Math.abs(window.scrollY - there) < 2) return true;
    window.scrollTo(0, top);
    return false;
  }, y);
  await page.waitForTimeout(150);
}

/** The selected pill's gaps to the dock's edges (bars spec § Dock, Inner padding). */
async function pillGaps(page: Page) {
  return page.evaluate(() => {
    const dock = document
      .querySelector("nav.pocket-dock")
      ?.getBoundingClientRect();
    const pill = document
      .querySelector('nav.pocket-dock [aria-current="page"]')
      ?.getBoundingClientRect();
    if (!dock || !pill) return null;
    return {
      start: pill.left - dock.left,
      end: dock.right - pill.right,
      top: pill.top - dock.top,
      bottom: dock.bottom - pill.bottom,
    };
  });
}

test.describe("compact (375 px)", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(COMPACT);
  });

  test("Home: the month header, the dock and Add, as the lab draws them", async ({
    page,
  }) => {
    await page.goto("/");
    await settle(page);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(
      heading.getByRole("button", {
        name: "Décembre, du 5 décembre au 4 janvier, en cours. Choisir un mois.",
      }),
    ).toBeVisible();

    const nav = dock(page);
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link", { name: "Accueil" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    for (const name of ["Activité", "Plan", "Comptes"])
      await expect(nav.getByRole("link", { name })).toBeVisible();
    // No bottom bar any more: one main navigation landmark visible.
    await expect(
      page.getByRole("navigation", { name: "Navigation principale" }),
    ).toHaveCount(1);

    const d = await box(page, "nav.pocket-dock");
    expect(d.left).toBe(16);
    expect(d.height).toBe(64);
    expect(COMPACT.height - d.bottom).toBe(16);
    const add = await page
      .getByRole("link", { name: "Ajouter une dépense" })
      .evaluate((el) => {
        const r = el.getBoundingClientRect();
        return {
          left: r.left,
          right: r.right,
          cy: r.top + r.height / 2,
          h: r.height,
        };
      });
    expect(add.h).toBe(56);
    expect(add.left - d.right).toBe(8);
    expect(COMPACT.width - add.right).toBe(16);
    expect(Math.abs(add.cy - (d.top + d.height / 2))).toBeLessThanOrEqual(1);

    const header = await box(page, "header.month-header");
    expect(header.height).toBe(66);
    // Accueil's pill: 12px from the dock's start, as from its top and bottom.
    const home = await pillGaps(page);
    expect(home?.top).toBe(12);
    expect(home?.bottom).toBe(12);
    expect(Math.abs((home?.start ?? 0) - 12)).toBeLessThanOrEqual(1);
    await expectAccessible(page, "Home at 375");

    // Content under it: 58 px, the range hidden, the page's colour kept
    // and the fade below it (navigation.header.keep-the-page-colour).
    const paint = () =>
      page.locator("header.month-header").evaluate((el) => ({
        header: getComputedStyle(el).backgroundColor,
        page: getComputedStyle(document.body).backgroundColor,
        key: getComputedStyle(
          el.querySelector('[aria-label="Mois précédent"]') as Element,
        ).backgroundColor,
        fade: getComputedStyle(el, "::after").opacity,
        fadeHeight: getComputedStyle(el, "::after").height,
      }));
    const rest = await paint();
    expect(rest.header).toBe(rest.page);
    expect(rest.fade).toBe("0");
    await scrollTo(page, 400);
    await expect
      .poll(paint)
      .toEqual({ ...rest, fade: "1", fadeHeight: "18px" });
    await expect(page.locator("header.month-header")).toHaveAttribute(
      "data-compact",
      "",
    );
    await expect
      .poll(async () => (await box(page, "header.month-header")).height)
      .toBe(58);
    await expect(
      page
        .locator("header.month-header > div")
        .getByText("5 déc. → 4 janv.", { exact: true })
        .first(),
    ).toBeHidden();
  });

  test("Home: the page's last line clears the dock by 24 px", async ({
    page,
  }) => {
    await page.goto("/");
    await settle(page);
    // Home streams its sections: wait for the last one before the end
    // (the APK link no longer closes the page on a phone, D16.4).
    await expect(
      page.getByRole("region", { name: "Comptes", exact: true }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect
      .poll(() =>
        page.evaluate(() => {
          window.scrollTo({ top: 1e6, behavior: "instant" });
          const last = [...document.querySelectorAll("main section")]
            .at(-1)
            ?.getBoundingClientRect();
          const dock = document
            .querySelector("nav.pocket-dock")
            ?.getBoundingClientRect();
          return last && dock ? Math.round(dock.top - last.bottom) : null;
        }),
      )
      .toBe(24);
  });

  test("away from now: the accessory 12 px above the dock takes Home back to December", async ({
    page,
  }) => {
    await page.goto("/?month=2026-11");
    await settle(page);
    await expect(
      page.getByRole("button", {
        name: /^Novembre, .*clôturé\. Choisir un mois\.$/,
      }),
    ).toBeVisible();
    // With room to spare before the capsule, the name is whole, not cut.
    const cut = await page
      .locator("header.month-header h1 .truncate")
      .first()
      .evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(cut).toBe(false);
    const back = page.getByRole("link", { name: "Revenir à décembre" });
    await expect(back).toBeVisible();
    // It rises into place on arrival: measure once it has settled.
    await expect
      .poll(async () => {
        const a = await box(page, "[data-back-to-now]");
        const n = await box(page, "nav.pocket-dock");
        return Math.round((n.top - a.bottom) * 10) / 10;
      })
      .toBe(12);
    const accessory = await box(page, "[data-back-to-now]");
    expect(accessory.height).toBe(40);
    expect(
      Math.abs(accessory.left + accessory.width / 2 - COMPACT.width / 2),
    ).toBeLessThanOrEqual(1);
    await expectAccessible(page, "Home away from now at 375");
    await back.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("[data-back-to-now]")).toHaveCount(0);
  });

  test("the moving fill leaves a single selected link and releases its layer", async ({
    page,
  }) => {
    await page.goto("/");
    await settle(page);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const nav = dock(page);
    await nav.evaluate((el) => {
      new MutationObserver((list) => {
        if (list.some((r) => r.attributeName === "data-moving"))
          el.setAttribute("data-travel-seen", "");
      }).observe(el, { attributes: true });
    });
    await nav.getByRole("link", { name: "Activité" }).click();
    await expect(nav.getByRole("link", { name: "Activité" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(nav).toHaveAttribute("data-travel-seen", "");
    await expect(nav).not.toHaveAttribute("data-moving", "");
    await expect(nav.locator("[data-dock-marker]")).toBeHidden();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await nav.evaluate((el) => el.removeAttribute("data-travel-seen"));
    await nav.getByRole("link", { name: "Accueil" }).click();
    await expect(nav.getByRole("link", { name: "Accueil" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(nav).not.toHaveAttribute("data-travel-seen", "");
  });

  test("dock tooltip stays centred and leaves within the exit budget", async ({
    page,
  }) => {
    await page.goto("/");
    await settle(page);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const link = dock(page).getByRole("link", { name: "Activité" });
    const tip = link.locator("[data-tooltip]");
    await link.focus();
    await expect(tip).toBeVisible();
    const offsets = await tip.evaluate(async (el) => {
      const trigger = el.parentElement;
      if (!trigger) throw Error("missing trigger");
      const offsets = [];
      for (let i = 0; i < 15; i++) {
        await new Promise(requestAnimationFrame);
        const box = el.getBoundingClientRect(),
          at = trigger.getBoundingClientRect();
        offsets.push(box.left + box.width / 2 - at.left - at.width / 2);
      }
      return offsets;
    });
    expect(offsets.every((n) => Math.abs(n) < 1)).toBe(true);
    await page.keyboard.press("Tab");
    const duration = await tip.evaluate((el) =>
      Math.max(
        ...getComputedStyle(el)
          .transitionDuration.split(",")
          .map((v) => parseFloat(v) * 1000),
      ),
    );
    expect(duration).toBeLessThanOrEqual(150);
    await expect(tip).toBeHidden();
  });

  test("the dock's reselect: to the top, then Accueil back to now", async ({
    page,
  }) => {
    await page.goto("/?month=2026-11");
    await settle(page);
    await scrollTo(page, 500);
    const accueil = dock(page).getByRole("link", { name: "Accueil" });
    await accueil.click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page).toHaveURL(/\?month=2026-11$/);
    await accueil.click();
    await expect(page).toHaveURL(/\/$/);
    await expect(
      page.getByRole("button", { name: /^Décembre, .*en cours\./ }),
    ).toBeVisible();
  });

  test("Activité and Plan editors replace the dock and restore it on Back", async ({
    page,
  }) => {
    await page.goto("/activity?month=2026-11");
    await settle(page);
    await page.getByRole("option").first().click();
    await expect(page).toHaveURL(/[?&]tx=/);
    await expect(dock(page)).toBeHidden();
    await page
      .getByRole("button", { name: /^Retour/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/activity\?month=2026-11$/);
    await expect(dock(page)).toBeVisible();

    await page.goto("/plan");
    await settle(page);
    await page.getByRole("option").first().click();
    await expect(page).toHaveURL(/[?&]line=/);
    await expect(dock(page)).toBeHidden();
    await page.getByRole("button", { name: "Retour au plan" }).click();
    await expect(page).toHaveURL(/\/plan$/);
    await expect(dock(page)).toBeVisible();
  });

  test("Activité has a sticky month with one search action", async ({
    page,
  }) => {
    await page.goto("/activity");
    await settle(page);
    await expect(page.locator(".month-header h1")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Période|^Ligne$/ }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Rechercher une opération" }),
    ).toBeVisible();
    await expectAccessible(page, "Activité at 375");

    await scrollTo(page, 300);
    expect((await box(page, ".month-header")).top).toBe(0);
    await expect(page.locator(".month-header")).toHaveAttribute(
      "data-scrolled",
      "",
    );
    // Reselect: the current tab scrolls to the top and stays on the month.
    await dock(page).getByRole("link", { name: "Activité" }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page).toHaveURL(/\/activity$/);

    await page
      .getByRole("button", { name: "Rechercher une opération" })
      .click();
    await page.getByRole("searchbox").fill("Courses");
    await expect(page.getByRole("button", { name: /^Période/ })).toHaveCount(0);
    // Not the picture of it that fades as the search bar comes in.
    await expect(
      page.locator(".month-header:not([data-row-out])"),
    ).toBeHidden();
  });

  test("Plan: a future month in pencil, the strip's chevrons, the accessory back", async ({
    page,
  }) => {
    await page.goto("/plan?month=2027-01");
    await settle(page);
    await expect(page.locator(".month-header h1")).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: /^Janvier 2027, .*à venir\. Choisir un mois\.$/,
      }),
    ).toBeVisible();
    await expect(page.locator(".month-pencil").first()).toHaveText(
      "Janvier 2027",
    );
    await expectAccessible(page, "Plan, a future month, at 375");
    await page.getByRole("link", { name: "Mois précédent" }).click();
    await expect(page).toHaveURL(/\/plan$/);
    await expect(page.locator("[data-back-to-now]")).toHaveCount(0);
    await expect(page.locator(".month-header h1")).toHaveAccessibleName(
      /^Décembre, .*en cours\. Choisir un mois\.$/,
    );
    await expect(page.locator(".month-header .month-swipe")).toHaveCount(0);
  });

  test("Comptes: the title and Soldes au 10 déc.", async ({ page }) => {
    await page.goto("/accounts");
    await settle(page);
    await expect(
      page.getByRole("heading", { level: 1, name: "Comptes" }),
    ).toBeVisible();
    await expect(page.getByText("Soldes au 10 déc.")).toBeVisible();
    // Comptes' pill: 12px from the dock's end, as from its top and bottom.
    const accounts = await pillGaps(page);
    expect(accounts?.top).toBe(12);
    expect(Math.abs((accounts?.end ?? 0) - 12)).toBeLessThanOrEqual(1);
    await expectAccessible(page, "Comptes at 375");
  });
});

test.describe("medium and up (1280 px)", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize(WIDE);
  });

  test("Home: the page header takes the month heading and the capsule; no dock", async ({
    page,
  }) => {
    await page.goto("/?month=2026-10");
    await settle(page);
    await expect(dock(page)).toBeHidden();
    await expect(page.locator("[data-back-to-now]")).toBeHidden();
    await expect(
      page.getByRole("heading", { level: 1 }).getByRole("button", {
        name: /^Octobre, .*clôturé\. Choisir un mois\.$/,
      }),
    ).toBeVisible();
    await expect(page.getByText("task_alt")).toBeVisible();
    await expectAccessible(page, "Home, a closed month, at 1280");
    // The month list opens from the heading, without the dot, with words.
    await page.getByRole("button", { name: /^Octobre, / }).click();
    const list = page.getByRole("listbox", { name: "Choisir un mois" });
    await expect(list).toBeVisible();
    await expect(
      list.getByRole("option", { name: /^Décembre, .*en cours$/ }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: "Revenir à décembre" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("Activité: the title, then the month row ending with Revenir à décembre while away", async ({
    page,
  }) => {
    await page.goto("/activity?month=2026-11");
    await settle(page);
    await expect(page.locator(".month-header h1")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Mois suivant" }),
    ).toBeVisible();
    await expectAccessible(page, "Activité away from now at 1280");
    await page.getByRole("link", { name: "Revenir à décembre" }).click();
    await expect(page).toHaveURL(/\/activity$/);
    await expect(
      page.getByRole("link", { name: "Revenir à décembre" }),
    ).toHaveCount(0);
  });

  test("Plan: title and month row", async ({ page }) => {
    await page.goto("/plan");
    await settle(page);
    await expect(page.locator(".month-header h1")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Mois suivant" }),
    ).toBeVisible();
    await expectAccessible(page, "Plan at 1280");
  });
});

// A 375px phone at 200 % text lays out 188 CSS px wide.
test.describe("large text (188 px)", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 188, height: 406 });
  });

  test("the name keeps its row; every tab shows; Add wraps above the dock", async ({
    page,
  }) => {
    await page.goto("/?month=2026-11");
    await settle(page);
    // The capsule and the actions take the second row, so the name is whole.
    const cut = await page
      .locator("header.month-header h1 .truncate")
      .first()
      .evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(cut).toBe(false);
    // The dock never scrolls sideways: all four tabs are inside it.
    const n = await box(page, "nav.pocket-dock");
    expect(n.left).toBe(16);
    expect(n.right).toBe(188 - 16);
    for (const name of ["Activité", "Plan", "Comptes"]) {
      const t = await page
        .locator("nav.pocket-dock")
        .getByRole("link", { name })
        .boundingBox();
      expect(t?.x ?? -1).toBeGreaterThanOrEqual(n.left);
      expect((t?.x ?? 0) + (t?.width ?? 999)).toBeLessThanOrEqual(n.right);
    }
    // Add sits above the dock's end, 12px up.
    const add = await box(page, "[data-add-button]");
    expect(add.right).toBeLessThanOrEqual(188 - 16);
    expect(add.bottom).toBeLessThan(n.top);
    // The accessory rises over Add's line, 12px above it.
    await expect
      .poll(async () => {
        const a = await box(page, "[data-back-to-now]");
        return Math.round(n.top - 76 - a.bottom);
      })
      .toBe(12);
  });
});

// Screen arrival (06-motion § Screen arrival, WS-P2): the page rises and
// fades in once per navigation (first load, a tab), never on back, nor when
// a sync brings a row into the screen already shown.
test("a screen arrives once per navigation, never on back or a sync", async ({
  page,
  account,
}) => {
  await page.setViewportSize(WIDE);
  await page.addInitScript(() => {
    const w = window as unknown as { arrivals: number };
    w.arrivals = 0;
    document.addEventListener(
      "animationstart",
      (e) => {
        // The screen's first row (its rows rise --i apart, 06-motion). A slow
        // page arrives as its title over its skeleton, then again with its
        // content in that one's place (screen-arrival.tsx): one arrival,
        // counted once no skeleton shows.
        const el = e.target as HTMLElement;
        const screen = el.closest("[data-arrival]");
        const loading = [
          ...(screen?.querySelectorAll("[data-skeleton]") ?? []),
        ].some((skeleton) => skeleton.checkVisibility());
        if (
          screen &&
          !loading &&
          el.style.getPropertyValue("--i") === "0" &&
          e.animationName === "pocket-fade-in"
        )
          w.arrivals++;
      },
      true,
    );
  });
  const arrivals = () =>
    page.evaluate(() => (window as unknown as { arrivals: number }).arrivals);

  await page.goto("/activity");
  const rows = page.getByRole("region", { name: "Liste" }).getByRole("option");
  await expect(rows.first()).toBeVisible();
  await expect.poll(arrivals).toBe(1);

  // A tab: Plan arrives.
  await page
    .getByRole("link", { name: "Plan", exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/plan/);
  await expect.poll(arrivals).toBe(2);

  // Back: Activité shows again without arriving.
  await page.goBack();
  await expect(page).toHaveURL(/\/activity/);
  await expect(rows.first()).toBeVisible();
  await page.waitForTimeout(500);
  expect(await arrivals()).toBe(2);
  const count = await rows.count();

  // A row from another device; back online, this tab syncs it in place.
  await runOnRelay(
    account.pocketId,
    {
      type: "transaction.upsert",
      id: "0000e2e9-0000-4000-8000-0000000000a1" as never,
      body: {
        type: "expense",
        amount: 990,
        date: "2026-12-10",
        accountId: exampleIds.accounts.compteCourant,
        lineId: exampleIds.lines.courses,
      },
    } as never,
    "2026-12-10" as never,
  );
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(rows).toHaveCount(count + 1);
  await page.waitForTimeout(500);
  expect(await arrivals()).toBe(2);
});

// Opening Add, or a row's Modifier, over a screen is not a navigation: the
// dialog opens over the page (`@modal/(.)add`), which stays still under it.
test("opening Add or Modifier over a screen doesn't play its arrival again", async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  await page.addInitScript(() => {
    const w = window as unknown as { arrivals: number };
    w.arrivals = 0;
    document.addEventListener(
      "animationstart",
      (e) => {
        // The screen's first row (its rows rise --i apart, 06-motion).
        const el = e.target as HTMLElement;
        if (
          el.closest("[data-arrival]") &&
          el.style.getPropertyValue("--i") === "0" &&
          e.animationName === "pocket-fade-in"
        )
          w.arrivals++;
      },
      true,
    );
  });
  const arrivals = () =>
    page.evaluate(() => (window as unknown as { arrivals: number }).arrivals);

  // Home, then Add over it.
  await page.goto("/");
  await expect.poll(arrivals).toBe(1);
  await page
    .getByRole("link", { name: "Ajouter une dépense" })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page).toHaveURL(/\/add$/);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.waitForTimeout(500);
  expect(await arrivals()).toBe(1);

  // Activité (a tab: it arrives), a row, then its editor in the pane.
  await page.goto("/activity");
  await expect.poll(arrivals).toBe(1);
  const rows = page.getByRole("region", { name: "Liste" }).getByRole("option");
  await rows.first().click();
  await expect(page).toHaveURL(/[?&]tx=/);
  await expect(page.getByRole("textbox", { name: /^Montant/ })).toBeVisible();
  await page.waitForTimeout(500);
  expect(await arrivals()).toBe(1);
});

// WT1 (findings ledger): at 360 the month header is one 66px row at 100 %
// text, as the locks draw it, and splits only from 115 % text (bars spec
// § Header). Home on _Septembre_ (the longest name, closed: its check too).
test.describe("360 px, the header's one row (WT1)", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
  });

  const rows = async (page: Page) => {
    const header = page.locator("header.month-header").first();
    const name = await header.locator("h1").boundingBox();
    const next = await header
      .getByRole("link", { name: "Mois suivant" })
      .boundingBox();
    if (!name || !next) throw new Error("no header");
    return { name, next };
  };

  for (const path of ["/?month=2026-09", "/activity", "/plan"]) {
    test(`${path}: one row at 100 %, two at 200 %`, async ({ page }) => {
      await page.goto(path);
      await settle(page);
      const one = await rows(page);
      // The capsule sits on the name's row, and the name is whole.
      expect(
        Math.abs(
          one.next.y + one.next.height / 2 - (one.name.y + one.name.height / 2),
        ),
      ).toBeLessThan(12);
      const cut = await page
        .locator("header.month-header h1 .truncate")
        .first()
        .evaluate((el) => el.scrollWidth > el.clientWidth);
      expect(cut).toBe(false);
      const dir = shotsDir("web-objects");
      const shot = (text: string) =>
        dir
          ? page.screenshot({
              path: `${dir}/header-360-${path.replace(/\W+/g, "") || "home"}-${text}.png`,
              clip: { x: 0, y: 0, width: 360, height: 160 },
            })
          : null;
      await shot("100");
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
      await expect
        .poll(async () => {
          const two = await rows(page);
          return two.next.y >= two.name.y + two.name.height - 1;
        })
        .toBe(true);
      await shot("200");
    });
  }
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`dock hints clear a wrapped Undo message (${reducedMotion})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 480 });
    await page.emulateMedia({ reducedMotion });
    await page.goto("/subscriptions");
    const row = page.getByRole("button", { name: /^Netflix/ });
    await row.click();
    await page.getByRole("button", { name: "Tester sans" }).click();
    await page.getByRole("radio", { name: /Après le 15/ }).click();
    await page.getByRole("button", { name: "Arrêter Netflix" }).click();
    await expect(row).toContainText("dernier paiement");

    const snack = page.locator(".pocket-snackbar");
    const activity = dock(page).getByRole("link", { name: "Activité" });
    const hint = activity.locator("[data-tooltip]");
    await activity.hover();
    await expect(hint).toHaveCSS("opacity", "1");
    await expect(snack).toBeVisible();
    const bottom = await hint.evaluate(
      (el) => el.getBoundingClientRect().bottom,
    );
    const top = await snack.evaluate((el) => el.getBoundingClientRect().top);
    const dir = shotsDir("dock-undo");
    if (dir)
      await page.screenshot({ path: `${dir}/hint-${reducedMotion}.png` });
    expect(bottom).toBeLessThanOrEqual(top);
    await snack.getByRole("button", { name: "Annuler" }).click();
    await expect(row).not.toContainText("dernier paiement");
    await expect(snack).toHaveCount(0);
    await activity.hover();
    await expect(hint).toHaveCSS("opacity", "1");
    expect(
      await hint.evaluate((el) => el.getBoundingClientRect().bottom),
    ).toBeGreaterThan(top);
  });
}

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`Escape dismisses a focused or hovered dock hint without moving focus (${reducedMotion})`, async ({
    page,
  }) => {
    await page.setViewportSize(COMPACT);
    await page.emulateMedia({ reducedMotion });
    await page.goto("/");
    const activity = dock(page).getByRole("link", { name: "Activité" });
    const hint = activity.locator("[data-tooltip]");
    await activity.focus();
    await expect(hint).toHaveCSS("opacity", "1");
    await page.keyboard.press("Escape");
    await expect(activity).toBeFocused();
    await expect(hint).toBeHidden();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(activity).toBeFocused();
    await expect(hint).toHaveCSS("opacity", "1");

    await page.keyboard.press("Tab");
    await activity.hover();
    await expect(hint).toHaveCSS("opacity", "1");
    await page.keyboard.press("Escape");
    await expect(hint).toBeHidden();
    await page.mouse.move(0, 0);
    await activity.hover();
    await expect(hint).toHaveCSS("opacity", "1");
    await activity.click();
    await expect(page).toHaveURL(/\/activity$/);
  });
}
