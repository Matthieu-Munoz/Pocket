// The discovery slips (onboarding design § One slip, on its own screen): on
// a budget set up with this release, each arrives on its own screen, its
// button does what it says, and it leaves for good with the gesture it
// teaches. A budget set up before sees nothing. Each test its own Pocket and
// its own new browser: one new slip a day.
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { BrowserContext, Locator, Page } from "@playwright/test";
import { DISCOVERY_FROM, type DiscoveryKey } from "@pocket/shared";
import {
  type ExampleWorld,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectAccessible,
  expectNoSidewaysScroll,
  shotsDir,
  test,
} from "./fixtures";

const TODAY = "2026-12-10";

const isNew = (world: Partial<ExampleWorld> = {}): ExampleWorld => ({
  ...exampleWorld,
  ...world,
  settings: { ...exampleWorld.settings, setupDoneAt: DISCOVERY_FROM },
});
/** No expense noted by hand yet, and one bill to pay today. */
const NOTHING_NOTED = isNew({
  pendingTransfers: [],
  transactions: exampleWorld.transactions.map((t) =>
    t.type === "expense" ? { ...t, source: "automatic" } : t,
  ),
});
/** The same, the bill later this month: nothing to do. */
const FIRST_DAY: ExampleWorld = {
  ...NOTHING_NOTED,
  lines: NOTHING_NOTED.lines.map((line) =>
    line.dueDay === 10 ? { ...line, dueDay: 20 } : line,
  ),
};
/** Its transfers done: no slip but the discovery's on Comptes. */
const ALL_DONE = isNew({ pendingTransfers: [] });
/** No everyday account left: Comptes draws no curve. */
const SAVINGS_ONLY = isNew({
  pendingTransfers: [],
  accounts: exampleWorld.accounts.map((a) =>
    a.kind === "savings" ? a : { ...a, archivedAt: "2026-12-01T00:00:00.000Z" },
  ),
});
const NO_POT = isNew({
  pots: [],
  pendingTransfers: [],
  lines: exampleWorld.lines
    .filter((line) => line.kind !== "savings")
    .map((line) => ({ ...line, paidFromPotId: null })),
  transactions: exampleWorld.transactions.filter(
    (t) => t.potId === null && t.toPotId === null && t.paidFromPotId === null,
  ),
});

const SAYS: Record<DiscoveryKey, string> = {
  expense: "Ta dernière dépense ?",
  colour: "Une couleur, une ligne",
  month: "Un mois différent ?",
  pot: "Un projet en tête ?",
  day: "Lis n’importe quel jour",
  project: "Et ton prochain projet ?",
  compare: "Compare deux mois",
};
const words = (key: DiscoveryKey) =>
  new RegExp(`^${SAYS[key].replace(" ?", "\\s\\?").replace("’", ".")}`);

/** The slip in front of the pocket, by what it teaches. */
const front = (page: Page, key: DiscoveryKey) =>
  page.locator("[data-slip-front]:visible").filter({ hasText: words(key) });
const does = (page: Page, key: DiscoveryKey) =>
  front(page, key).locator("[data-slip-do]");

const record = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("pocket.discovery") ?? "{}") as {
        shown?: Record<string, string>;
        away?: string[];
        tried?: string[];
        plan?: number;
      },
  );
const kept = (page: Page, what: "away" | "tried") =>
  expect.poll(async () => (await record(page))[what] ?? []);

/** Where the pocket is, once nothing moves. */
const pocketTop = (page: Page) =>
  page
    .locator(".obj-front:visible")
    .first()
    .evaluate(async (el) => {
      await Promise.allSettled(document.getAnimations().map((a) => a.finished));
      return Math.round(el.getBoundingClientRect().top + scrollY);
    });

/** A real finger on what is read, at `x` from its start and half its height. */
async function fingerOn(context: BrowserContext, page: Page, on: Locator) {
  const box = await on.boundingBox();
  if (!box) throw new Error("nothing to touch");
  const finger = await context.newCDPSession(page);
  const touch = (
    type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel",
    x?: number,
  ) =>
    finger.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        x === undefined ? [] : [{ x: box.x + x, y: box.y + box.height / 2 }],
    });
  return { box, touch };
}

const PLACES = {
  home: "/",
  activity: "/activity",
  plan: "/plan",
  accounts: "/accounts",
  upcoming: "/ahead",
  reports: "/reports",
};

test.use({ slips: "first" });

test.describe("a budget set up before this release", () => {
  test.use({ seed: exampleWorld });

  test("has no slip on any screen, whatever the visits", async ({ page }) => {
    for (const path of [...Object.values(PLACES), "/plan"]) {
      await page.goto(path);
      await expect(page.locator(".obj-front:visible").first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      for (const key of Object.keys(SAYS) as DiscoveryKey[])
        await expect(page.getByText(words(key)), `${path} ${key}`).toHaveCount(
          0,
        );
    }
    expect((await record(page)).shown ?? {}).toEqual({});
    // Its gestures are kept all the same: Découvrir reads them.
    await kept(page, "tried").toEqual(
      expect.arrayContaining(["upcoming", "reports"]),
    );
  });
});

test.describe("on its first day", () => {
  test.use({ seed: FIRST_DAY });

  test("Accueil: Noter opens Add; Plus tard puts it away for good, Annuler brings it back", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(front(page, "expense")).toContainText(
      "Note-la, tu l’as encore en tête.",
    );
    await expect
      .poll(async () => (await record(page)).shown)
      .toEqual({ expense: TODAY });
    await expectAccessible(page, "Home, the discovery slip");

    await does(page, "expense").click();
    await expect(page).toHaveURL(/\/add$/);
    await page.goBack();

    await front(page, "expense")
      .getByRole("button", { name: words("expense") })
      .click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "Plus tard" }).click();
    await expect(front(page, "expense")).toHaveCount(0);
    await kept(page, "away").toEqual(["expense"]);
    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(front(page, "expense")).toBeVisible();
    await kept(page, "away").toEqual([]);
  });

  test("Accueil: the first expense puts it away, wherever it is noted", async ({
    page,
  }) => {
    await page.goto("/");
    await does(page, "expense").click();
    const add = page.getByRole("dialog");
    await add.getByRole("textbox", { name: "Montant" }).fill("12,50");
    await add
      .getByRole("listbox", { name: "C’était quoi ?" })
      .getByRole("option", { name: /^Courses/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/$/);
    await expect(front(page, "expense")).toHaveCount(0);
  });
});

test.describe("with a bill to pay today", () => {
  test.use({ seed: NOTHING_NOTED });

  test("Accueil: the slip waits behind it, by name, and comes forward", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("[data-slip-front]:visible")).toContainText(
      "Électricité",
    );
    const behind = page
      .locator(".obj-slip-behind:visible")
      .filter({ hasText: words("expense") });
    await expect(behind).toHaveCount(1);
    // Drawn with its name: it was shown today.
    await expect
      .poll(async () => (await record(page)).shown)
      .toEqual({ expense: TODAY });
    // Its name is above the front one.
    await behind.click({ position: { x: 24, y: 10 } });
    await expect(front(page, "expense")).toBeVisible();
  });
});

test.describe("on a budget in its first days", () => {
  test.use({ seed: isNew() });

  test("Activité: a colour touched puts it away; Compris too", async ({
    page,
  }) => {
    await page.goto("/activity");
    await expect(front(page, "colour")).toContainText(
      "Touche la barre pour ne voir qu’elle.",
    );
    await expectAccessible(page, "Activité, the discovery slip");
    const before = await pocketTop(page);
    const colour = page
      .getByRole("group", { name: "Par ligne" })
      .getByRole("button")
      .first();
    await colour.click();
    await kept(page, "tried").toContain("colour");
    await page.getByRole("button", { name: "Tout afficher" }).click();
    await expect(colour).toHaveAttribute("aria-pressed", "false");
    await expect(front(page, "colour")).toHaveCount(0);
    expect(await pocketTop(page)).toBeLessThan(before - 60);
  });

  test("Activité: Compris puts it away, and the focus goes to the bar", async ({
    page,
  }) => {
    await page.goto("/activity");
    await does(page, "colour").focus();
    await page.keyboard.press("Enter");
    await expect(front(page, "colour")).toHaveCount(0);
    await kept(page, "away").toEqual(["colour"]);
    await expect(
      page
        .getByRole("group", { name: "Par ligne" })
        .getByRole("button")
        .first(),
    ).toBeFocused();
    await page.reload();
    await expect(page.locator(".obj-front:visible").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(front(page, "colour")).toHaveCount(0);
  });

  test("one new slip a day; a gesture made first keeps its own away", async ({
    page,
  }) => {
    await page.goto("/activity");
    await expect(front(page, "colour")).toBeVisible();
    await page.goto("/reports");
    const months = page.getByRole("slider", { name: "Mois" });
    await expect(months).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(front(page, "compare")).toHaveCount(0);
    await months.focus();
    await page.keyboard.press("ArrowLeft");
    await kept(page, "tried").toContain("compare");
    // Tomorrow, or any day after.
    await page.evaluate(() => {
      const now = JSON.parse(localStorage.getItem("pocket.discovery") ?? "{}");
      localStorage.setItem(
        "pocket.discovery",
        JSON.stringify({ ...now, shown: { colour: "2026-12-09" } }),
      );
    });
    await page.goto("/ahead");
    await expect(front(page, "project")).toBeVisible();
    await page.goto("/reports");
    await expect(months).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(front(page, "compare")).toHaveCount(0);
  });

  test("Rapports: a month read puts it away", async ({ page }) => {
    await page.goto("/reports");
    await expect(front(page, "compare")).toContainText(
      "Touche un mois pour le voir de près.",
    );
    await expectAccessible(page, "Rapports, the discovery slip");
    const months = page.getByRole("slider", { name: "Mois" });
    const box = await months.boundingBox();
    if (!box) throw new Error("no months");
    // Under the finger the pocket stays where it is.
    await page.mouse.move(box.x + box.width * 0.9, box.y + 60);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + 60, { steps: 6 });
    await expect(page).toHaveURL(/month=/);
    await expect(front(page, "compare")).toBeVisible();
    await page.mouse.up();
    await expect(front(page, "compare")).toHaveCount(0);
    await kept(page, "tried").toContain("compare");
  });

  test("À venir: Essayer opens the project, a price with its answer puts it away", async ({
    page,
  }) => {
    await page.goto("/ahead");
    await expect(front(page, "project")).toContainText(
      "Donne un prix, Pocket te dit quand.",
    );
    await expectAccessible(page, "À venir, the discovery slip");
    await does(page, "project").click();
    const sheet = page.getByRole("dialog", { name: "Prévoir un projet" });
    await expect(sheet).toBeVisible();
    await sheet.getByRole("textbox").first().fill("300");
    await kept(page, "tried").toContain("project");
    await expect(front(page, "project")).toHaveCount(0);
    // Closed without saving: the slip that opened it is gone, the focus isn't.
    await sheet.getByRole("button", { name: "Fermer" }).click();
    await page.getByRole("button", { name: "Abandonner", exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(
      page.locator(".obj-front:visible").getByRole("slider"),
    ).toBeFocused();
  });

  test("Plan: the second visit shows it, Voir opens a line, its amount for one month puts it away", async ({
    page,
  }) => {
    await page.goto("/plan");
    await expect.poll(async () => (await record(page)).plan).toBe(1);
    await page.waitForLoadState("networkidle");
    await expect(front(page, "month")).toHaveCount(0);
    await page.goto("/");
    await expect(page.locator(".obj-front:visible").first()).toBeVisible();
    await page.goto("/plan");
    await expect(front(page, "month")).toContainText(
      "Change un montant pour ce mois seulement.",
    );
    await expectAccessible(page, "Plan, the discovery slip");
    await does(page, "month").click();
    await expect(page).toHaveURL(/line=/);
    // In the pane beside the list, pressed again it asks for the amount.
    await does(page, "month").click();
    await expect(
      page.locator("form :is(input, select):focus").first(),
    ).toBeVisible();
    const amount = page.getByRole("textbox", { name: /^Montant/ }).first();
    await amount.fill("333");
    await page.getByText("Décembre seulement").click();
    await page
      .getByRole("button", { name: /^Enregistrer/ })
      .first()
      .click();
    await kept(page, "tried").toContain("month");
    await page.goto("/plan");
    await page.waitForLoadState("networkidle");
    await expect(front(page, "month")).toHaveCount(0);
  });

  test("the other gestures are kept where they happen", async ({ page }) => {
    await page.goto("/activity");
    await page
      .getByRole("searchbox")
      .or(page.getByRole("textbox", { name: /Rechercher/ }))
      .first()
      .fill("Courses");
    await kept(page, "tried").toContain("search");
    await page.goto("/subscriptions");
    await kept(page, "tried").toContain("subscriptions");
    await page.goto("/");
    await expect(page.locator(".obj-front:visible").first()).toBeVisible();
    await page.locator("[data-add-button]:visible").first().focus();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    const purchase = page.getByRole("dialog", { name: "Tester un achat" });
    await expect(purchase).toBeVisible();
    expect((await record(page)).tried ?? []).not.toContain("test");
    await purchase.getByRole("textbox").fill("40");
    await kept(page, "tried").toContain("test");
    await page.goto("/settings");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exporter en CSV" }).click();
    await download;
    await kept(page, "tried").toContain("export");
  });
});

test.describe("with savings alone", () => {
  test.use({ seed: SAVINGS_ONLY });

  test("Comptes: no curve to read, no slip about its days", async ({
    page,
  }) => {
    await page.goto("/accounts");
    await expect(
      page.locator(".obj-front:visible").getByText("Ajouter un compte"),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(front(page, "day")).toHaveCount(0);
    expect((await record(page)).shown ?? {}).not.toHaveProperty("day");
  });
});

test.describe("with nothing to transfer", () => {
  test.use({ seed: ALL_DONE });

  test("Comptes: with a mouse it says so; a day read puts it away, a pointer passing by doesn't", async ({
    page,
  }) => {
    await page.goto("/accounts");
    await expect(front(page, "day")).toContainText(
      "Passe la souris sur la courbe.",
    );
    const line = page.getByRole("slider").first();
    const box = await line.boundingBox();
    if (!box) throw new Error("no line");
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 40, y);
    await page.mouse.move(box.x + 60, y - 400);
    await page.waitForTimeout(300);
    expect((await record(page)).tried ?? []).not.toContain("day");
    await page.mouse.move(box.x + 40, y);
    await page.mouse.move(box.x + 90, y, { steps: 5 });
    await page.waitForTimeout(700);
    // The line doesn't move under the pointer that reads it.
    await expect(front(page, "day")).toBeVisible();
    await page.mouse.move(box.x + 60, y - 400);
    await expect(front(page, "day")).toHaveCount(0);
    await kept(page, "tried").toContain("day");
  });
});

test.describe("under a finger", () => {
  test.use({
    seed: ALL_DONE,
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });

  test("Comptes: it says the finger, and goes once the finger lifts", async ({
    page,
    context,
  }) => {
    await page.goto("/accounts");
    await expect(front(page, "day")).toContainText(
      "Fais glisser le doigt sur la courbe.",
    );
    const { touch } = await fingerOn(
      context,
      page,
      page.getByRole("slider").first(),
    );
    await touch("touchStart", 40);
    for (const x of [60, 90, 130, 170]) await touch("touchMove", x);
    await page.waitForTimeout(200);
    await expect(front(page, "day")).toBeVisible();
    await touch("touchEnd");
    await expect(front(page, "day")).toHaveCount(0);
    await kept(page, "tried").toContain("day");
  });

  for (const ends of ["touchEnd", "touchCancel"] as const)
    test(`Rapports: nothing moves under the finger that reads the months, until its ${ends}`, async ({
      page,
      context,
    }) => {
      await page.goto("/reports");
      await expect(front(page, "compare")).toBeVisible();
      await pocketTop(page);
      const months = page.getByRole("slider", { name: "Mois" });
      const { touch, box } = await fingerOn(context, page, months);
      await touch("touchStart", box.width * 0.9);
      for (const at of [0.8, 0.7, 0.6, 0.5])
        await touch("touchMove", box.width * at);
      await expect(page).toHaveURL(/month=/);
      // Longer than the slip takes to leave.
      await page.waitForTimeout(700);
      await expect(front(page, "compare")).toBeVisible();
      expect((await months.boundingBox())?.y).toBe(box.y);
      expect((await record(page)).tried ?? []).not.toContain("compare");
      await touch(ends);
      await expect(front(page, "compare")).toHaveCount(0);
      await kept(page, "tried").toContain("compare");
    });

  test("Rapports: a month tapped puts it away", async ({ page }) => {
    await page.goto("/reports");
    await expect(front(page, "compare")).toBeVisible();
    await page.getByRole("slider", { name: "Mois" }).tap();
    await expect(page).toHaveURL(/month=/);
    await expect(front(page, "compare")).toHaveCount(0);
    await kept(page, "tried").toContain("compare");
  });
});

test.describe("with savings and no pot", () => {
  test.use({ seed: NO_POT });

  test("Comptes: Créer opens a new pot, which puts it away", async ({
    page,
  }) => {
    await page.goto("/accounts");
    await expect(front(page, "pot")).toContainText(
      "Une poche met l’argent de côté.",
    );
    await expectAccessible(page, "Comptes, the discovery slip");
    await does(page, "pot").click();
    const form = page.getByRole("dialog", { name: "Créer une poche" });
    await form.getByRole("textbox", { name: "Nom" }).fill("Voyage");
    await form.getByRole("button", { name: "Enregistrer" }).click();
    await expect(form).toBeHidden();
    await expect(front(page, "pot")).toHaveCount(0);
    // The slip that opened it is gone, the focus isn't.
    await expect(
      page.locator(".obj-front:visible").locator("a:focus, button:focus"),
    ).toHaveCount(1);
  });
});

// ---- as locked ----

const PROTOTYPE = pathToFileURL(
  join(__dirname, "../../../docs/design/prototypes/decouverte/index.html"),
).href;

/** What the eye compares, read from the drawing. */
const look = (page: Page, parts: Record<string, string>) =>
  page.evaluate((parts) => {
    const read = (selector: string) => {
      const el = [...document.querySelectorAll<HTMLElement>(selector)].find(
        (e) => e.getClientRects().length > 0,
      );
      if (!el) throw new Error(`nothing drawn: ${selector}`);
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        size: s.fontSize,
        line: s.lineHeight,
        weight: s.fontWeight,
        colour: s.color,
        fill: s.backgroundColor,
        radius: s.borderTopLeftRadius,
        height: Math.round(r.height),
        opacity: s.opacity,
      };
    };
    return Object.fromEntries(
      Object.entries(parts).map(([name, selector]) => [name, read(selector)]),
    );
  }, parts);

for (const scheme of ["light", "dark"] as const) {
  test.describe(`before setup, ${scheme}`, () => {
    test.use({
      seed: {
        ...exampleWorld,
        settings: {
          ...exampleWorld.settings,
          setupDoneAt: null,
          setupStep: "accounts",
        },
      },
      colorScheme: scheme,
      viewport: { width: 390, height: 844 },
    });

    test("Accueil is one slip on a dry pocket, as the prototype draws it", async ({
      page,
      context,
    }) => {
      await page.goto("/");
      const start = page.getByRole("link", {
        name: "Reprendre les premiers pas",
      });
      await expect(start).toHaveText(/Reprendre/);
      await expect(page.getByText("Prépare ton premier mois")).toBeVisible();
      await expect(page.locator(".obj-front")).toHaveCount(1);
      await expect(page.locator('[data-figure="dry"] .sr-only')).toHaveText(
        /^0\s€$/,
      );
      await expectNoSidewaysScroll(page, "Home, before setup");
      await expectAccessible(page, `Home, before setup, ${scheme}`);

      const app = await look(page, {
        slip: ".obj-slip",
        title: ".obj-slip p:first-child",
        detail: ".obj-slip p:nth-child(2)",
        button: ".obj-slip a",
        label: ".obj-front h2",
        figure: '[data-figure="dry"] .obj-figure-text',
        unit: '[data-figure="dry"] .obj-figure-cents',
      });
      const drawing = await context.newPage();
      await drawing.goto(PROTOTYPE);
      await drawing.evaluate((scheme) => {
        document.documentElement.style.colorScheme = scheme;
        const [phone] = (
          window as unknown as {
            pocketTour: { home: (ready: boolean, later: boolean) => void }[];
          }
        ).pocketTour;
        phone?.home(false, true);
      }, scheme);
      const lock = await look(drawing, {
        slip: "#phone .slip",
        title: "#phone .slip b",
        detail: "#phone .slip .sub",
        button: "#phone .slip .btn",
        label: "#phone .front .lab",
        figure: "#phone .front .big",
        unit: "#phone .front .big small",
      });
      test.info().annotations.push({
        type: "measures",
        description: JSON.stringify({ app, lock }),
      });
      if (process.env.E2E_MEASURE)
        console.log(JSON.stringify({ scheme, app, lock }, null, 1));
      await drawing.close();
      // In the dark the app's white in the pocket is its token
      // (`on-brand`), a shade under the drawings', on every screen.
      for (const part of ["slip", "title", "detail", "button", "label"])
        for (const what of ["size", "weight", "colour", "fill"] as const)
          if (!(scheme === "dark" && part === "label" && what === "colour"))
            expect
              .soft(app[part]?.[what], `${part} ${what}`)
              .toBe(lock[part]?.[what]);
      expect.soft(app.slip?.height, "slip height").toBe(lock.slip?.height);
      expect
        .soft(app.button?.height, "button height")
        .toBe(lock.button?.height);
      expect.soft(app.figure?.opacity).toBe(lock.figure?.opacity);
      expect.soft(app.figure?.size).toBe(lock.figure?.size);
      expect.soft(app.unit?.size, "the €").toBe(lock.unit?.size);
      // Add steps aside, with the pills a resting mouse had opened.
      const pills = page.locator(".obj-second").first();
      await pills.evaluate((el) => (el as HTMLElement).showPopover());
      await expect(pills).toBeHidden();
    });
  });
}

// Screenshots, only with E2E_SHOTS=1.
const WIDTHS = [
  { name: "compact", width: 390, height: 844 },
  { name: "expanded", width: 1280, height: 900 },
];
test.describe("shots", () => {
  test.skip(!process.env.E2E_SHOTS, "E2E_SHOTS=1 takes them");
  for (const { seed, name, path, key } of [
    { seed: FIRST_DAY, name: "home", path: "/", key: "expense" },
    { seed: isNew(), name: "activity", path: "/activity", key: "colour" },
    { seed: isNew(), name: "plan", path: "/plan", key: "month" },
    { seed: NO_POT, name: "accounts-pot", path: "/accounts", key: "pot" },
    { seed: ALL_DONE, name: "accounts-day", path: "/accounts", key: "day" },
    { seed: isNew(), name: "ahead", path: "/ahead", key: "project" },
    { seed: isNew(), name: "reports", path: "/reports", key: "compare" },
    { seed: null, name: "before-setup", path: "/", key: null },
  ] as const)
    test.describe(name, () => {
      test.use({
        seed: seed ?? {
          ...exampleWorld,
          settings: { ...exampleWorld.settings, setupDoneAt: null },
        },
      });
      test(`shoots ${name}`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto(path);
        if (key === "month") {
          await expect.poll(async () => (await record(page)).plan).toBe(1);
          await page.reload();
        }
        await expect(
          key ? front(page, key) : page.getByText("Prépare ton premier mois"),
        ).toBeVisible();
        const dir = shotsDir("discovery");
        for (const { name: at, ...size } of WIDTHS)
          for (const colorScheme of ["light", "dark"] as const) {
            await page.setViewportSize(size);
            await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
            await page.screenshot({
              path: `${dir}/${name}-${at}-${colorScheme}.png`,
              animations: "disabled",
            });
          }
      });
    });
});
