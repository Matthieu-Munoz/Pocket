// Rapports to its lock (docs/design/prototypes/rapports; screens/reports.md)
// on the example world, the clock pinned to Thursday 10 December 2026, with
// the lock's own purchases outside the plan in juillet to novembre (they
// are the prototype's invention: the closed months' figures are their
// stored closes, so the purchases add names and nothing to the sums). The
// pocket and the bars to the cent of the lock, reading a month
// (reports.chart.select-a-month), the bars that ease to it
// (reports.month.change-the-breakdown-month), a bar opened in place
// (reports.detail.choose-a-group-bar-or-hors-plan), _Prévoir_ and its
// _Annuler_, reduced motion, axe and the screenshots.
//
// Checked against the lock's world (rapports/checks/behaviour.mjs, D15):
// the pocket, the bars, the foot and the month lists match it to the cent.
// What wasn't planned differs by one purchase on purpose: the example
// world's 12 € with no name, added after novembre's close, is a purchase
// outside the plan like the others, so it counts among _Achats ponctuels_
// (16 en 5 mois, 441 €, _Prévoir 450 €_) and in _Pas prévu en novembre_
// (3 autres). The lock's prototype lists it only as _Dont 12 € ajoutés
// après la clôture_, which says it is one of them. The lock's own 15,
// 439 € and 440 € are pinned on its purchases alone in
// ui/reports/reports-view.test.ts.

import type { Locator, Page } from "@playwright/test";
import type { Transaction } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectAccessible,
  expectNoSidewaysScroll,
  shotsDir,
  skipShots,
  synced,
  test,
} from "./store-world";

test.describe.configure({ mode: "serial" });

/** The lock's purchases outside the plan, juillet to novembre (rapports/app.js). */
const BOUGHT: [string, [string, number][]][] = [
  [
    "2026-07-10",
    [
      ["Réparation de la voiture", 19972],
      ["Concert", 13800],
      ["Valise", 8990],
      ["Pharmacie", 1840],
      ["Pressing", 1650],
      ["Parking", 900],
    ],
  ],
  [
    "2026-08-10",
    [
      ["Tente", 15900],
      ["Chaussures", 13575],
      ["Location de vélos", 6200],
      ["Pharmacie", 2310],
      ["Parking", 1450],
    ],
  ],
  [
    "2026-09-10",
    [
      ["Lave-linge", 42900],
      ["Manteau", 13990],
      ["Fournitures", 5175],
      ["Pharmacie", 3120],
      ["Pressing", 1850],
      ["Parking", 1000],
    ],
  ],
  [
    "2026-10-10",
    [
      ["Entretien de la chaudière", 13400],
      ["Dentiste", 12000],
      ["Livres", 5195],
      ["Pharmacie", 1990],
      ["Pressing", 1700],
      ["Parking", 850],
    ],
  ],
  [
    "2026-11-10",
    [
      ["Lunettes", 26400],
      ["Plombier", 12765],
      ["Réparation du vélo", 8990],
      ["Pressing", 1850],
      ["Parking", 1200],
      ["Pharmacie", 1200],
    ],
  ],
];

const template = exampleWorld.transactions.find(
  (t) =>
    t.type === "expense" &&
    t.lineId === null &&
    t.paidFromPotId === null &&
    t.source === "manual",
) as Transaction;

let n = 0;
const bought: Transaction[] = BOUGHT.flatMap(([date, items]) =>
  items.map(([name, amount]) => {
    n += 1;
    const at = `${date}T18:00:00.000Z` as Transaction["createdAt"];
    return {
      ...template,
      id: `01939a00-0000-7000-8000-${(0xe000 + n).toString(16).padStart(12, "0")}` as Transaction["id"],
      name,
      amount,
      date: date as Transaction["date"],
      tags: [],
      description: null,
      countsFor: null,
      clientOpId: null,
      createdAt: at,
      updatedAt: at,
    };
  }),
);

test.use({
  storeWorld: {
    ...exampleWorld,
    transactions: [...exampleWorld.transactions, ...bought],
  },
});

async function settle(page: Page) {
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

/** The screen at the lock's widths, light and dark, and at 200 % zoom. */
async function shoot(page: Page, name: string) {
  const dir = shotsDir("x-web-reports");
  // No shots: leave the test at its own size (a phone test checks the dock
  // after its shot, so it must stay a phone).
  if (!dir) return skipShots(page);
  const size = page.viewportSize() ?? { width: 1440, height: 900 };
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [width, height] of [
    [195, 422],
    [320, 640],
    [360, 780],
    [390, 844],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const scheme of ["light", "dark"] as const) {
      if (width === 195 && scheme === "dark") continue;
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.screenshot({
        path: `${dir}/${name}-${width === 195 ? "zoom200" : width}-${scheme}.png`,
        fullPage: true,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light", reducedMotion: null });
  await page.setViewportSize(size);
}

const main = (page: Page) => page.locator("main");
const reader = (page: Page) => main(page).getByRole("slider", { name: "Mois" });
const where = (page: Page) =>
  main(page).getByRole("region", { name: /^Où sont passés tes/ });
const bar = (page: Page, name: RegExp) =>
  where(page).getByRole("button", { name });
const plain = (s: string) => s.replace(/[  ]/g, " ");
/** The text, its narrow and no-break spaces as plain ones, comes to hold `words`. */
async function says(l: Locator, words: string) {
  // biome-ignore lint/performance/useDomNodeTextContent: what shows, not what a closed panel holds
  await expect.poll(async () => plain(await l.innerText())).toContain(words);
}
async function text(l: Locator) {
  // biome-ignore lint/performance/useDomNodeTextContent: what shows
  return plain((await l.innerText()).trim());
}

/** Taps the column of month `i` (of `count`) in the reader. */
async function tapColumn(page: Page, i: number, count = 6) {
  const box = await reader(page).boundingBox();
  if (!box) throw new Error("no reader");
  await page.mouse.click(
    box.x + (box.width * (i + 0.5)) / count,
    box.y + box.height / 3,
  );
}

async function open(page: Page, url = "/reports") {
  await page.goto(url);
  await expect(reader(page)).toBeVisible();
  await synced(page);
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
});

test("all the closed months, to the cent of the lock", async ({ page }) => {
  await open(page);
  await expect(
    page.getByRole("heading", { level: 1, name: "Rapports" }),
  ).toBeVisible();
  const pocket = main(page).locator(".obj-front");
  await expect(pocket).toContainText("Épargné de juillet à novembre");
  expect(await text(pocket.locator(".obj-total .sr-only"))).toBe("2 209,08 €");
  await says(pocket, "442 € par mois, 17 % de tes revenus");
  await says(pocket, "dont 592,40 € de restes du mois");
  await expect(reader(page)).toHaveAttribute(
    "aria-valuetext",
    /^tous les mois clôturés, 2\s209,08\s€ épargnés$/,
  );
  // No × while all the months are read.
  await expect(
    pocket.getByRole("button", { name: "Revenir à tous les mois" }),
  ).toHaveCount(0);

  // The four bars, largest average first; Au fil du mois open on a computer.
  const bars = where(page).getByRole("button", { expanded: undefined });
  const names = (
    await where(page)
      .locator("button[aria-expanded]")
      .evaluateAll((els) =>
        els.map((e) => e.querySelector(".sr-only")?.textContent ?? ""),
      )
  ).map(plain);
  expect(names).toEqual([
    "À date fixe, 1 189 € par mois",
    "Hors plan, 484 € par mois",
    "Au fil du mois, 461 € par mois",
    "Épargné, 442 € par mois",
  ]);
  await expect(bars.first()).toBeVisible();
  await expect(bar(page, /^Au fil du mois/)).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await says(where(page), "Courses");
  await says(where(page), "sur 153 €");
  await says(
    where(page),
    "2 135 € dépensés par mois, 18 € gardés pour décembre.",
  );

  // Ce qui n’était pas prévu: the margin's share, then what comes back.
  const unplanned = main(page).getByRole("region", {
    name: "Ce qui n’était pas prévu",
  });
  await says(unplanned, "82 % de ta marge y passe.");
  const habits = unplanned.locator("button[aria-expanded]");
  expect(
    (await habits.allInnerTexts()).map((t) =>
      plain(t).replace(/\s+/g, " ").trim(),
    ),
  ).toEqual([
    // The lock's 15, and novembre's 12 € with no name added after its
    // close (see the top of this file).
    "Achats ponctuels 16 en 5 mois 441 €",
    "Pharmacie 5 mois sur 5 21 €",
    "Pressing 4 mois sur 5 14 €",
    "Parking 5 mois sur 5 11 €",
  ]);

  // Desktop: the pocket and what wasn't planned on the left, the bars on the right.
  const left = await unplanned.boundingBox();
  const right = await where(page).boundingBox();
  expect(left && right && left.x < right.x).toBe(true);

  await expectAccessible(page, "Rapports");
  for (const width of [320, 360, 390]) {
    await expectNoSidewaysScroll(page, `Rapports at ${width}`, width);
  }
  await shoot(page, "reports");
});

test("reading a month: tap, keys, ×, Escape and the same month again", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const pocket = main(page).locator(".obj-front");

  await tapColumn(page, 3);
  await expect(page).toHaveURL(/[?&]month=2026-10/);
  await expect(pocket).toContainText("Épargné en octobre");
  await says(pocket, "22 % de tes revenus, ton meilleur mois");
  await says(pocket, "dont 231 € de reste du mois");
  await expect(reader(page)).toHaveAttribute(
    "aria-valuetext",
    /^octobre, 560,17\s€ épargnés$/,
  );
  // The bars keep their order, to the cent, _d’habitude_ beside the far ones.
  const names = (
    await where(page)
      .locator("button[aria-expanded]")
      .evaluateAll((els) =>
        els.map((e) => e.querySelector(".sr-only")?.textContent ?? ""),
      )
  ).map(plain);
  expect(names).toEqual([
    "À date fixe, 1 188,48 €",
    "Hors plan, 351,35 €, d’habitude 484 €",
    "Au fil du mois, 480 €",
    "Épargné, 560,17 €, d’habitude 442 €",
  ]);
  await says(where(page), "2 019,83 € dépensés.");
  const month = main(page).getByRole("region", {
    name: "Pas prévu en octobre",
  });
  expect(
    (await month.getByRole("listitem").allInnerTexts()).map((t) =>
      plain(t).replace(/\s+/g, " ").trim(),
    ),
  ).toEqual([
    "Entretien de la chaudière 134 €",
    "Dentiste 120 €",
    "Livres 51,95 €",
    "Pharmacie 19,90 €",
    "2 autres 25,50 €",
  ]);
  await expectAccessible(page, "Rapports, octobre");
  await shoot(page, "reports-october");

  // The keys: → reads novembre, then past the last comes back to all.
  await reader(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/[?&]month=2026-11/);
  await expect(pocket).toContainText("Épargné en novembre");
  // Novembre's 12 € came after its close: one of the month's purchases.
  await says(main(page), "Dont 12 € ajoutés après la clôture.");
  expect(
    (
      await main(page)
        .getByRole("region", { name: "Pas prévu en novembre" })
        .getByRole("listitem")
        .allInnerTexts()
    ).map((t) => plain(t).replace(/\s+/g, " ").trim()),
  ).toEqual([
    "Lunettes 264 €",
    "Plombier 127,65 €",
    "Réparation du vélo 89,90 €",
    "Pressing 18,50 €",
    "3 autres 36 €",
  ]);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(pocket).toContainText("Épargné de juillet à novembre");
  await expect(page).not.toHaveURL(/month=/);
  // ← from all reads the last month; Home the first; End all of them.
  await page.keyboard.press("ArrowLeft");
  await expect(pocket).toContainText("Épargné en décembre");
  await says(pocket, "En cours, 300 € prévus");
  await says(where(page), "1 290,70 € dépensés jusqu’ici.");
  await page.keyboard.press("Home");
  await expect(pocket).toContainText("Épargné en juillet");
  await page.keyboard.press("End");
  await expect(pocket).toContainText("Épargné de juillet à novembre");

  // ×: back to all, the focus on the columns.
  await tapColumn(page, 1);
  await expect(pocket).toContainText("Épargné en août");
  await pocket.getByRole("button", { name: "Revenir à tous les mois" }).click();
  await expect(pocket).toContainText("Épargné de juillet à novembre");
  await expect(reader(page)).toBeFocused();
  // Escape, from anywhere on the page.
  await tapColumn(page, 2);
  await expect(pocket).toContainText("Épargné en septembre");
  await says(where(page), "188 € venaient d’août.");
  await page.locator("body").press("Escape");
  await expect(pocket).toContainText("Épargné de juillet à novembre");
  // The same month tapped again.
  await tapColumn(page, 4);
  await expect(pocket).toContainText("Épargné en novembre");
  await tapColumn(page, 4);
  await expect(pocket).toContainText("Épargné de juillet à novembre");

  // A drag across the columns reads the month under the finger.
  const box = await reader(page).boundingBox();
  if (!box) throw new Error("no reader");
  const y = box.y + box.height / 3;
  await page.mouse.move(box.x + box.width * 0.05, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.4, y, { steps: 5 });
  await page.mouse.move(box.x + box.width * 0.6, y, { steps: 5 });
  await page.mouse.up();
  await expect(pocket).toContainText("Épargné en octobre");

  // A month read from the URL.
  await open(page, "/reports?month=2026-09");
  await expect(pocket).toContainText("Épargné en septembre");
});

test("a bar opens in place, one at a time; the way back to Plan on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  // Nothing opens by itself on a phone.
  await expect(where(page).locator('[aria-expanded="true"]')).toHaveCount(0);
  await bar(page, /^Hors plan/).click();
  await expect(bar(page, /^Hors plan/)).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(bar(page, /^Hors plan/)).toBeFocused();
  const link = where(page).getByRole("link", { name: "Voir les opérations" });
  await expect(link.first()).toBeVisible();
  await bar(page, /^Épargné/).click();
  await expect(bar(page, /^Hors plan/)).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await says(where(page), "Restes du mois");
  await expectAccessible(page, "Rapports, Épargné open");
  await shoot(page, "reports-saved-open");

  // The dock keeps Plan; the arrow goes back to it.
  await expect(
    page.getByRole("navigation").getByRole("link", { name: "Plan" }),
  ).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "Retour au plan", exact: true }).click();
  await expect(page).toHaveURL(/\/plan$/);
});

test("Voir les opérations keeps the bar and limits the month only when read", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const month of [null, "2026-10"]) {
    await open(page, month ? `/reports?month=${month}` : "/reports");
    await bar(page, /^Hors plan/).click();
    await where(page)
      .getByRole("link", {
        name: month ? "Voir octobre dans Activité" : "Voir les opérations",
      })
      .click();
    await expect(page).toHaveURL(/\/activity[?#]/);
    const list = page.getByRole("region", { name: "Liste" });
    await expect(list).toContainText("Dentiste");
    if (month) {
      await expect(list).not.toContainText("Lunettes");
      await expect(list).not.toContainText("Lave-linge");
    } else {
      await expect(list).toContainText("Lunettes");
      await expect(list).toContainText("Lave-linge");
    }
    await expect(list).not.toContainText("Loyer");
  }
});

test("an open bar's rows, a purchase and what came late lead to their operations", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await main(page)
    .getByRole("button", { name: /^Au fil du mois/ })
    .click();
  await main(page)
    .getByRole("link", { name: /^Courses/ })
    .click();
  await expect(page).toHaveURL(/\/activity#line=[^&]+$/);
  await page.goBack();
  // The bar is still open on the way back.
  await expect(
    main(page).getByRole("link", { name: /^Courses/ }),
  ).toBeVisible();

  await page.goto("/reports?month=2026-10");
  const october = main(page).getByRole("region", {
    name: "Pas prévu en octobre",
  });
  await october.getByRole("link", { name: /^2 autres/ }).click();
  await expect(page).toHaveURL(/month=2026-10&period=counted&unplanned=1$/);
  await page.goBack();
  await october.getByRole("link", { name: /^Dentiste/ }).click();
  await expect(page).toHaveURL(/month=2026-10#tx=/);
  await expect(
    page.getByRole("region", { name: "Détail" }).getByRole("heading"),
  ).toHaveText("Dentiste");

  await page.goto("/reports?month=2026-11");
  await main(page)
    .getByRole("link", { name: /ajoutés après la clôture/ })
    .click();
  await expect(page).toHaveURL(/month=2026-11&afterClose=1$/);
});

test.describe("a Pocket of its own", () => {
  // The line it saves stays: the tests around it share the file's.
  test.use({ pocket: "test" });
  test("Prévoir's figure is typed, to the cent; its line then opens (HZ-42, 44)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    const unplanned = main(page).getByRole("region", {
      name: "Ce qui n’était pas prévu",
    });
    await unplanned.getByRole("button", { name: /^Achats ponctuels/ }).click();
    const sheet = page.getByRole("dialog", { name: "Prévoir les imprévus" });
    const field = sheet.getByRole("textbox");
    const typed = async () => {
      await unplanned
        .getByRole("button", { name: /^Prévoir 450\s€ par mois$/ })
        .click();
      await sheet
        .getByRole("button", { name: /^Par mois, dès janvier/ })
        .click();
      await expect(field).toBeFocused();
      // The first key replaces the amount offered.
      await page.keyboard.type("437");
      await expect(field).toHaveValue("437");
    };
    await typed();
    await says(sheet, "Ta marge prévue passe de 582,35 € à 145,35 €.");
    await expectAccessible(page, "Rapports, Prévoir typed");
    await shoot(page, "reports-prevoir-typed");
    // A window that changes size past 600 px closes a sheet: open it again.
    if (!(await sheet.isVisible())) await typed();

    // Leaving a typed figure asks first, each way.
    const question = page.getByRole("alertdialog", {
      name: /^Abandonner les modifications/,
    });
    for (const leave of [
      () => page.keyboard.press("Escape"),
      () => page.mouse.click(195, 20),
      () => sheet.getByRole("button", { name: "Fermer" }).click(),
    ]) {
      await leave();
      await expect(question).toBeVisible();
      await question
        .getByRole("button", { name: "Continuer l’édition" })
        .click();
      await expect(question).toBeHidden();
      await expect(field).toHaveValue("437");
    }
    await sheet.getByRole("button", { name: "Fermer" }).click();
    await question.getByRole("button", { name: "Abandonner" }).click();
    await expect(sheet).toBeHidden();

    await typed();
    await sheet.getByRole("button", { name: "Plus", exact: true }).click();
    await expect(field).toHaveValue("447");
    await sheet.getByRole("button", { name: "Ajouter au plan" }).click();
    await expect(sheet).toBeHidden();
    await expect(question).toBeHidden();
    const snack = page.getByRole("status").filter({ hasText: /447/ });
    await expect(snack).toBeVisible();
    await unplanned.getByRole("link", { name: /dès janvier/ }).click();
    await expect(page).toHaveURL(/\/plan\?month=2027-01#line=/);
  });
});

test("Prévoir: why a figure is refused keeps clear of the sentence under it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const unplanned = main(page).getByRole("region", {
    name: "Ce qui n’était pas prévu",
  });
  await unplanned.getByRole("button", { name: /^Achats ponctuels/ }).click();
  await unplanned
    .getByRole("button", { name: /^Prévoir 450\s€ par mois$/ })
    .click();
  const sheet = page.getByRole("dialog", { name: "Prévoir les imprévus" });
  await sheet.getByRole("button", { name: /^Par mois, dès janvier/ }).click();
  const field = sheet.getByRole("textbox");
  await field.fill("");
  await field.pressSequentially("5,123");
  const why = sheet.getByRole("alert").filter({ hasText: "Deux chiffres" });
  await expect(why).toBeVisible();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const [message, sentence] = [
      await why.boundingBox(),
      await sheet.getByText("Ta marge prévue passe de").first().boundingBox(),
    ];
    if (!message || !sentence) throw Error("not drawn");
    expect(message.y + message.height).toBeLessThanOrEqual(sentence.y);
    expect(message.x + message.width).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await shoot(page, "reports-prevoir-refused");
});

test("Prévoir the one-offs: the margin it leaves, then Annuler", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const unplanned = main(page).getByRole("region", {
    name: "Ce qui n’était pas prévu",
  });
  const oneOffs = unplanned.getByRole("button", { name: /^Achats ponctuels/ });
  await oneOffs.click();
  const panel = page.locator(
    `[id="${await oneOffs.getAttribute("aria-controls")}"]`,
  );
  expect(
    (await panel.getByRole("listitem").allInnerTexts())
      .slice(0, 2)
      .map((t) => plain(t).replace(/\s+/g, " ").trim()),
  ).toEqual(["Lave-linge septembre 429 €", "Lunettes novembre 264 €"]);
  await unplanned
    .getByRole("button", { name: /^Prévoir 450\s€ par mois$/ })
    .click();
  const sheet = page.getByRole("dialog", { name: "Prévoir les imprévus" });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("Par mois, dès janvier");
  await says(sheet, "Ta marge prévue passe de 582,35 € à 132,35 €.");
  await sheet.getByRole("button", { name: "Plus", exact: true }).click();
  await says(sheet, "460 €");
  await sheet.getByRole("button", { name: "Moins", exact: true }).click();
  await says(sheet, "132,35 €");
  // The pointer remains over Moins. Its hint must leave the result readable.
  const hint = sheet
    .getByRole("button", { name: "Moins" })
    .locator("[data-tooltip]");
  await expect(hint).toHaveCSS("opacity", "1");
  // The dialog header is outside the scrolling body. A hint placed above
  // the first row can have the right coordinates but be clipped by it.
  expect(
    await hint.evaluate((el) => {
      const r = el.getBoundingClientRect();
      for (
        let parent = el.parentElement;
        parent;
        parent = parent.parentElement
      ) {
        if (getComputedStyle(parent).overflowY === "visible") continue;
        const bounds = parent.getBoundingClientRect();
        if (
          r.top < bounds.top ||
          r.bottom > bounds.bottom ||
          r.left < bounds.left ||
          r.right > bounds.right
        )
          return false;
      }
      return true;
    }),
  ).toBe(true);
  const target = sheet.locator("p b").filter({ hasText: /132,35/ });
  await expect(target).toBeVisible();
  expect(
    await hint.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const amount = el
        .closest('[role="dialog"],dialog')
        ?.querySelector("p b")
        ?.getBoundingClientRect();
      if (!amount) throw Error("No projected margin");
      return (
        r.left < amount.right &&
        r.right > amount.left &&
        r.top < amount.bottom &&
        r.bottom > amount.top
      );
    }),
  ).toBe(false);
  await expectAccessible(page, "Rapports, Prévoir");
  await shoot(page, "reports-prevoir");
  // A window that changes size past 600 px closes a sheet: open it again.
  if (!(await sheet.isVisible()))
    await unplanned
      .getByRole("button", { name: /^Prévoir 450\s€ par mois$/ })
      .click();
  await sheet.getByRole("button", { name: "Plus tard" }).click();
  await expect(sheet).toBeHidden();
  await unplanned
    .getByRole("button", { name: /^Prévoir 450\s€ par mois$/ })
    .click();
  await says(sheet, "Ta marge prévue passe de 582,35 € à 132,35 €.");
  await sheet.getByRole("button", { name: "Ajouter au plan" }).click();
  await expect(sheet).toBeHidden();
  const snack = page
    .getByRole("status")
    .filter({ hasText: /Imprévus, 450\s€ par mois dès janvier/ });
  await expect(snack).toBeVisible();
  await says(unplanned, "450 € par mois dans ton plan dès janvier.");
  await snack.getByRole("button", { name: "Annuler" }).click();
  await expect(
    unplanned.getByRole("button", { name: /^Prévoir 450\s€ par mois$/ }),
  ).toBeVisible();
});

for (const reduced of [false, true])
  test(`the bars ease to the month read, reduced motion ${reduced}`, async ({
    page,
  }) => {
    await page.emulateMedia({
      reducedMotion: reduced ? "reduce" : "no-preference",
      colorScheme: reduced ? "dark" : "light",
    });
    await open(page);
    // Opening: at rest, nothing grows.
    expect(
      await page.evaluate(
        () =>
          document
            .getAnimations()
            .filter((a) =>
              (a.effect as KeyframeEffect | null)?.target?.matches(
                "[data-level]",
              ),
            ).length,
      ),
    ).toBe(0);
    const level = where(page).locator('[data-level="unplanned"]');
    const before = await level.evaluate((e) => e.getBoundingClientRect().width);
    await tapColumn(page, 3);
    // Right after the tap: an eased length (450 ms), or the final one at once.
    const moving = await level.evaluate((e) => ({
      duration: getComputedStyle(e).transitionDuration,
      running: e.getAnimations().length,
      width: e.getBoundingClientRect().width,
    }));
    if (reduced) {
      expect(moving.running).toBe(0);
    } else {
      expect(moving.duration).toContain("0.45s");
      expect(moving.running).toBeGreaterThan(0);
    }
    await expect
      .poll(() => level.evaluate((e) => e.getAnimations().length))
      .toBe(0);
    const after = await level.evaluate((e) => e.getBoundingClientRect().width);
    expect(after).toBeLessThan(before);
    // The amount changed at once.
    await expect(bar(page, /^Hors plan/)).toHaveAccessibleName(/351,35/);
  });
