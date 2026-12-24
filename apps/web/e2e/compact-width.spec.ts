// Every screen at 390 px is no wider than the window (audit S5, 2026-12-11):
// the hidden tooltips of the pencil buttons once stuck out past the right
// edge, so Plan and Premiers pas dragged sideways on a phone. Premiers pas is
// checked step by step in plan.spec.ts; this file sweeps the rest on the
// example world, the clock pinned to Thursday 10 December 2026 (the seeded
// project). Read-only. The months' screens (Ahead, the year, Rapports,
// Réglages, the close) read the browser's store (local-first plan, Task
// WM1): they are swept on the store world, a session with a device and the
// example world in the relay (e2e/store-world.ts).
import type { Page } from "@playwright/test";
import type { Id, IsoDate } from "@pocket/shared";
import {
  type ExampleWorld,
  exampleWorld,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectNoSidewaysScroll,
  homeForecast,
  shotsDir,
  test,
} from "./fixtures";
import { expectNothingCut, NARROW } from "./narrow";
import { test as storeTest, synced } from "./store-world";

test.use({ viewport: { width: 390, height: 844 } });

/** The screens that send on, and where they land. */
const SENDS_ON: Record<string, RegExp> = { "/ahead/year": /\/ahead#lines$/ };

async function settled(page: Page, url: string) {
  await page.goto(url);
  // A screen that sends on navigates again after goto: wait for where it
  // lands, or the checks below run during that navigation (the flake).
  const lands = SENDS_ON[url];
  if (lands) await page.waitForURL(lands);
  // The screens stream: wait for the content, not the skeleton.
  await expect(page.getByText("Chargement…")).toHaveCount(0);
  await expect(page.locator("main").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const ROUTES = [
  "/",
  "/?month=2026-11",
  "/plan",
  "/plan?month=2027-01",
  "/accounts",
  "/activity",
  "/add",
  "/subscriptions",
  "/kit",
];

/** On the browser's store: their skeletons wait for it to open and pull. */
const STORE_ROUTES = [
  "/ahead",
  "/ahead/year",
  "/reports",
  "/settings",
  "/close/2026-11",
];

test("no screen scrolls sideways at 390 px", async ({ page }) => {
  for (const url of ROUTES) {
    await settled(page, url);
    await expectNoSidewaysScroll(page, url);
  }
});

// 10-accessibility § Text size and zoom (Phase 7, WA1): 320 px is 1 280 px
// at 400 %, the reflow width; nothing is lost sideways there either.
test("no screen scrolls sideways at 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const url of ROUTES.filter((u) => u !== "/kit")) {
    await settled(page, url);
    await expectNoSidewaysScroll(page, `${url} at 320`);
  }
});

// 06-motion-haptics § Reduced motion (WA1): with the setting on, a dialog
// only fades: no scale.
test("reduced motion: a dialog fades, it doesn't scale", async ({ page }) => {
  await settled(page, "/plan");
  const opened = (reduce: boolean) =>
    page.evaluate(async (reduce) => {
      const dialog = document.createElement("dialog");
      dialog.className = "pocket-dialog";
      document.body.append(dialog);
      dialog.showModal();
      const { transitionProperty, scale } = getComputedStyle(dialog);
      dialog.close();
      dialog.remove();
      return { reduce, transitionProperty, scale };
    }, reduce);
  expect((await opened(false)).transitionProperty).toContain("scale");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduced = await opened(true);
  expect(reduced.transitionProperty).not.toContain("scale");
  expect(reduced.transitionProperty).toContain("opacity");
});

storeTest.describe("on the browser's store", () => {
  storeTest.use({ viewport: { width: 390, height: 844 } });

  storeTest(
    "no months' screen scrolls sideways at 390 px",
    async ({ page }) => {
      for (const url of STORE_ROUTES) {
        await settled(page, url);
        await expectNoSidewaysScroll(page, url);
      }
      await page.setViewportSize({ width: 320, height: 640 });
      for (const url of STORE_ROUTES) {
        await settled(page, url);
        await expectNoSidewaysScroll(page, `${url} at 320`);
      }
    },
  );

  // system-components § Top app bars (RC3: WP-01, WX1, WM3, WS-13): at
  // 360 px the compact bar bleeds across the page padding, its first mark
  // (the back arrow's glyph, or the title) on the 16 px column edge, and the
  // title on one line, whole words.
  storeTest(
    "the compact bar at 360 px: on the column edge, one-line titles",
    async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 780 });
      for (const [url, title, back] of [
        ["/subscriptions", "Abonnements", "Retour au plan"],
        ["/ahead", "À venir", "Retour au plan"],
        ["/settings", "Réglages", "Retour"],
        ["/reports", "Rapports", "Retour au plan"],
      ] as const) {
        await settled(page, url);
        await synced(page);
        const heading = page.getByRole("heading", { level: 1, name: title });
        await expect(heading).toBeVisible();
        const bar = await heading.evaluate((h1) => {
          const row = h1.closest(".app-bar-scrolled") as HTMLElement;
          const box = row.getBoundingClientRect();
          const text = h1.getBoundingClientRect();
          return {
            x: box.x,
            width: box.width,
            titleX: text.x,
            lines: Math.round(
              text.height / Number.parseFloat(getComputedStyle(h1).lineHeight),
            ),
          };
        });
        expect(bar, url).toMatchObject({ x: 0, width: 360, lines: 1 });
        if (back) {
          const glyph = page
            .getByRole("link", { name: back, exact: true })
            .locator("span.icon")
            .first();
          const box = await glyph.boundingBox();
          expect(Math.round(box?.x ?? -1), `${url} back glyph`).toBe(16);
          expect(Math.round(bar.titleX), `${url} title`).toBe(56);
        } else {
          expect(Math.round(bar.titleX), `${url} title`).toBe(16);
        }
        const dir = shotsDir("web-kit");
        if (dir) {
          const name = url.slice(1);
          for (const [size, width] of [
            ["compact", 360],
            ["expanded", 1280],
          ] as const) {
            for (const colorScheme of ["light", "dark"] as const) {
              await page.setViewportSize({ width, height: 800 });
              await page.emulateMedia({ colorScheme });
              await page.screenshot({
                path: `${dir}/${name}-${size}-${colorScheme}.png`,
              });
            }
          }
          await page.emulateMedia({ colorScheme: null });
          await page.setViewportSize({ width: 360, height: 780 });
        }
      }
    },
  );
});

test("no account, pot or loan detail scrolls sideways at 390 px", async ({
  page,
}) => {
  await settled(page, "/accounts");
  await expect(
    page.getByRole("link", { name: /^Compte courant,/ }),
  ).toBeVisible();
  const details = await page
    .locator(
      'main a[href^="/accounts#account="], main a[href^="/accounts#pot="]',
    )
    .evaluateAll((links) => [
      ...new Set(links.map((a) => a.getAttribute("href") ?? "")),
    ]);
  // Every active account and pot is linked. Loans open inline, including
  // when following their old detail URLs.
  expect(details).toEqual(
    expect.arrayContaining([
      ...exampleWorld.accounts
        .filter((a) => a.kind !== "loan" && !a.archivedAt)
        .map((a) => `/accounts#account=${a.id}`),
      ...exampleWorld.pots
        .filter((p) => !p.archivedAt)
        .map((p) => `/accounts#pot=${p.id}`),
    ]),
  );
  for (const url of details) {
    await settled(page, url);
    await expect(
      page
        .locator("main")
        .getByRole("button", { name: "Plus d’actions", exact: true }),
    ).toBeVisible();
    await expectNoSidewaysScroll(page, url);
  }
  for (const loan of exampleWorld.accounts.filter(
    (a) => a.kind === "loan" && !a.archivedAt,
  )) {
    const url = `/accounts#loan=${loan.id}`;
    await settled(page, url);
    await expect(
      page.getByRole("group", { name: loan.name, exact: true }),
    ).toBeVisible();
    await expectNoSidewaysScroll(page, url);
  }
});

test("a hidden tooltip takes no room, and still shows on hover and focus", async ({
  page,
}) => {
  await settled(page, "/plan");
  const trigger = page.getByRole("link", { name: "Mois suivant" });
  const tip = trigger.locator("[data-tooltip]");
  await expect(tip).toHaveCount(1);
  await expect(tip).toBeHidden();
  await trigger.hover();
  await expect(tip).toBeVisible();
  await expect(tip).toHaveCSS("opacity", "1");
  await page.mouse.move(0, 0);
  await expect(tip).toBeHidden();
  // Keyboard focus shows it at once.
  await trigger.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(trigger).toBeFocused();
  await expect(tip).toBeVisible();
  await expect(tip).toHaveCSS("opacity", "1");
});

/** The example world, and one more entry on Wednesday 9 December, with no line by default. */
function worldWith(
  type: "expense" | "income",
  amount: number,
  lineId: Id | null = null,
): ExampleWorld {
  const like = exampleWorld.transactions.find(
    (t) => t.id === X.transactions.horsPlanApresCloture,
  );
  if (!like) throw new Error("no entry without a line in the example world");
  return {
    ...exampleWorld,
    transactions: [
      ...exampleWorld.transactions,
      {
        ...like,
        id: "00000000-0000-4000-8000-00000000f001" as Id,
        type,
        amount,
        lineId,
        date: "2026-12-09" as IsoDate,
        createdAt: "2026-12-09T18:00:00.000Z",
        updatedAt: "2026-12-09T18:00:00.000Z",
      },
    ],
  };
}

/** The same world, _Courses_ renamed. */
const renamed = (world: ExampleWorld, name: string): ExampleWorld => ({
  ...world,
  lines: world.lines.map((l) =>
    l.id === X.lines.courses ? { ...l, name } : l,
  ),
});

const ZOOMED: Record<string, string> = {
  home: "/",
  "home-past": "/?month=2026-11",
  "home-ahead": "/?month=2027-01",
  plan: "/plan",
  "plan-line": `/plan#line=${X.lines.courses}`,
  accounts: "/accounts",
  account: `/accounts#account=${X.accounts.compteCourant}`,
  pot: `/accounts#pot=${X.pots.voyage}`,
  loan: `/accounts#loan=${X.accounts.pretAuto}`,
  activity: "/activity",
  "activity-line": `/activity?month=2026-12&period=counted#line=${X.lines.courses}`,
  "activity-hors-plan": "/activity?month=2026-12&period=counted&unplanned=1",
  "activity-operation": `/activity#tx=${X.transactions.horsPlanApresCloture}`,
  add: "/add",
  "add-line": `/add#line=${X.lines.courses}`,
  subscriptions: "/subscriptions",
  "check-in": "/check-in",
  ahead: "/ahead",
  year: "/ahead/year",
  reports: "/reports",
  settings: "/settings",
  close: "/close/2026-11",
  phrase: "/phrase",
  privacy: "/confidentialite",
  "delete-account": "/compte/supprimer",
};

/** The pages whose figures grow with an entry that has no line. */
const LONG_AMOUNTS = Object.fromEntries(
  [
    "home",
    "plan",
    "accounts",
    "account",
    "activity",
    "activity-line",
    "activity-hors-plan",
    "check-in",
    "ahead",
    "year",
    "reports",
  ].map((name) => [name, ZOOMED[name] ?? "/"]),
);

// The pace amounts never wrap mid-figure (RC24): where the pocket is too
// narrow for both side by side (274px at an 840px window), the week's goes
// under the day's instead of running into it. A month with a lot left:
// three-figure amounts on both.
test.describe("a lot left", () => {
  test.use({ seed: worldWith("income", 1000000) });
  test("Home's pace amounts never run into each other", async ({ page }) => {
    for (const width of [320, 360, 390, 840, 848, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await settled(page, "/");
      const boxes = await page.evaluate(() =>
        [...document.querySelectorAll(".obj-note")]
          .filter((n) => /par jour|jusqu/.test(n.textContent ?? ""))
          .map((n) => {
            // The drawn figure, not its box: a nowrap figure overflows it.
            const el = n.previousElementSibling;
            const range = document.createRange();
            if (el) range.selectNodeContents(el);
            const amount = el ? range.getBoundingClientRect() : null;
            return amount
              ? {
                  left: amount.left,
                  right: amount.right,
                  top: amount.top,
                  bottom: amount.bottom,
                }
              : null;
          }),
      );
      const [day, week] = boxes;
      expect(day && week, `${width}`).toBeTruthy();
      if (!day || !week) continue;
      const apart =
        day.right <= week.left + 0.5 || week.top >= day.bottom - 0.5;
      expect(apart, `${width}: ${JSON.stringify(boxes)}`).toBe(true);
    }
  });
});

test.describe("at 200 % zoom", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  for (const [name, url] of Object.entries(ZOOMED)) {
    test(`nothing is cut: ${name}`, async ({ page }) => {
      for (const [width, height] of NARROW) {
        await page.setViewportSize({ width, height });
        await settled(page, url);
        if (!["privacy", "delete-account"].includes(name)) await synced(page);
        await expect(page.getByText("Calcul du mois…")).toHaveCount(0);
        await expectNothingCut(page, name);
      }
    });
  }

  // The amount steps down under 390 px only: from there it keeps its size, and
  // its last digit.
  test("Add shows a long amount whole at 390 px and up", async ({ page }) => {
    for (const width of [390, 400, 412]) {
      await page.setViewportSize({ width, height: 844 });
      await settled(page, "/add");
      await synced(page);
      const amount = page.getByRole("textbox", { name: /^Montant/ });
      for (const typed of ["99999,99", "12345,67"]) {
        await amount.fill(typed);
        await expectNothingCut(page, `add-${typed}`);
      }
    }
  });

  // Amounts of 1 000 € and more where the example world has short ones: the
  // month over plan, a large sum left, then a line far over its plan. The
  // figure is the forecast: 507,85 less (or plus) the entry.
  for (const [what, seed, left] of [
    ["over plan", worldWith("expense", 203021), "1 522,36"],
    ["a lot left", worldWith("income", 1000000), "10 507,85"],
    ["a line far over", worldWith("expense", 123456, X.lines.courses), null],
    ["far over plan", worldWith("expense", 1179545), "11 287,60"],
    [
      "a long word over",
      renamed(worldWith("expense", 12345, X.lines.courses), "Remboursements"),
      null,
    ],
  ] as const) {
    test.describe(`long amounts, ${what}`, () => {
      test.use({ seed });

      for (const [name, url] of Object.entries(LONG_AMOUNTS)) {
        test(`nothing is cut: ${name}`, async ({ page }) => {
          for (const [width, height] of NARROW) {
            await page.setViewportSize({ width, height });
            await settled(page, url);
            await synced(page);
            await expect(page.getByText("Calcul du mois…")).toHaveCount(0);
            if (left && (name === "home" || name === "check-in"))
              await expect(page.locator("main")).toContainText(
                new RegExp(left.replace(/ /g, "\\s")),
              );
            await expectNothingCut(page, `${name}-${what.replace(/ /g, "-")}`);
          }
        });
      }
    });
  }

  // Opened over the page: each from its own button, at both widths.
  const OPENED: {
    name: string;
    url: string;
    open: (page: Page) => Promise<void>;
  }[] = [
    {
      name: "home-breakdown",
      url: "/",
      open: async (page) => {
        await homeForecast(page).click();
      },
    },
    {
      name: "home-move",
      url: "/",
      open: async (page) => {
        await page.getByRole("button", { name: /^Sorties,/ }).click();
        await page.getByRole("button", { name: "Rattraper" }).click();
      },
    },
    {
      name: "home-validate",
      url: "/",
      open: (page) =>
        page.getByRole("button", { name: "Valider Électricité" }).click(),
    },
    {
      name: "activity-search",
      url: "/activity",
      open: (page) =>
        page.getByRole("button", { name: "Rechercher une opération" }).click(),
    },
    {
      name: "account-correct",
      url: `/accounts#account=${X.accounts.compteCourant}`,
      open: (page) =>
        page.getByRole("button", { name: "Corriger le solde" }).click(),
    },
    {
      name: "accounts-add",
      url: "/accounts",
      open: async (page) => {
        await page
          .getByRole("button", { name: "Ajouter", exact: true })
          .click();
        await page.getByRole("menuitem", { name: "Un compte" }).click();
      },
    },
    {
      name: "accounts-pot",
      url: "/accounts",
      open: async (page) => {
        await page
          .getByRole("button", { name: "Ajouter", exact: true })
          .click();
        await page.getByRole("menuitem", { name: "Une poche" }).click();
      },
    },
    {
      name: "plan-new-line",
      url: "/plan",
      open: async (page) => {
        await page
          .getByRole("button", { name: "Ajouter une ligne au plan" })
          .click();
        await page
          .getByRole("menuitem", { name: "Revenu", exact: true })
          .click();
        await expect(page.locator("[data-plan-detail]")).toBeVisible();
      },
    },
    ...["split", "provision"].map((panel) => ({
      name: `plan-${panel}`,
      url: `/plan?panel=${panel}`,
      open: async (page: Page) => {
        await expect(page.locator("[data-plan-detail]")).toBeVisible();
      },
    })),
  ];
  for (const { name, url, open } of OPENED) {
    test(`nothing is cut: ${name}`, async ({ page }) => {
      for (const [width, height] of NARROW) {
        await page.setViewportSize({ width, height });
        await settled(page, url);
        await synced(page);
        await open(page);
        await page.waitForTimeout(300);
        await expectNothingCut(page, name);
      }
    });
  }

  test.describe("signed out", () => {
    test.use({ seed: null, storageState: { cookies: [], origins: [] } });
    test("nothing is cut: connexion", async ({ page }) => {
      // Exercise the fixed-size provider control, including its 200 px
      // minimum. A slow external script used to let this pass before the
      // button appeared, or expand the page after the width check.
      await page.route("https://accounts.google.com/gsi/client", (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: `
            window.google = { accounts: { id: {
              initialize() {},
              renderButton(parent, options) {
                const b = document.createElement('button');
                b.textContent = 'Continuer avec Google';
                b.style.cssText = 'min-width:200px;height:44px;white-space:nowrap';
                b.style.width = options.width + 'px';
                parent.append(b);
              }
            } } };`,
        }),
      );
      const button = page.getByRole("button", {
        name: "Continuer avec Google",
      });
      for (const [width, height] of NARROW) {
        await page.setViewportSize({ width, height });
        await settled(page, "/connexion");
        await expect(button).toBeVisible();
        await expectNothingCut(page, "connexion");
      }
      // Browser zoom can change while the provider button is mounted.
      await button.focus();
      await page.setViewportSize({ width: 195, height: 422 });
      await expect(button).toBeInViewport({ ratio: 1 });
      await expect(button).toBeFocused();
      await expectNothingCut(page, "connexion resized");
      await page.setViewportSize({ width: 390, height: 844 });
      await expect
        .poll(() => button.evaluate((el) => el.getBoundingClientRect().width))
        .toBe(294);
      await expect(button).toBeFocused();
      await expectNothingCut(page, "connexion restored");
    });
  });

  test.describe("a Pocket with nothing in it", () => {
    test.use({ seed: null });
    test("nothing is cut: Premiers pas, its first step", async ({ page }) => {
      for (const [width, height] of NARROW) {
        await page.setViewportSize({ width, height });
        await settled(page, "/setup/start-day");
        await expect(
          page.getByRole("button", { name: "Continuer" }),
        ).toBeVisible();
        await expectNothingCut(page, "setup-start-day");
      }
    });
  });

  test("nothing is cut: a long amount in Add, then its second step", async ({
    page,
  }) => {
    for (const [width, height] of NARROW) {
      await page.setViewportSize({ width, height });
      await settled(page, "/add");
      await synced(page);
      const amount = page.getByRole("textbox", { name: /^Montant/ });
      for (const typed of ["1234,56", "99999,99"]) {
        await amount.fill(typed);
        await expect(amount).toHaveValue(
          typed === "1234,56" ? /^1\s234,56$/ : /^99\s999,99$/,
        );
        await expectNothingCut(page, `add-${typed}`);
      }
      await amount.press("Enter");
      await expect(page.getByRole("combobox").first()).toBeVisible();
      await expectNothingCut(page, "add-what");
    }
  });
});

test("a line's ⋮ leaves the longest month whole on every phone", async ({
  page,
}) => {
  for (const width of [320, 360, 375, 390]) {
    await page.setViewportSize({ width, height: 640 });
    await settled(
      page,
      `/activity?month=2026-09&period=counted#line=${X.lines.courses}`,
    );
    await expect(
      page.getByRole("button", { name: "Plus d’actions" }).first(),
    ).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Septembre",
    );
    await expectNothingCut(page, "activity-line in September");
  }
});
