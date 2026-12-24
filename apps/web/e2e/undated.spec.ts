// A purchase with no date (_Dépense sans date fixe_): planned from Plan and
// from Add for janvier, seen in À venir with no invented day, paid for less
// than planned, moved to the next month, and asked about before closing. On
// the example world, the clock pinned to Thursday 10 December 2026.
// Screenshots with E2E_SHOTS: 390 px light and dark, 1280 px.
import type { Locator, Page } from "@playwright/test";
import type { Id, Line, MonthKey } from "@pocket/shared";
import {
  exampleIds,
  exampleNovembreTransactions,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { forecastCents } from "./figures";
import {
  expect,
  expectAccessible,
  expectNoSidewaysScroll,
  shotsDir,
  test,
} from "./fixtures";

const NOV = "2026-11" as MonthKey;
const DEC = "2026-12" as MonthKey;
const courses = exampleWorld.lines.find(
  (l) => l.id === exampleIds.lines.courses,
) as Line;

const purchase = (n: number, name: string, month: MonthKey): Line => ({
  ...courses,
  id: `0193a5b2-7c00-7000-8000-00000000ab0${n}` as Id,
  name,
  icon: null,
  amount: 2500,
  frequency: "once",
  anchorMonth: month,
  startMonth: month,
  endMonth: null,
  rollover: false,
  undated: true,
  sortOrder: 90 + n,
});

test.use({
  seed: {
    ...exampleWorld,
    // Novembre is open again, with its own purchase left undone.
    closes: exampleWorld.closes.filter((c) => c.month !== NOV),
    transactions: [
      ...exampleWorld.transactions.filter(
        (t) => !exampleNovembreTransactions.some((n) => n.id === t.id),
      ),
      ...exampleNovembreTransactions,
    ],
    lines: [
      ...exampleWorld.lines,
      purchase(1, "Barbier", DEC),
      purchase(2, "Pressing", NOV),
    ],
  },
});

async function shoot(page: Page, name: string) {
  const dir = shotsDir("undated");
  if (!dir) return;
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [width, scheme] of [
    [390, "light"],
    [390, "dark"],
    [1280, "light"],
  ] as const) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${dir}/${name}-${width}-${scheme}.png` });
  }
  await page.emulateMedia({ colorScheme: "light", reducedMotion: null });
}

const snackbar = (page: Page, text: string | RegExp) =>
  page.getByRole("status").filter({ hasText: text }).last();

async function forecast(page: Page): Promise<number> {
  await page.goto("/");
  return forecastCents(page);
}

/** À venir's janvier ticket for the purchase: its month, never a day. */
async function expectTicket(page: Page, name: string) {
  await page.goto("/ahead");
  const ticket = page.getByRole("button", {
    name: new RegExp(`^en janvier ${name}`),
  });
  await ticket.scrollIntoViewIfNeeded();
  await expect(ticket).toContainText("en janvier");
  await expect(ticket).toContainText("25");
}

const amountField = (scope: Locator) =>
  scope.getByRole("textbox", { name: /^Montant/ });

test("Plan: Dépense sans date fixe, 25 €, en janvier, then in À venir", async ({
  app: page,
}) => {
  await page.goto("/plan");
  await page
    .getByRole("button", { name: "Ajouter une ligne au plan", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Dépense sans date fixe" }).click();
  await expect(
    page.getByRole("heading", { name: "Nouvelle dépense sans date fixe" }),
  ).toBeVisible();
  const editor = page.locator("[data-plan-detail]");
  await editor.getByLabel("Nom", { exact: true }).fill("Ostéo");
  await amountField(editor).fill("25");
  await expect(editor.getByLabel("Genre")).toHaveValue("undated");
  await expect(editor.getByLabel("Quand", { exact: true })).toHaveValue("once");
  await editor.getByLabel("Mois", { exact: true }).selectOption("2027-01");
  await expectAccessible(page, "Plan, a new purchase with no date");
  await shoot(page, "plan-editor");
  await editor.getByRole("button", { name: "Ajouter au plan" }).click();
  await expect(
    page.getByRole("heading", { name: "Nouvelle dépense sans date fixe" }),
  ).toBeHidden();
  await expectTicket(page, "Ostéo");
  await expectNoSidewaysScroll(page, "À venir");
  await shoot(page, "ahead");
});

for (const width of [390, 1280]) {
  test(`Add at ${width}: not bought yet, planned for janvier with what was typed`, async ({
    app: page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    const before = await forecast(page);
    await page
      .getByRole("link", { name: "Ajouter une dépense" })
      .filter({ visible: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Nouvelle dépense",
      exact: true,
    });
    await expect(amountField(dialog)).toBeFocused();
    await page.keyboard.type("25");
    if (width === 390)
      await dialog.getByRole("button", { name: "Suivant" }).click();
    await dialog
      .getByRole("combobox", { name: "C’était quoi ?" })
      .fill(`Kiné ${width}`);
    if (width === 390) {
      await dialog.getByRole("button", { name: /^Date : / }).click();
      await shoot(page, "add-date");
      await page.setViewportSize({ width, height: 844 });
      await page
        .getByRole("button", { name: "Pas encore acheté, à prévoir…" })
        .click();
    } else
      await dialog
        .getByLabel("Date", { exact: true })
        .selectOption({ label: "Pas encore acheté, à prévoir…" });
    const line = page.getByRole("dialog", {
      name: "Nouvelle dépense sans date fixe",
    });
    await expect(line.getByLabel("Nom", { exact: true })).toHaveValue(
      `Kiné ${width}`,
    );
    await expect(amountField(line)).toHaveValue(/^25/);
    await expect(line.getByLabel("Genre")).toHaveValue("undated");
    if (width === 390) await shoot(page, "add-plan");
    await page.setViewportSize({ width, height: 844 });
    await line.getByRole("button", { name: "Ajouter au plan" }).click();
    await expect(line).toBeHidden();
    await expect(dialog).toBeHidden();
    await expectTicket(page, `Kiné ${width}`);
    // Nothing was spent, and décembre owes nothing for it.
    expect(await forecast(page)).toBe(before);
  });
}

test("Déplacer en janvier gives décembre its 25 € back, Annuler takes them again", async ({
  app: page,
}) => {
  const before = await forecast(page);
  const bar = page
    .getByRole("region", { name: "Dépenses au fil du mois" })
    .getByRole("button", { name: /^Barbier, pas encore fait/ });
  await bar.click();
  await shoot(page, "home-open");
  await page.getByRole("button", { name: "Déplacer en janvier" }).click();
  await expect(snackbar(page, "Déplacé en janvier")).toBeVisible();
  await expect.poll(() => forecastCents(page)).toBe(before + 2500);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect.poll(() => forecastCents(page)).toBe(before);
});

test("Noter l’achat: 22 € paid puts 3 € back", async ({ app: page }) => {
  const before = await forecast(page);
  await page
    .getByRole("region", { name: "Dépenses au fil du mois" })
    .getByRole("button", { name: /^Barbier, pas encore fait/ })
    .click();
  await page.getByRole("button", { name: "Noter l’achat" }).click();
  await expect(page).toHaveURL(/\/add\?line=/);
  const dialog = page.getByRole("dialog", {
    name: "Nouvelle dépense",
    exact: true,
  });
  await shoot(page, "add-note");
  await amountField(dialog).fill("22");
  await dialog
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(snackbar(page, /Barbier.*c’est fait/)).toBeVisible();
  expect(await forecast(page)).toBe(before + 300);
  await expect(
    page.getByRole("button", { name: /^Barbier, fait, 22 euros/ }),
  ).toBeVisible();
  await shoot(page, "home-done");
});

test("Clôture asks before closing: moved, it is in décembre", async ({
  app: page,
}) => {
  await page.goto("/close/2026-11");
  const front = page.locator(".cl-pk [data-slip-front]");
  await expect(front).toBeVisible();
  const title = front.getByRole("heading", { level: 2 });
  // The bills first, if any is still to confirm.
  if (!/Pressing/.test((await title.textContent()) ?? "")) {
    await front
      .getByRole("button", { name: /^Valider/ })
      .first()
      .click();
  }
  await expect(title).toHaveText("Pressing");
  await expect(front).toContainText("25 € prévus, pas encore fait");
  await expectAccessible(page, "Close, a purchase not made");
  await shoot(page, "close");
  await front.getByRole("button", { name: "Déplacer en décembre" }).click();
  await expect(snackbar(page, "Déplacé en décembre")).toBeVisible();
  await expect(title).not.toHaveText("Pressing");
  await page.goto("/plan?month=2026-12");
  await expect(
    page.getByRole("option", { name: /^Pressing, .*sans date fixe/ }),
  ).toBeVisible();
  await shoot(page, "plan");
});
