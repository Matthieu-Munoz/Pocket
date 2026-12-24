// Home on the example world (home.md), the clock pinned to Thursday
// 10 December 2026 (the seeded project): what it draws, what each part opens,
// what waits in the pocket's mouth, a purchase tested, a whole day offline and
// back, axe on each state and the screenshots.
//
// Local-first (plan, Task WT1): every test's browser holds its own Pocket's
// store, seeded with the example world through the relay; a change made
// "elsewhere" goes through the relay too (`runOnRelay`). Writes are local, so
// nothing here can lose a server's answer.
import type { Locator, Page } from "@playwright/test";
import { sql } from "@pocket/db";
import type { IsoDate } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { openDb } from "./db";
import {
  browserBack,
  expect,
  expectAccessible,
  homeForecast,
  homePocket,
  shotsDir,
  test,
} from "./fixtures";
import { movesDone, relayState, runOnRelay } from "./store";

// The example world, in the browser's store.
test.use({ seed: exampleWorld });

const TODAY = "2026-12-10" as IsoDate;
const LINES = "Dépenses au fil du mois";

/**
 * The live validations (`source: due`) of `line` for `month` the relay
 * holds, by amount: what this browser sent once it synced.
 */
async function dueAmounts(
  pocketId: string,
  line: string,
  month: string,
): Promise<number[]> {
  const state = await relayState(pocketId);
  const lineId = state.all("line").find((l) => l.name === line)?.id;
  return state
    .all("transaction")
    .filter(
      (t) =>
        t.source === "due" &&
        t.deletedAt === null &&
        t.lineId === lineId &&
        t.occurrenceMonth === month,
    )
    .map((t) => t.amount);
}

/** An expense of `amount` cents on the current account today, made on another device. */
function spendElsewhere(pocketId: string, id: string, amount: number) {
  return runOnRelay(
    pocketId,
    {
      type: "transaction.upsert",
      id: id as never,
      body: {
        type: "expense",
        amount,
        date: TODAY,
        accountId: exampleIds.accounts.compteCourant,
        description: "Imprévu",
      },
    } as never,
    TODAY,
  );
}

async function settle(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

/** The page at the owner's five widths, or a phone and a desktop. */
async function shoot(page: Page, name: string, widths = [390, 1440]) {
  const dir = shotsDir("home-web");
  // Not `skipShots`: it reduces motion, and what follows may watch some.
  if (!dir) return page.setViewportSize({ width: 1280, height: 900 });
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${scheme}.png`,
        // A dialog is drawn on the window, not on the page.
        fullPage: (await page.locator("dialog[open]").count()) === 0,
      });
    }
  }
  await page.emulateMedia({
    colorScheme: "light",
    reducedMotion: "no-preference",
  });
  await page.setViewportSize({ width: 1280, height: 900 });
}

const snackbar = (page: Page): Locator =>
  page.getByRole("status").filter({ hasText: /\S/ }).last();
const front = (page: Page) => page.locator("[data-slip-front]");
const slipButton = (page: Page) => front(page).locator("[data-slip-do]");
const ticket = (page: Page, name: string) =>
  page
    .getByRole("region", { name: "À venir" })
    .getByRole("button", { name: new RegExp(`^${name}`) });
/** A spending line's bar: the button that opens it. */
const bar = (page: Page, name: string) =>
  page
    .getByRole("region", { name: LINES })
    .getByRole("button", { name: new RegExp(`^${name}, `) });
const panel = (page: Page, name: string) =>
  page.getByRole("region", { name: LINES }).getByRole("group", { name });
const add = (page: Page) =>
  page
    .getByRole("link", { name: "Ajouter une dépense" })
    .filter({ visible: true })
    .first();

const tab = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Navigation principale" })
    .getByRole("link", { name, exact: true })
    .filter({ visible: true });
/** What is drawn in the bars under `root` whose corners aren't their bar's. */
const squareFills = (root: Locator) =>
  root.evaluate((el) =>
    [...el.querySelectorAll(".obj-bar")].flatMap((bar) =>
      [...bar.querySelectorAll(".obj-level, .obj-hatch")]
        .filter(
          (fill) =>
            getComputedStyle(fill).borderRadius !==
            getComputedStyle(bar).borderRadius,
        )
        .map(() => bar.textContent),
    ),
  );

/** Presses twice in one task, before React renders anything. */
const twice = (button: Locator) =>
  button.evaluate((el: HTMLElement) => {
    el.click();
    el.click();
  });

test("décembre: the figure, what waits, the lines, what comes and the accounts", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Accueil/);
  await expect(homeForecast(page)).toContainText("507,85 €");
  const pocket = homePocket(page, "Reste à dépenser");
  await expect(pocket).toContainText("19,53 €");
  await expect(pocket).toContainText("78,13 €");
  await expect(front(page)).toContainText("Électricité");
  await expect(front(page)).toContainText("68 € aujourd’hui");
  await expect(bar(page, "Sorties")).toContainText("dépassé");
  await expect(bar(page, "Hors plan")).toContainText("3 dépenses");
  await expect(page.locator("main .obj-bar .obj-level").first()).toBeVisible();
  expect(await squareFills(page.locator("main"))).toEqual([]);
  // Due today, it is a slip: never a ticket too.
  await expect(ticket(page, "Téléphone")).toBeVisible();
  await expect(ticket(page, "Électricité")).toHaveCount(0);
  const accounts = page.getByRole("region", { name: "Comptes", exact: true });
  await expect(accounts).toContainText("1 253,60 €");
  await expect(accounts).toContainText("52,80 €");
  await expect(accounts.getByRole("link", { name: /^Voyage/ })).toHaveAttribute(
    "href",
    `/accounts#pot=${exampleIds.pots.voyage}`,
  );
  await expectAccessible(page, "Home, décembre");
  await shoot(page, "current", [320, 390, 768, 1024, 1440]);
});

test("a phone shows the pocket and the first lines above the dock; from 840 two columns, this month only", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(bar(page, "Courses")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const at = async (it: Locator) => {
    const box = await it.boundingBox();
    if (!box) throw new Error(`No box for ${it}`);
    return box;
  };
  const dock = await at(page.locator("nav.pocket-dock"));
  const first = await at(bar(page, "Courses"));
  expect(first.y + first.height).toBeLessThanOrEqual(dock.y);
  const upcoming = page.getByRole("region", { name: "À venir" });
  expect((await at(upcoming)).y).toBeGreaterThan(first.y);

  for (const [width, columns] of [
    [768, 1],
    [1024, 2],
    [1440, 2],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    const pocket = await at(homePocket(page));
    const beside = await at(upcoming);
    if (columns === 1) {
      // Below expanded the column's whole width, as the header (the lock
      // caps .one at 540 only in .wide).
      const header = await at(page.locator("header.month-header").first());
      expect(
        Math.abs(pocket.x + pocket.width - (header.x + header.width)),
      ).toBeLessThanOrEqual(1);
      expect(beside.y).toBeGreaterThan(pocket.y + pocket.height);
    } else {
      expect(beside.x - (pocket.x + pocket.width)).toBeCloseTo(44, 0);
    }
  }
  await page.goto("/?month=2026-11");
  await expect(homePocket(page, "Il restait")).toBeVisible();
  expect((await at(homePocket(page))).width).toBeLessThanOrEqual(540);
});

test("nothing scrolls sideways, from 390 down to 188 (200 % text)", async ({
  page,
}) => {
  const overflow = () =>
    page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const wide = [...document.querySelectorAll("body *")]
        .filter((el) => el.getBoundingClientRect().right > width + 0.5)
        // Inside a container that scrolls or clips, it doesn't widen the page.
        .filter((el) => {
          for (
            let p = el.parentElement;
            p && p !== document.body;
            p = p.parentElement
          ) {
            if (getComputedStyle(p).overflowX !== "visible") return false;
          }
          return true;
        })
        .slice(-4)
        .map(
          (el) =>
            `${el.tagName.toLowerCase()}[${el.textContent?.slice(0, 30)}] in ${el.parentElement?.closest("[aria-label],section,header")?.getAttribute("aria-label") ?? el.parentElement?.closest("section,header")?.tagName} → ${Math.round(el.getBoundingClientRect().right)}`,
        );
      return { scroll: document.documentElement.scrollWidth, width, wide };
    });
  for (const url of ["/", "/?month=2026-11", "/?month=2027-01"])
    for (const width of [390, 320, 188]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(url);
      await expect(homePocket(page)).toBeVisible();
      const o = await overflow();
      expect(
        o.scroll,
        `${url} at ${width}: ${o.wide.join(" | ")}`,
      ).toBeLessThanOrEqual(o.width);
    }
});

/**
 * Holds `table` behind an exclusive lock, so every read of it waits, until
 * the returned function lets go (twice is harmless).
 */
async function holdTable(table: "settings" | "sync_records") {
  // Its own pool: the lock holds a connection until the test lets go.
  const db = await openDb(String(process.env.DATABASE_URL));
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let locked = () => {};
  const isLocked = new Promise<void>((resolve) => {
    locked = resolve;
  });
  const done = db.transaction(async (tx) => {
    await tx.execute(sql.raw(`lock table ${table} in access exclusive mode`));
    locked();
    await released;
  });
  await isLocked;
  let ended: Promise<void> | undefined;
  return async () => {
    release();
    await done;
    ended ??= db.$client.end({ timeout: 1 });
    await ended;
  };
}

test("nothing shifts at 375 while Home loads (CLS under 0.01)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  // The layout shifts of the whole load; a shift right after an input does
  // not count (web.dev § CLS).
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as {
        value: number;
        hadRecentInput: boolean;
      }[]) {
        if (!entry.hadRecentInput) w.__cls += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  // Every loading state paints, every run: the shell while the first-run
  // gate reads the settings, then Home's skeleton while this browser's store
  // opens and makes its first pull from the relay, then the page.
  // The page's last section waits for the page, never flashing under an
  // empty one (the APK link that closed it moved to Réglages, D16.4).
  const apk = page.getByRole("region", { name: "Comptes", exact: true });
  const releaseSettings = await holdTable("settings");
  const releaseRelay = await holdTable("sync_records");
  try {
    await page.goto("/", { waitUntil: "commit" });
    await expect(
      page.getByRole("navigation", { name: "Navigation principale" }).first(),
    ).toBeAttached();
    await page.waitForTimeout(500);
    await expect(apk).toBeHidden();
    await releaseSettings();
    await expect(page.getByText("Chargement…")).toBeAttached();
    await page.waitForTimeout(500);
    await expect(apk).toBeHidden();
  } finally {
    await releaseSettings();
    await releaseRelay();
  }
  await expect(homeForecast(page)).toContainText("507,85 €");
  await expect(apk).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1000);
  const cls = await page.evaluate(
    () => (window as unknown as { __cls: number }).__cls,
  );
  expect(cls).toBeLessThan(0.01);
});

// WS-11, WS-12 (findings ledger RC12): while Home loads, its skeleton is
// the real header, with the month's name, and the real pocket, where the
// page will put them (WS-11, WS-12; the header from the first frame).
test("the skeleton's header and pocket are the page's own, in place", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  // Measured at rest: no arrival in flight.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const releaseRelay = await holdTable("sync_records");
  const at = async () => {
    const h1 = page.locator("header.month-header h1").first();
    const front = page.locator(".obj-front").first();
    const name = await h1.boundingBox();
    const pocket = await front.boundingBox();
    if (!name || !pocket) throw new Error("no header or pocket");
    return { text: ((await h1.textContent()) ?? "").trim(), name, pocket };
  };
  let loading: Awaited<ReturnType<typeof at>>;
  try {
    await page.goto("/", { waitUntil: "commit" });
    await expect(page.getByText("Chargement…")).toBeAttached();
    // The skeleton shows once the wait is long enough to see.
    await expect(page.locator(".obj-front").first()).toBeVisible();
    loading = await at();
    const dir = shotsDir("web-objects");
    if (dir) await page.screenshot({ path: `${dir}/home-375-skeleton.png` });
  } finally {
    await releaseRelay();
  }
  expect(loading.text).toMatch(/^Décembre/);
  await expect(page.getByText("Chargement…")).toHaveCount(0);
  await expect(homeForecast(page)).toContainText("507,85 €");
  const loaded = await at();
  expect(loaded.text).toMatch(/^Décembre/);
  expect(Math.abs(loaded.name.x - loading.name.x)).toBeLessThanOrEqual(1);
  // The same row: the name centred on it (the range line, when the month
  // isn't a calendar one, comes with the data).
  const middle = (b: { y: number; height: number }) => b.y + b.height / 2;
  expect(
    Math.abs(middle(loaded.name) - middle(loading.name)),
  ).toBeLessThanOrEqual(1);
  // The pocket's own column; what waits in its mouth (slips) may push it
  // down, which the skeleton can't know.
  expect(Math.abs(loaded.pocket.x - loading.pocket.x)).toBeLessThanOrEqual(1);
  expect(
    Math.abs(loaded.pocket.width - loading.pocket.width),
  ).toBeLessThanOrEqual(1);
});

// WT7: from 600 the tickets stay in the page's column; the last one is never
// cut at the column's edge.
test("at 768 the tickets stay in the column", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("507,85 €");
  const strip = page.locator("ul:has(> li[data-day])").first();
  await strip.scrollIntoViewIfNeeded();
  const geometry = () =>
    strip.evaluate((ul) => {
      const pocket = document.querySelector(".obj-pocket") as HTMLElement;
      const r = ul.getBoundingClientRect();
      const p = pocket.getBoundingClientRect();
      ul.scrollLeft = ul.scrollWidth;
      const last = [...ul.querySelectorAll(":scope > li:not([hidden])")].at(-1);
      const l = last?.getBoundingClientRect();
      return {
        left: r.left - p.left,
        right: p.right - r.right,
        lastRight: (l?.right ?? 0) - r.right,
      };
    });
  const dir = shotsDir("web-objects");
  if (dir)
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await strip.screenshot({ path: `${dir}/home-768-tickets-${scheme}.png` });
    }
  const g = await geometry();
  expect(g.left).toBeGreaterThanOrEqual(-0.5);
  expect(g.right).toBeGreaterThanOrEqual(-0.5);
  expect(g.lastRight).toBeLessThanOrEqual(0.5);
});

// The lock caps Home's one column at 540px only from expanded (`.wide .one`):
// below it the pocket and the bars end where the header does.
for (const width of [600, 700, 839]) {
  test(`at ${width} the pocket and the bars end with the header`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    await expect(homeForecast(page)).toContainText("507,85 €");
    const header = await page
      .locator("header.month-header")
      .first()
      .boundingBox();
    const pocket = await page.locator(".obj-pocket").first().boundingBox();
    const bars = await page.locator(".obj-bar").first().boundingBox();
    if (!header || !pocket || !bars)
      throw new Error("no header, pocket or bar");
    expect(
      Math.abs(pocket.x + pocket.width - (header.x + header.width)),
    ).toBeLessThanOrEqual(1);
    expect(
      Math.abs(bars.x + bars.width - (header.x + header.width)),
    ).toBeLessThanOrEqual(1);
    const dir = shotsDir("v-web-polish");
    if (dir)
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({
          colorScheme: scheme,
          reducedMotion: "reduce",
        });
        await page.screenshot({ path: `${dir}/home-${width}-${scheme}.png` });
      }
  });
}

// WT7: between medium and expanded the strip's objects draw their focus
// ring inside, the strip clipping what lies outside; a pot's stays outside.
test("at 768 only the ticket strip draws its focus inside, and a lifted ticket stays in it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  // At rest: the ring's arrival would read its offset mid-way.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("507,85 €");
  const strip = page.locator(".obj-ticket-strip");
  const ticket = strip.locator("[data-ticket]").first();
  await ticket.scrollIntoViewIfNeeded();
  await page.keyboard.press("Shift");
  await ticket.focus();
  expect(
    await ticket.evaluate((el) => [
      el.matches(":focus-visible"),
      getComputedStyle(el).outlineOffset,
    ]),
  ).toEqual([true, "-2px"]);
  const pot = page.locator('a.obj-object[href*="/accounts#pot="]').first();
  await pot.scrollIntoViewIfNeeded();
  await pot.focus();
  expect(
    await pot.evaluate((el) => [
      el.matches(":focus-visible"),
      getComputedStyle(el).outlineOffset,
    ]),
  ).toEqual([true, "2px"]);
  // Hovered, the ticket lifts 3px inside the strip's 4px block padding
  // (home.objects.press: a lift only when motion is allowed).
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await ticket.scrollIntoViewIfNeeded();
  await ticket.hover();
  await expect
    .poll(() =>
      ticket.evaluate(
        (el) =>
          getComputedStyle(el.querySelector(".obj-lift") as Element).translate,
      ),
    )
    .toBe("0px -3px");
  const lift = await ticket.evaluate((el) => {
    const s = el.closest(".obj-ticket-strip") as HTMLElement;
    const t = (
      el.querySelector(".obj-lift") as HTMLElement
    ).getBoundingClientRect();
    const r = s.getBoundingClientRect();
    return {
      top: t.top - r.top,
      bottom: r.bottom - t.bottom,
    };
  });
  expect(lift.top).toBeGreaterThanOrEqual(0);
  expect(lift.bottom).toBeGreaterThanOrEqual(0);
  const dir = shotsDir("v-web-polish");
  if (dir) await strip.screenshot({ path: `${dir}/home-768-ticket-lift.png` });
});

/**
 * The hero's motions from now on, by what it played (`data-motion`), the
 * digits that started to roll and those that came to rest on their own.
 */
async function watchHero(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as {
      hero: { kinds: string[]; rolled: number; rested: number };
    };
    w.hero = { kinds: [], rolled: 0, rested: 0 };
    const played = new WeakSet<Element>();
    new MutationObserver(() => {
      for (const el of document.querySelectorAll("[data-motion]")) {
        if (played.has(el)) continue;
        played.add(el);
        w.hero.kinds.push(el.getAttribute("data-motion") ?? "");
      }
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-motion"],
    });
    document.addEventListener("animationstart", (e) => {
      if (e.animationName === "pocket-digit-roll") w.hero.rolled++;
    });
    // Captured: counted before the hero hears it and puts its plain text back.
    document.addEventListener(
      "animationend",
      (e) => {
        if (e.animationName === "pocket-digit-roll") w.hero.rested++;
      },
      true,
    );
  });
  return () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            hero: { kinds: string[]; rolled: number; rested: number };
          }
        ).hero,
    );
}

// 06-motion § The signature moment (P21): movement answers the person.
test("a bill's real amount: the figure rolls and says itself once, then Annuler", async ({
  page,
  account,
}) => {
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("507,85 €");
  const voice = homePocket(page).locator("p[aria-live=polite]").first();
  const own = await watchHero(page);
  await slipButton(page).click();
  const sheet = page.getByRole("dialog", { name: "Montant de la facture" });
  const amount = sheet.getByRole("textbox", { name: "Montant" });
  await expect(amount).toHaveValue("68");
  await expect(amount).toBeFocused();
  await expectAccessible(page, "Home, Montant de la facture");
  await shoot(page, "sheet-bill");
  // It is selected: typing replaces it.
  await page.keyboard.type("71,20");
  await expect(sheet).toContainText("3,20 € de plus que prévu");
  await twice(sheet.getByRole("button", { name: "Valider" }));
  await expect(sheet).toBeHidden();
  await expect(snackbar(page)).toContainText("Électricité validée : 71,20 €");
  await expect(homeForecast(page)).toContainText("504,65 €");
  await expect(voice).toContainText("504 euros 65");
  // 507,85 → 504,65: the euros' last digit and the cents' first.
  expect((await own()).kinds).toEqual(["roll"]);
  // Each place starts after the one on its right.
  await expect.poll(async () => (await own()).rolled).toBe(2);
  await expect(page.locator("[data-motion]")).toHaveCount(0);
  // The next slip is in front, and has the focus.
  await expect(front(page)).toContainText("Reprendre 180 €");
  await expect(slipButton(page)).toBeFocused();
  await expect
    .poll(() => dueAmounts(account.pocketId, "Électricité", "2026-12"))
    .toEqual([7120]);

  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(homeForecast(page)).toContainText("507,85 €");
  await expect(front(page)).toContainText("Électricité");
  await expect
    .poll(() => dueAmounts(account.pocketId, "Électricité", "2026-12"))
    .toEqual([]);

  // Another month is a page to read, not a change to announce.
  await page.getByRole("link", { name: "Mois suivant" }).click();
  await expect(homePocket(page, "Reste prévu")).toBeVisible();
  await expect(
    homePocket(page).locator("p[aria-live=polite]").first(),
  ).toHaveText("");
});

test("a sync only cross-fades the figure; so does an own change with reduced motion", async ({
  page,
  account,
}) => {
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("507,85 €");
  const sync = await watchHero(page);
  await spendElsewhere(
    account.pocketId,
    "0000e2e9-0000-4000-8000-0000000000b1",
    1000,
  );
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(homeForecast(page)).toContainText("497,85 €");
  expect((await sync()).kinds).toEqual(["fade"]);
  expect((await sync()).rolled).toBe(0);
  await expect(page.locator("[data-motion]")).toHaveCount(0);

  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduced = await watchHero(page);
  await add(page).click();
  await expect(page.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  await page.keyboard.type("10");
  await page
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(homeForecast(page)).toContainText("487,85 €");
  expect((await reduced()).kinds).toEqual(["fade"]);
});

test("the figure, the pace, an account: each opens its sheet, and Back finds Home without it", async ({
  page,
}) => {
  await page.goto("/");
  await homeForecast(page).click();
  const rest = page.getByRole("dialog", { name: "D’où vient ton reste" });
  await expect(rest).toContainText("Marge prévue");
  await expect(rest).toContainText("552,35 €");
  await expect(rest).toContainText("507,85 €");
  await expectAccessible(page, "Home, D’où vient ton reste");
  await shoot(page, "sheet-rest");
  await page.keyboard.press("Escape");
  await expect(rest).toBeHidden();
  await expect(homeForecast(page)).toBeFocused();

  await homePocket(page)
    .getByRole("button", { name: /19 euros 53/ })
    .click();
  const pace = page.getByRole("dialog", { name: "Ton rythme" });
  await expect(pace).toContainText("78,13 €");
  await expectAccessible(page, "Home, Ton rythme");
  await shoot(page, "sheet-pace");
  await page.keyboard.press("Escape");

  await page
    .getByRole("region", { name: "Comptes", exact: true })
    .getByRole("button", { name: /^Compte courant/ })
    .click();
  const account = page.getByRole("dialog", { name: "Compte courant" });
  await expect(account).toContainText("1 482,35 €");
  await expect(account).toContainText("1 253,60 €");
  await expectAccessible(page, "Home, an account");
  await shoot(page, "sheet-account");
  await account.getByRole("button", { name: "Voir les opérations" }).click();
  await expect(page).toHaveURL(
    `/accounts#account=${exampleIds.accounts.compteCourant}`,
  );
  await page.goBack();
  await expect(homeForecast(page)).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  // Where the person left it: the sheet closed before has nothing to give back.
  await page.waitForTimeout(300);
  await expect(homeForecast(page)).not.toBeFocused();
});

test("Back with a sheet open closes it; the next one leaves, and Home comes back without it", async ({
  page,
}) => {
  await page.goto("/plan");
  await tab(page, "Accueil").click();
  await homeForecast(page).click();
  await expect(
    page.getByRole("dialog", { name: "D’où vient ton reste" }),
  ).toBeVisible();
  await browserBack(page);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await expect(homeForecast(page)).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(/\/plan/);
  await tab(page, "Rapports").click({ trial: true, timeout: 5000 });
  await page.goForward();
  await expect(homeForecast(page)).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(homeForecast(page)).not.toBeFocused();
  // It opens again.
  await homeForecast(page).click();
  await expect(
    page.getByRole("dialog", { name: "D’où vient ton reste" }),
  ).toBeVisible();
});

test("Back with a sheet open closes it; the next one finds the month before", async ({
  page,
}) => {
  await page.goto("/?month=2026-11");
  await expect(homePocket(page, "Il restait")).toBeVisible();
  await page
    .getByRole("link", { name: "Mois suivant" })
    .filter({ visible: true })
    .first()
    .click();
  await homeForecast(page).click();
  await expect(
    page.getByRole("dialog", { name: "D’où vient ton reste" }),
  ).toBeVisible();
  const there = page.url();
  await browserBack(page);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page).toHaveURL(there);
  await page.goBack();
  await expect(page).toHaveURL("/?month=2026-11");
  await expect(homePocket(page, "Il restait")).toBeVisible();
});

test("a bar opens on its sentence; Rattraper takes from one line, once, then Annuler", async ({
  page,
  account,
}) => {
  await page.goto("/");
  await bar(page, "Courses").click();
  await expect(panel(page, "Courses")).toContainText("13 €");
  await shoot(page, "line-open");
  await bar(page, "Sorties").click();
  await expect(bar(page, "Courses")).toHaveAttribute("aria-expanded", "false");
  await panel(page, "Sorties")
    .getByRole("button", { name: "Rattraper" })
    .click();
  const sheet = page.getByRole("dialog", { name: "Rattraper 20 €" });
  await expect(sheet).toContainText("Sur quelle ligne les prendre ?");
  expect(await squareFills(sheet)).toEqual([]);
  await expectAccessible(page, "Home, Rattraper");
  await shoot(page, "sheet-cover");
  await twice(sheet.getByRole("button", { name: /Cadeaux/ }));
  await expect(sheet).toBeHidden();
  await expect(snackbar(page)).toContainText(
    "20 € pris sur Cadeaux pour Sorties",
  );
  await expect(bar(page, "Sorties")).not.toContainText("dépassé");
  // What was over no longer weighs on the month.
  await expect(homeForecast(page)).toContainText("527,85 €");
  expect(await movesDone(page, account.pocketId)).toHaveLength(1);
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(bar(page, "Sorties")).toContainText("dépassé");
  await expect(homeForecast(page)).toContainText("507,85 €");

  await panel(page, "Sorties")
    .getByRole("button", { name: "Opérations" })
    .click();
  // The pocket's one-line state on the rows that count for the month (WT2).
  await expect(page).toHaveURL(
    `/activity?month=2026-12&period=counted#focus=${exampleIds.lines.sorties}`,
  );
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`a line opened by the dock scrolls its actions clear of it, never back (home.lines.reveal-above-the-dock, ${reducedMotion})`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");
    const region = page.getByRole("region", { name: LINES });
    const last = region.locator("[data-bar]:not([data-bar=unplanned])").last();
    const button = last.locator("button").first();
    const dockTop = async () =>
      (await page.locator(".pocket-dock").first().boundingBox())?.y ?? 0;
    // Its bar just above the dock, as a thumb finds it, the page at rest.
    const settled = async () => {
      let last = -1;
      await expect
        .poll(async () => {
          const y = await page.evaluate(() => window.scrollY);
          const still = y === last;
          last = y;
          return still;
        })
        .toBe(true);
    };
    await button.evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }),
    );
    await settled();
    const box = await button.boundingBox();
    if (!box) throw new Error("no bar");
    await page.evaluate(
      (by) => window.scrollBy({ top: by, behavior: "instant" }),
      box.y + box.height - ((await dockTop()) - 24),
    );
    await settled();
    const end = await button.boundingBox();
    expect(
      Math.abs((end?.y ?? 0) + (end?.height ?? 0) - ((await dockTop()) - 24)),
    ).toBeLessThan(12);
    const before = await page.evaluate(() => window.scrollY);
    await button.click();
    const group = last.getByRole("group");
    const actions = group.getByRole("button").last();
    await expect(actions).toBeVisible();
    // The page glides (or jumps, reduced) until the actions clear the dock.
    await expect
      .poll(async () => {
        const end = await actions.boundingBox();
        return end ? end.y + end.height <= (await dockTop()) : false;
      })
      .toBe(true);
    await settled();
    const after = await page.evaluate(() => window.scrollY);
    expect(after).toBeGreaterThan(before);
    expect((await button.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(0);
    const dir = shotsDir("x-web-misc");
    for (const scheme of dir ? (["light", "dark"] as const) : []) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.screenshot({
        path: `${dir}/home-reveal-375-${reducedMotion}-${scheme}.png`,
      });
    }
    // Closing it reveals nothing more (the page may only shorten under it).
    await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => window.scrollY)).toBeLessThanOrEqual(
      after,
    );
  });
}

test("from 600 there is no dock: opening the last line moves nothing", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 768, height: 600 });
  await page.goto("/");
  const last = page
    .getByRole("region", { name: LINES })
    .locator("[data-bar]:not([data-bar=unplanned])")
    .last();
  const button = last.locator("button").first();
  await button.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  await button.click();
  await expect(last.getByRole("group")).toBeVisible();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});

test("a ticket: its sheet, Pas ce mois-ci, Annuler, Modifier", async ({
  page,
}) => {
  await page.goto("/");
  const provision = ticket(page, "Provision assurance auto");
  await provision.click();
  const sheet = page.getByRole("dialog", { name: "Provision assurance auto" });
  await expectAccessible(page, "Home, a ticket");
  await shoot(page, "sheet-payment");
  await twice(sheet.getByRole("button", { name: "Pas ce mois-ci" }));
  await expect(snackbar(page)).toContainText(
    "Provision assurance auto : pas ce mois-ci",
  );
  await expect(provision).toHaveCount(0);
  await expect(homeForecast(page)).toContainText("537,02 €");
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(provision).toBeVisible();
  await expect(homeForecast(page)).toContainText("507,85 €");
  await provision.click();
  await sheet.getByRole("button", { name: "Modifier" }).click();
  await expect(page).toHaveURL(/\/plan.*#line=/);
});

test("a transfer: done from its slip, ignored from its detail, each with Annuler", async ({
  page,
}) => {
  await page.goto("/");
  await homePocket(page)
    .getByRole("button", { name: "Reprendre 180 €", exact: true })
    .click({ position: { x: 40, y: 12 } });
  await expect(front(page)).toContainText("Reprendre 180 €");
  await slipButton(page).click();
  await expect(snackbar(page)).toContainText("180 € sur ton compte courant");
  await expect(front(page)).toContainText("Électricité");
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(homePocket(page)).toContainText("Reprendre 180 €");

  // Brought forward, it comes back in front.
  await front(page).getByRole("button").first().click();
  const detail = page.getByRole("dialog", { name: "Reprendre 180 €" });
  await expectAccessible(page, "Home, a transfer's detail");
  await shoot(page, "sheet-transfer");
  await detail.getByRole("button", { name: "Ignorer" }).click();
  await expect(snackbar(page)).toContainText("Virement ignoré.");
  await expect(homePocket(page)).not.toContainText("Reprendre 180 €");
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(homePocket(page)).toContainText("Reprendre 180 €");
});

test("a transfer of another amount: Autre montant, typed, then what is left to move", async ({
  page,
}) => {
  // Reached from another page, so the browser's Back has one to go to.
  await page.goto("/activity");
  await page.getByRole("link", { name: "Accueil", exact: true }).click();
  await expect(page).toHaveURL("/");
  const slip = homePocket(page).getByRole("button", {
    name: "Reprendre 180 €",
    exact: true,
  });
  await slip.click({ position: { x: 40, y: 12 } });
  await front(page).getByRole("button").first().click();
  await page
    .getByRole("dialog", { name: "Reprendre 180 €" })
    .getByRole("button", { name: "Autre montant" })
    .click();
  const sheet = page.getByRole("dialog", { name: "Autre montant" });
  await sheet.locator("input").fill("150");
  await expect(sheet.getByText("30 € de moins que prévu")).toBeVisible();
  await expectAccessible(page, "Home, a transfer's amount");
  await shoot(page, "sheet-transfer-amount");
  // Escape asks before it drops what is typed.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Continuer l’édition" }).click();
  await expect(sheet.locator("input")).toHaveValue("150");
  // So does the browser's Back.
  await page.evaluate(() => window.history.back());
  await page.getByRole("button", { name: "Continuer l’édition" }).click();
  await expect(page).toHaveURL("/");
  await expect(sheet.locator("input")).toHaveValue("150");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(front(page)).toContainText("Reprendre 150 €");
  // One field: nothing to say, it is on the slip.
  await expect(snackbar(page)).toHaveCount(0);
});

test("an automatic payment changes for its month alone, then Annuler", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("[data-ticket]", { hasText: "Netflix" }).first().click();
  const sheet = page.getByRole("dialog", { name: "Netflix" });
  await shoot(page, "sheet-payment-automatic");
  await sheet
    .getByRole("button", { name: "Changer pour ce mois seulement" })
    .click();
  const change = page.locator("dialog[open]");
  await change.locator("input").first().fill("15,99");
  await expectAccessible(page, "Home, this month's amount");
  await change.getByRole("button", { name: "Enregistrer" }).click();
  await expect(snackbar(page)).toContainText("Modification enregistrée");
  const ticket = page.locator("[data-ticket]", { hasText: "Netflix" }).first();
  await expect(ticket).toContainText("15,99");
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(ticket).toContainText("13,49");
});

test("what Home names opens it, and Back finds Home without the sheet", async ({
  page,
}) => {
  await page.goto("/");
  await homeForecast(page).click();
  const rest = page.locator("dialog[open]");
  const row = rest.locator("details", { has: page.locator("a[href]") }).first();
  await row.locator("summary").click();
  await shoot(page, "sheet-rest-open");
  await row.locator("a[href]").first().click();
  await expect(page).toHaveURL(/\/activity\?month=2026-12/);
  await page.goBack();
  await expect(homeForecast(page)).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(0);

  const bar = page.locator('[data-bar="unplanned"]');
  await bar.getByRole("button", { name: /^Hors plan/ }).click();
  await shoot(page, "unplanned-open");
  await bar.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/activity\?month=2026-12#tx=/);
  await page.goBack();
  await bar.getByRole("button", { name: "Opérations" }).click();
  await expect(page).toHaveURL(/unplanned=1/);
});

test.describe("four things wait", () => {
  const [transfer] = exampleWorld.pendingTransfers;
  if (!transfer) throw new Error("no transfer in the example world");
  test.use({
    seed: {
      ...exampleWorld,
      pendingTransfers: [1, 2, 3].map((n) => ({
        ...transfer,
        sourceTransactionId: null,
        id: `0000e2e0-0000-4000-8000-0000000000a${n}` as typeof transfer.id,
      })),
    },
  });

  test("À faire lists them all, each with its detail; one saved closes it, its Annuler in reach", async ({
    page,
  }) => {
    await page.goto("/");
    await homePocket(page)
      .getByRole("button", { name: "et 2 autres" })
      .click({ position: { x: 40, y: 12 } });
    const todo = page.getByRole("dialog", { name: "À faire" });
    await expect(todo.locator("li")).toHaveCount(4);
    await expectAccessible(page, "Home, À faire");
    await shoot(page, "sheet-to-do");
    const save = todo.getByRole("button", { name: /^C’est fait/ }).first();
    await save.click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    // The button that opened the list leaves with what was saved.
    await expect(homeForecast(page)).toBeFocused();
    await snackbar(page).getByRole("button", { name: "Annuler" }).click();
    const all = homePocket(page).getByRole("button", { name: "et 2 autres" });
    await all.click({ position: { x: 40, y: 12 } });
    await expect(todo.locator("li")).toHaveCount(4);

    // A slip's name: its detail in the list's place, then what it offers.
    await todo.getByRole("button", { name: /^Électricité/ }).click();
    const detail = page.getByRole("dialog", { name: "Électricité" });
    await expect(detail.getByRole("button", { name: "Fermer" })).toBeFocused();
    await detail.getByRole("button", { name: "Pas ce mois-ci" }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(snackbar(page)).toContainText("Électricité");
    await snackbar(page).getByRole("button", { name: "Annuler" }).click();

    // The bill asks for its amount over the list, and closes both.
    await all.click({ position: { x: 40, y: 12 } });
    await todo.getByRole("button", { name: /^Valider/ }).click();
    await page
      .getByRole("dialog", { name: "Montant de la facture" })
      .getByRole("button", { name: "Valider" })
      .click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(
      snackbar(page).getByRole("button", { name: "Annuler" }),
    ).toBeVisible();
  });

  test("Clôturer in À faire: the sheet closes, the close can be used, and Back finds Home without it", async ({
    page,
    account,
  }) => {
    await runOnRelay(
      account.pocketId,
      { type: "month.reopen", month: "2026-11" } as never,
      TODAY,
    );
    await page.goto("/");
    await homePocket(page)
      .getByRole("button", { name: "et 9 autres" })
      .click({ position: { x: 40, y: 12 } });
    const todo = page.getByRole("dialog", { name: "À faire" });
    // The fixture reopens a November without its transactions. Six
    // earlier manual items return alongside December's bill.
    await expect(todo.locator("li")).toHaveCount(11);
    await expect(todo.getByRole("button", { name: /^Valider/ })).toHaveCount(7);
    await expect(todo.getByRole("button", { name: /^C’est fait/ })).toHaveCount(
      3,
    );
    await todo.getByRole("button", { name: /^Clôturer/ }).click();
    await expect(page).toHaveURL("/close/2026-11");
    await page
      .getByRole("button", { name: /^Valider/ })
      .first()
      .click({ trial: true, timeout: 5000 });
    await page.goBack();
    await expect(homeForecast(page)).toBeVisible();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  });
});

test("short: what is missing, then Choisir; still short, its slip is there again", async ({
  page,
  account,
}) => {
  const id = "0000e2e0-0000-4000-8000-000000000001";
  // Hors plan today, 157,85 € more than what is left.
  await spendElsewhere(account.pocketId, id, 66570);
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("157,85 €");
  await expect(homePocket(page, "Il manque")).toBeVisible();
  await expect(homePocket(page)).not.toContainText("par jour");
  await expect(front(page)).toContainText("Le mois est trop juste");
  await expectAccessible(page, "Home, short");
  await shoot(page, "short");
  await slipButton(page).click();
  const sheet = page.getByRole("dialog", { name: "Trouver 157,85 €" });
  // Cadeaux gives the 105 € it has.
  await sheet.getByRole("button", { name: /Cadeaux/ }).click();
  await expect(sheet).toBeHidden();
  await expect(homeForecast(page)).toContainText("52,85 €");
  await expect(front(page)).toContainText("Le mois est trop juste");
  await expect(slipButton(page)).toBeEnabled();
  await slipButton(page).click();
  await expect(
    page.getByRole("dialog", { name: "Trouver 52,85 €" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await spendElsewhere(account.pocketId, id, 50785);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(homeForecast(page)).toContainText("105,00 €");
});

test("zero: no stroke, no pace", async ({ page, account }) => {
  await spendElsewhere(
    account.pocketId,
    "0000e2e0-0000-4000-8000-000000000001",
    50785,
  );
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("0,00 €");
  await expect(homePocket(page)).toContainText(
    "Ton plan utilise tout le budget.",
  );
  await expect(homePocket(page)).not.toContainText("par jour");
  await expectAccessible(page, "Home, zero");
  await shoot(page, "zero");
});

test("a closed month, a future one, and a past one still open", async ({
  page,
  account,
}) => {
  await page.goto("/?month=2026-11");
  const closed = homePocket(page, "Il restait");
  await expect(closed).toContainText("126,40 €");
  await expect(page.getByText(/Modifié après clôture/)).not.toHaveCount(0);
  await expect(page.locator("main header")).not.toContainText(
    "Modifié après clôture",
  );
  await expect(front(page)).toHaveCount(0);
  await expectAccessible(page, "Home, novembre (closed)");
  await shoot(page, "past-closed");
  await closed.getByRole("button").first().click();
  await expect(page).toHaveURL("/close/2026-11");

  await page.goto("/?month=2027-01");
  await expect(homePocket(page, "Reste prévu")).toContainText("582,35 €");
  await expect(homePocket(page).getByRole("button")).toHaveCount(0);
  await expectAccessible(page, "Home, janvier (future)");
  await shoot(page, "future");

  await runOnRelay(
    account.pocketId,
    { type: "month.reopen", month: "2026-11" } as never,
    TODAY,
  );
  await page.goto("/?month=2026-11");
  await expect(front(page)).toContainText("Novembre est terminé");
  await expectAccessible(page, "Home, novembre (past, not closed)");
  await shoot(page, "past-open");
  await slipButton(page).click();
  await expect(page).toHaveURL("/close/2026-11");
});

test.describe("the first time", () => {
  test.use({ tips: "first" });

  test("the tips come after the bill, one at a time, and once in this browser", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(front(page)).toContainText("Électricité");
    await homePocket(page)
      .getByRole("button", { name: "Voici ton reste" })
      .click({ position: { x: 40, y: 12 } });
    await expect(front(page)).toContainText("Voici ton reste");
    await expectAccessible(page, "Home, first use");
    await shoot(page, "first-use");
    for (const tip of [
      "Voici ton reste",
      "La couleur, c’est ce qu’il reste",
      "Envie d’un achat",
    ]) {
      if (!(await front(page).textContent())?.includes(tip))
        await homePocket(page)
          .getByRole("button", { name: new RegExp(`^${tip}`) })
          .click({ position: { x: 40, y: 12 } });
      await expect(front(page)).toContainText(tip);
      await slipButton(page).click();
      await expect(homePocket(page)).not.toContainText(tip);
    }
    await page.reload();
    await expect(front(page)).toContainText("Électricité");
    await expect(homePocket(page)).not.toContainText(/Voici|couleur|Envie/);
  });
});

test.describe("before setup", () => {
  // The example world with setup not done yet.
  test.use({
    seed: {
      ...exampleWorld,
      settings: { ...exampleWorld.settings, setupDoneAt: null },
    },
  });

  test("before setup: Prépare ton premier mois", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByText("Prépare ton premier mois", { exact: true }),
    ).toBeVisible();
    // home.md § States: no Add button before setup, in the sidebar or the dock.
    const link = page.getByRole("link", { name: "Ajouter une dépense" });
    await expect(link).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(link).toHaveCount(0);
    await page.setViewportSize({ width: 1280, height: 900 });
    await expectAccessible(page, "Home, before setup");
  });
});

test("an empty browser whose first pull fails: the server's sentence, not a new budget; Réessayer pulls again", async ({
  page,
}) => {
  // The relay holds the example world, but this browser can't reach it yet.
  let failing = true;
  await page.route("**/api/sync/changes*", (route) =>
    failing && route.request().method() === "GET"
      ? route.fulfill({ status: 500, body: "" })
      : route.continue(),
  );
  await page.goto("/");
  const error = page.getByText(
    "Pocket ne répond pas. Réessaie dans un moment.",
  );
  await expect(error).toBeVisible();
  // Never the before-setup state: it would invite setup over the real one.
  await expect(
    page.getByRole("link", { name: /Commencer|Reprendre/ }),
  ).toHaveCount(0);
  await expectAccessible(page, "Home, the server is down");

  failing = false;
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(error).toBeHidden();
  await expect(homeForecast(page)).toContainText("507,85 €");
});

test.describe("Tester un achat", () => {
  /** Opens it from the keyboard, types a price. */
  const tryPrice = async (page: Page, price: string) => {
    await add(page).focus();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    const sheet = page.getByRole("dialog", { name: "Tester un achat" });
    await expect(sheet.getByRole("textbox")).toBeFocused();
    await page.keyboard.type(price);
    return sheet;
  };

  test("a live grouped sheet permits the fifth digit and backspace", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(homePocket(page)).toBeVisible();
    const sheet = await tryPrice(page, "12345");
    const amount = sheet.getByRole("textbox");
    await expect(amount).toHaveValue("12 345");
    await amount.press("Backspace");
    await expect(amount).toHaveValue("1 234");
    await amount.press("Backspace");
    await expect(amount).toHaveValue("123");
  });

  test("Ajouter au plan: a line once, for the month tested, its name left to give", async ({
    page,
  }) => {
    await page.goto("/?month=2027-01");
    await expect(homePocket(page)).toBeVisible();
    const sheet = await tryPrice(page, "120");
    // Home shows January: the choice is on it already.
    await expect(
      sheet.getByRole("radio", { name: "En janvier" }),
    ).toBeChecked();
    await expect(sheet).toContainText("Oui, en janvier.");
    await expectAccessible(page, "Home, Tester un achat");
    await shoot(page, "sheet-purchase");
    await sheet.getByRole("button", { name: "Ajouter au plan" }).click();
    const form = page.getByRole("dialog", { name: "Nouvelle ligne" });
    // Plan's locked editor (WP-11): the amount first, _Quand_, the tray.
    await expect(
      form.getByRole("textbox", { name: "Montant", exact: true }),
    ).toHaveValue("120");
    await expect(form.getByLabel("Quand")).toHaveValue("once");
    await form.getByLabel("Nom").fill("Vélo");
    await shoot(page, "sheet-new-line");
    await form.getByRole("button", { name: "Ajouter au plan" }).click();
    await expect(form).toBeHidden();
    await expect(snackbar(page)).toContainText("Ajouté au plan de janvier");
    await expect(bar(page, "Vélo")).toBeVisible();
    await expect(homePocket(page)).toContainText("462,35 €");
    await snackbar(page).getByRole("button", { name: "Annuler" }).click();
    await expect(bar(page, "Vélo")).toHaveCount(0);
    await expect(homePocket(page)).toContainText("582,35 €");
  });

  test("Ajouter au plan says the month saved, not the one tested", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(homeForecast(page)).toBeVisible();
    const sheet = await tryPrice(page, "120");
    await sheet.getByRole("button", { name: "Ajouter au plan" }).click();
    const form = page.getByRole("dialog", { name: "Nouvelle ligne" });
    await form.getByLabel("Nom").fill("Vélo");
    await form.getByLabel("Mois", { exact: true }).selectOption("2027-02");
    await form.getByRole("button", { name: "Ajouter au plan" }).click();
    await expect(form).toBeHidden();
    await expect(snackbar(page)).toContainText("Ajouté au plan de février");
    await expect(homeForecast(page)).toContainText("507,85 €");
  });

  test("closed, it stays closed: out of the app's screens and back", async ({
    page,
  }) => {
    await page.goto("/settings");
    const settings = page.getByRole("heading", { name: "Réglages", level: 1 });
    await expect(settings).toBeVisible();
    const test = page.getByRole("dialog", { name: "Tester un achat" });
    for (const closing of ["Escape", "Back"]) {
      await tryPrice(page, "120");
      if (closing === "Escape") {
        await page.keyboard.press("Escape");
        await expect(test).toBeHidden();
        await page.getByRole("link", { name: "Confidentialité" }).click();
        await expect(page).toHaveURL("/confidentialite");
        await page.goBack();
      } else {
        // Left open: it goes with the screens it was over.
        await page.evaluate(() => history.forward());
        await expect(page).toHaveURL("/confidentialite");
        await page.getByRole("link").first().click({ trial: true });
        await page.goBack();
      }
      await expect(settings).toBeVisible();
      await page.waitForTimeout(500);
      await expect(test).toBeHidden();
    }
  });

  test("in three: Achat en plusieurs fois, filled in", async ({ page }) => {
    await page.goto("/");
    await expect(homeForecast(page)).toBeVisible();
    const sheet = await tryPrice(page, "600");
    await expect(sheet).toContainText("En 3 fois, oui.");
    await sheet
      .getByRole("radio", { name: "En 3 fois" })
      .check({ force: true });
    await sheet.getByRole("button", { name: "Ajouter au plan" }).click();
    // Plan's locked instalment pane in the dialog (WP-11).
    const form = page.getByRole("dialog", { name: "Achat en plusieurs fois" });
    await expect(
      form.getByRole("textbox", { name: /^Montant total/ }),
    ).toHaveValue("600");
    await expect(form.getByRole("combobox", { name: "Payé en" })).toHaveValue(
      "3",
    );
    await expect(
      form.getByRole("combobox", { name: "Prélevé le" }),
    ).toHaveValue("10");
    await form
      .getByRole("textbox", { name: "Nom", exact: true })
      .fill("Canapé");
    await shoot(page, "sheet-instalments");
    await form.getByRole("button", { name: "Ajouter au plan" }).click();
    await expect(snackbar(page)).toContainText("Ajouté au plan");
    await expect(homeForecast(page)).toContainText("307,85 €");
  });

  test("C’est déjà acheté, from another screen: logged once, hors plan, with Annuler", async ({
    page,
    account,
  }) => {
    await page.goto("/plan");
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    const sheet = await tryPrice(page, "120");
    await expect(sheet).toContainText("Oui, ça passe.");
    await twice(sheet.getByRole("button", { name: "C’est déjà acheté" }));
    await expect(sheet).toBeHidden();
    const bought = async () =>
      (await relayState(account.pocketId))
        .all("transaction")
        .filter((t) => t.amount === 12000 && t.deletedAt === null)
        .map((t) => [t.lineId, t.date]);
    await expect.poll(bought).toEqual([[null, TODAY]]);
    await snackbar(page).getByRole("button", { name: "Annuler" }).click();
    await expect.poll(bought).toEqual([]);
  });
});

test("a whole day: a bill confirmed, a line caught up, a purchase tested, offline then back", async ({
  page,
  account,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("507,85 €");
  // The purchase's sheet is fetched while the page is idle: there offline.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(500);
  await context.setOffline(true);
  // The header says it, and no banner does.
  await expect(page.locator("header.month-header")).toContainText("hors ligne");
  await expect(page.getByText(/^Pas de connexion\./)).toHaveCount(0);
  await expectAccessible(page, "Home, offline");
  await shoot(page, "offline");
  await page.setViewportSize({ width: 390, height: 844 });

  await slipButton(page).click();
  await page
    .getByRole("dialog", { name: "Montant de la facture" })
    .getByRole("button", { name: "Valider" })
    .click();
  await expect(snackbar(page)).toContainText("Électricité validée : 68,00 €");
  await expect(front(page)).toContainText("Reprendre 180 €");

  await bar(page, "Sorties").click();
  await panel(page, "Sorties")
    .getByRole("button", { name: "Rattraper" })
    .click();
  await page
    .getByRole("dialog", { name: "Rattraper 20 €" })
    .getByRole("button", { name: /Cadeaux/ })
    .click();
  await expect(homeForecast(page)).toContainText("527,85 €");

  await add(page).focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  const test = page.getByRole("dialog", { name: "Tester un achat" });
  await expect(test.getByRole("textbox")).toBeFocused();
  await page.keyboard.type("27,85");
  await test.getByRole("button", { name: "C’est déjà acheté" }).click();
  await expect(homeForecast(page)).toContainText("500,00 €");
  await expect(bar(page, "Hors plan")).toContainText("4 dépenses");

  await context.setOffline(false);
  await expect
    .poll(
      async () => {
        const state = await relayState(account.pocketId);
        return [
          state
            .all("transaction")
            .filter((t) => t.amount === 2785 && t.deletedAt === null).length,
          state.all("lineOverride").filter((o) => o.month === "2026-12").length,
        ];
      },
      { timeout: 15_000 },
    )
    .toEqual([1, 2]);
  expect(await dueAmounts(account.pocketId, "Électricité", "2026-12")).toEqual([
    6800,
  ]);
  await expect(homeForecast(page)).toContainText("500,00 €");
});

test("Quick Add leaves the figure still for a planned purchase, then undoes once", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("507,85 €");
  const played = await watchHero(page);
  await page
    .getByRole("link", { name: "Ajouter une dépense" })
    .filter({ visible: true })
    .first()
    .click();
  const form = page.getByRole("dialog", { name: "Nouvelle dépense" });
  const key = (name: string) => form.getByRole("button", { name, exact: true });
  const input = form.getByRole("textbox", { name: /^Montant/ });
  await key("Suivant").click();
  await expect(form.getByText("Indique un montant")).toBeVisible();
  for (const name of ["4", "Virgule", "2", "0"]) await key(name).click();
  await expect(input).toHaveValue("4,20");
  const erase = key("Effacer");
  await erase.dispatchEvent("pointerdown", {
    pointerId: 1,
    isPrimary: true,
    button: 0,
  });
  await erase.dispatchEvent("pointercancel", { pointerId: 1, isPrimary: true });
  await page.waitForTimeout(550);
  await expect(input).toHaveValue("4,20");
  await erase.dispatchEvent("pointerdown", {
    pointerId: 2,
    isPrimary: true,
    button: 0,
  });
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.waitForTimeout(550);
  await expect(input).toHaveValue("4,20");
  // A touch one pixel into the key remains inside the stationary hit
  // area even when the face has descended by three pixels.
  const edge = await erase.boundingBox();
  if (!edge) throw new Error("Missing erase key");
  const point = {
    x: Math.round(edge.x + edge.width / 2),
    y: Math.round(edge.y) + 1,
  };
  const touch = await page.context().newCDPSession(page);
  try {
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [point],
    });
    await page.waitForTimeout(170);
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ ...point, x: point.x + 4 }],
    });
    await expect(input).toHaveValue("");
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } finally {
    await touch.detach();
  }
  for (const name of ["4", "Virgule", "2", "0"]) await key(name).click();
  await erase.click();
  await expect(input).toHaveValue("4,2");
  await key("0").click();
  await key("Suivant").click();
  await form
    .getByRole("option", { name: /^Courses, .*enregistrer$/ })
    .first()
    .click();
  await expect(bar(page, "Courses")).toHaveAccessibleName(/reste 8 euros 80/);
  await expect(homeForecast(page)).toContainText("507,85 €");
  expect((await played()).rolled).toBe(0);
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(homeForecast(page)).toContainText("507,85 €");
  await expect(page.locator("[data-motion]")).toHaveCount(0);
  expect((await played()).rolled).toBe(0);
});

test("an offline expense survives a failed send and reconnect without a second reward", async ({
  page,
  account,
  context,
}) => {
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("507,85 €");
  const played = await watchHero(page);
  await page
    .getByRole("link", { name: "Ajouter une dépense" })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  await context.setOffline(true);
  await page.keyboard.type("4,44");
  await page.getByRole("option", { name: /^Sans nom, hors plan/ }).click();
  await expect(
    page.getByText("Enregistrée dans ce navigateur. Envoi dès que possible."),
  ).toBeVisible();
  await expect(homeForecast(page)).toContainText("503,41 €");
  await expect.poll(async () => (await played()).rolled).toBeGreaterThan(0);
  await expect(page.locator("[data-motion]")).toHaveCount(0);
  const rolls = (await played()).rolled;
  const copies = async () =>
    (await relayState(account.pocketId))
      .all("transaction")
      .filter((t) => t.amount === 444 && t.deletedAt === null).length;
  expect(await copies()).toBe(0);
  let failures = 0;
  const endpoint = "**/api/sync/changes*";
  await page.route(endpoint, (route) => {
    if (route.request().method() !== "POST") return route.continue();
    failures++;
    return route.fulfill({ status: 503, body: "" });
  });
  await context.setOffline(false);
  await expect.poll(() => failures).toBeGreaterThan(0);
  expect(await copies()).toBe(0);
  await page.unroute(endpoint);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(copies, { timeout: 15000 }).toBe(1);
  await expect(homeForecast(page)).toContainText("503,41 €");
  expect((await played()).rolled).toBe(rolls);
});

test("WT18: at 1440 the month's title keeps one x on Home and Activité", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // The screen, not its skeleton: the skeleton's header carries the same
  // title in the same place, and is swapped out under a measure taken too
  // early (the box of a detached title is null).
  const loaded = async (path: string) => {
    await page.goto(path);
    await expect(page.locator("[data-skeleton]")).toHaveCount(0);
  };
  const xOf = async (target: Locator) => {
    let x = -1;
    await expect
      .poll(async () => {
        x = Math.round((await target.boundingBox())?.x ?? -1);
        return x;
      })
      .toBeGreaterThanOrEqual(0);
    return x;
  };
  const titleX = async (path: string) => {
    await loaded(path);
    const title = page
      .locator("header h1")
      .filter({ hasText: "Décembre", visible: true })
      .first();
    await expect(title).toContainText("Décembre");
    return xOf(title);
  };
  const home = await titleX("/");
  const activity = await titleX("/activity");
  expect(activity).toBe(home);
  // The pocket starts there too.
  const pocketX = async (path: string) => {
    await loaded(path);
    const pocket = page
      .locator(".obj-pocket")
      .filter({ visible: true })
      .first();
    await expect(pocket).toBeVisible();
    return xOf(pocket);
  };
  expect(await pocketX("/activity")).toBe(await pocketX("/"));
  const dir = shotsDir("web-today");
  if (dir) {
    for (const path of ["/", "/activity"]) {
      await page.goto(path);
      await page.waitForTimeout(300);
      await page.screenshot({
        path: `${dir}/column-1440${path === "/" ? "-home" : "-activity"}.png`,
      });
    }
  }
});

test("WT7: at 768 a ticket's focus ring stays inside the strip", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 1000 });
  // The ring's grow animation off: its resting offset is read.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const ticket = page.locator(".obj-object:has(> .obj-lift)").first();
  await expect(ticket).toBeVisible();
  await ticket.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(ticket).toBeFocused();
  await expect
    .poll(() => ticket.evaluate((el) => getComputedStyle(el).outlineOffset))
    .toBe("-2px");
});

test("a bill never saves the previous amount after an invalid replacement", async ({
  page,
  account,
}) => {
  await page.goto("/");
  await slipButton(page).click();
  const sheet = page.getByRole("dialog", { name: "Montant de la facture" });
  const amount = sheet.getByRole("textbox", { name: "Montant" });
  const button = sheet.getByRole("button", { name: "Valider" });
  await expect(amount).toHaveValue("68");
  for (const bad of ["1.234,56,89", "100000", "12 5"]) {
    await amount.fill(bad);
    await expect(button).toBeDisabled();
    await amount.press("Enter");
    await expect(sheet).toBeVisible();
    await amount.fill("70,03");
    await expect(button).toBeEnabled();
  }
  await amount.evaluate((field) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", "1\n234");
    field.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await expect(button).toBeDisabled();
  await amount.fill("72,05");
  await button.click();
  await expect
    .poll(() => dueAmounts(account.pocketId, "Électricité", "2026-12"))
    .toEqual([7205]);
});

test("a rejected key in a bill cannot turn later digits into a new amount", async ({
  page,
}) => {
  await page.goto("/");
  await slipButton(page).click();
  const sheet = page.getByRole("dialog", { name: "Montant de la facture" });
  const amount = sheet.getByRole("textbox", { name: "Montant" });
  const button = sheet.getByRole("button", { name: "Valider" });
  await amount.selectText();
  await amount.pressSequentially("1\u202f23");
  await expect(button).toBeDisabled();
  await expect(amount).toHaveValue("1\u202f23");
  await amount.selectText();
  await amount.pressSequentially("1.234,56");
  await expect(amount).toHaveValue("1\u202f234,56");
  await expect(button).toBeEnabled();
  for (const bad of ["100000,01", "12,3456", "12x34", "1.234.56"]) {
    await amount.selectText();
    await amount.pressSequentially(bad);
    await expect(button).toBeDisabled();
    await amount.press("Enter");
    await expect(sheet).toBeVisible();
    await amount.fill("70,03");
    await expect(button).toBeEnabled();
  }
});

test.describe("an archived default payer", () => {
  test.use({
    seed: {
      ...exampleWorld,
      accounts: exampleWorld.accounts.map((a) =>
        a.id === exampleIds.accounts.compteCourant
          ? { ...a, archivedAt: "2026-12-10T07:00:00.000Z" }
          : a,
      ),
    },
  });
  test("asks for an active account and sends exactly one due payment there", async ({
    page,
    account,
  }) => {
    await page.goto("/");
    await slipButton(page).click();
    const sheet = page.getByRole("dialog", { name: "Montant de la facture" });
    const payer = sheet.getByRole("combobox", { name: "Compte", exact: true });
    await expect(payer).toHaveValue("");
    await expect(
      payer.getByRole("option", { name: "Compte courant" }),
    ).toHaveCount(0);
    const validate = sheet.getByRole("button", { name: "Valider" });
    await validate.click();
    await expect(payer).toHaveAttribute("aria-invalid", "true");
    await expect(sheet).toBeVisible();
    expect(
      await dueAmounts(account.pocketId, "Électricité", "2026-12"),
    ).toEqual([]);
    await shoot(page, "archived-payer");
    await payer.selectOption({ label: "Livret A" });
    await validate.click();
    await expect(sheet).toBeHidden();
    await expect
      .poll(() => dueAmounts(account.pocketId, "Électricité", "2026-12"))
      .toEqual([6800]);
    const stored = await relayState(account.pocketId);
    expect(
      stored
        .all("transaction")
        .filter(
          (t) =>
            t.source === "due" &&
            t.occurrenceMonth === "2026-12" &&
            t.lineId === exampleIds.lines.electricite,
        )
        .map((t) => t.accountId),
    ).toEqual([exampleIds.accounts.livretA]);
    await snackbar(page).getByRole("button", { name: "Annuler" }).click();
    await expect
      .poll(() => dueAmounts(account.pocketId, "Électricité", "2026-12"))
      .toEqual([]);
  });
});

test("Add reopens offline after a purchase and a switch to settings", async ({
  page,
  context,
  account,
}) => {
  await page.setViewportSize({ width: 360, height: 750 });
  await page.goto("/plan");
  await page.getByRole("link", { name: "Accueil", exact: true }).click();
  await expect(homeForecast(page)).toContainText("507,85 €");
  await page.waitForLoadState("networkidle");
  await context.setOffline(true);
  try {
    const save = async (value: string) => {
      await page.getByRole("link", { name: "Ajouter une dépense" }).click();
      const entry = page.getByRole("dialog", { name: "Nouvelle dépense" });
      await expect(
        entry.getByRole("textbox", { name: /^Montant/ }),
      ).toBeFocused();
      await page.keyboard.type(value);
      await page.keyboard.press("Enter");
      await entry.getByRole("option", { name: /^Carburant/ }).click();
      await expect(entry).toBeHidden();
    };
    await save("47,11");
    await expect(page).toHaveURL(/\/$/);
    await page.getByRole("link", { name: "Réglages", exact: true }).click();
    await page
      .getByRole("combobox", { name: "Compte par défaut" })
      .selectOption({ label: "Espèces" });
    await save("0,09");
    await expect(page).toHaveURL(/\/settings$/);
    await expect(
      page.getByRole("combobox", { name: "Compte par défaut" }),
    ).toHaveValue(exampleIds.accounts.especes);
    await page.getByRole("link", { name: "Accueil", exact: true }).click();
    await expect(homeForecast(page)).toBeVisible();
    await expect(page.locator("header.month-header:visible")).toContainText(
      "hors ligne",
    );
  } finally {
    await context.setOffline(false);
  }
  await expect
    .poll(
      async () =>
        (await relayState(account.pocketId))
          .all("transaction")
          .filter((t) => t.amount === 4711 || t.amount === 9)
          .map((t) => [t.amount, t.accountId])
          .sort((a, b) => Number(a[0]) - Number(b[0])),
      { timeout: 15000 },
    )
    .toEqual([
      [9, exampleIds.accounts.especes],
      [4711, exampleIds.accounts.compteCourant],
    ]);
});

test("returning Home from a loaded settings page offline preserves the local budget", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 750 });
  await page.goto("/settings");
  await expect(
    page.getByRole("combobox", { name: "Compte par défaut" }),
  ).toBeVisible();
  await page.waitForLoadState("networkidle");
  await context.setOffline(true);
  try {
    await expect(page.getByText(/Pas de connexion\./)).toBeVisible();
    await page.getByRole("link", { name: "Accueil", exact: true }).click();
    await expect(homeForecast(page)).toContainText("507,85 €");
    await expect(page.locator("header.month-header:visible")).toContainText(
      "hors ligne",
    );
  } finally {
    await context.setOffline(false);
  }
});
