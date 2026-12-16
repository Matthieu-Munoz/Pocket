// Data changing in place (06-motion § Other changes, P21): what another
// device changed cross-fades where it stands, rows and amounts, and nothing
// moves; an amount the person changed moves and is highlighted for the
// length of the motion; under reduced motion nothing moves at all.
import type { Page } from "@playwright/test";
import type { Id, IsoDate } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { expect, expectAccessible, test } from "./fixtures";
import { runOnRelay } from "./store";

test.use({ seed: exampleWorld });

const TODAY = "2026-12-10" as IsoDate;
const EXPENSE = "0000e2e9-0000-4000-8000-0000000000c1" as Id;

type Seen = { name: string; text: string };

/** Every animation from now on: its name (a row's fade by its id), and the text it plays on. */
async function watch(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { seen: Seen[]; patched?: boolean };
    type Seen = { name: string; text: string };
    w.seen = [];
    if (w.patched) return;
    w.patched = true;
    const note = (name: string, el: Element) =>
      w.seen.push({
        name,
        text: (el.textContent ?? "").replace(/[  ]/g, " "),
      });
    document.addEventListener("animationstart", (e) =>
      note(e.animationName, e.target as Element),
    );
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const id = typeof options === "object" ? options?.id : undefined;
      note(id ?? "animate", this);
      return animate.call(this, frames, options);
    };
  });
  return () =>
    page.evaluate(() => (window as unknown as { seen: Seen[] }).seen);
}

/** Another device's change, pulled by this tab's next sync. */
async function elsewhere(
  page: Page,
  pocketId: string,
  command: Parameters<typeof runOnRelay>[1],
) {
  await runOnRelay(pocketId, command, TODAY);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
}

const expense = (amount: number) =>
  ({
    type: "transaction.upsert",
    id: EXPENSE,
    body: {
      type: "expense",
      amount,
      date: TODAY,
      accountId: exampleIds.accounts.compteCourant,
      description: "Imprévu",
    },
  }) as never;

const names = (seen: Seen[]) => new Set(seen.map((s) => s.name));
const on = (seen: Seen[], name: string) =>
  seen.filter((s) => s.name === name).map((s) => s.text);

/** Nothing of these moves anything, nor lights an amount. */
function expectQuiet(seen: Seen[]) {
  expect(names(seen)).not.toContain("pocket-amount-move");
  expect(names(seen)).not.toContain("pocket-amount-lit");
  expect(names(seen)).not.toContain("pocket-rise");
}

test("Activité: a sync's rows and amounts cross-fade where they stand", async ({
  page,
  account,
}) => {
  await page.goto("/activity");
  const row = page.getByRole("option", { name: /Imprévu/ });
  await expect(page.getByRole("option").first()).toBeVisible();
  await page.waitForTimeout(800);

  // Added: the row fades in, the day's total cross-fades.
  let seen = await watch(page);
  await elsewhere(page, account.pocketId, expense(1000));
  await expect(row).toBeVisible();
  await expect
    .poll(async () => on(await seen(), "row-in").join())
    .toContain("Imprévu");
  expect(on(await seen(), "row-in")).toHaveLength(1);
  await expect
    .poll(async () => on(await seen(), "pocket-fade-out").length)
    .toBeGreaterThan(0);
  expectQuiet(await seen());

  // Another amount: it cross-fades in its row, which stays.
  seen = await watch(page);
  await elsewhere(page, account.pocketId, expense(1250));
  await expect(row).toContainText("12,50");
  await expect
    .poll(async () => on(await seen(), "pocket-fade-out"))
    .toContain("10,00 €");
  expect(on(await seen(), "row-in")).toEqual([]);
  expectQuiet(await seen());
  await expect(page.locator("[data-crossfade]")).toHaveCount(0);

  // Removed: it fades out where it stood, then nothing of it is left.
  seen = await watch(page);
  await elsewhere(page, account.pocketId, {
    type: "transaction.delete",
    id: EXPENSE,
  } as never);
  await expect(row).toHaveCount(0);
  await expect
    .poll(async () => on(await seen(), "row-out").join())
    .toContain("Imprévu");
  expectQuiet(await seen());
  await expect(page.locator("[data-row-out]")).toHaveCount(0);
  await expectAccessible(page, "Activity, after another device's changes");
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`Activité: an amount the person changed is highlighted${
    reducedMotion === "reduce" ? ", and moves nothing" : " and moves"
  } (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/activity");
    const row = page.getByRole("option").first();
    await expect(row).toBeVisible();
    await page.waitForTimeout(800);
    const seen = await watch(page);
    await row.focus();
    await page.keyboard.press("Delete");
    // The day's total and the spending by group, without the deleted row.
    await expect
      .poll(async () => on(await seen(), "pocket-amount-lit").length)
      .toBeGreaterThan(0);
    expect(names(await seen()).has("pocket-amount-move")).toBe(
      reducedMotion === "no-preference",
    );
    // Its own collapse, not a sync's fade.
    expect(on(await seen(), "row-out")).toEqual([]);
    // At rest the amounts are plain text again.
    await expect(page.locator("[data-crossfade]")).toHaveCount(0);
  });
}

test("Plan: a sync's lines and amounts cross-fade, an own change moves; coming back replays nothing", async ({
  page,
  account,
}) => {
  const id = exampleIds.lines.sorties;
  await page.goto("/plan");
  const row = page.getByRole("option", { name: /^Sorties, / });
  await expect(row).toBeVisible();
  await page.waitForTimeout(800);

  let seen = await watch(page);
  await elsewhere(page, account.pocketId, {
    type: "line.patch",
    id,
    body: { amount: 9900 },
  } as never);
  await expect(row).toContainText("99 €");
  // The line, its band, _Dépenses prévues_ and _Marge prévue_.
  await expect
    .poll(async () => on(await seen(), "pocket-fade-out").length)
    .toBeGreaterThanOrEqual(4);
  expectQuiet(await seen());
  await expectAccessible(page, "Plan, after another device's change");

  // A line added, then deleted: its neighbours stay.
  const added = page.getByRole("option", { name: /^Presse/ });
  await page
    .getByRole("option", { name: /^Netflix/ })
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  const lineId = "0000e2e9-0000-4000-8000-0000000000c2" as Id;
  seen = await watch(page);
  await elsewhere(page, account.pocketId, {
    type: "line.create",
    body: {
      id: lineId,
      groupId: exampleIds.groups.abonnements,
      name: "Presse",
      kind: "bill",
      amount: 700,
      frequency: "monthly",
      startMonth: "2026-12",
      dueDay: 20,
    },
  } as never);
  await expect(added).toBeVisible();
  await expect
    .poll(async () => on(await seen(), "row-in").join())
    .toContain("Presse");
  expect(on(await seen(), "row-in")).toHaveLength(1);
  await elsewhere(page, account.pocketId, {
    type: "line.delete",
    id: lineId,
  } as never);
  await expect(added).toHaveCount(0);
  await expect
    .poll(async () => on(await seen(), "row-out").join())
    .toContain("Presse");
  expect(on(await seen(), "row-out")).toHaveLength(1);
  expectQuiet(await seen());
  await expect(page.locator("[data-row-out]")).toHaveCount(0);

  // Another month: other figures, not a change of these.
  seen = await watch(page);
  await page.getByRole("link", { name: "Mois suivant" }).click();
  await expect(page).toHaveURL(/month=2027-01/);
  await page.getByRole("link", { name: "Mois précédent" }).click();
  await expect(page).not.toHaveURL(/month=2027-01/);
  expect(on(await seen(), "pocket-fade-out")).toEqual([]);
  expect(on(await seen(), "row-in")).toEqual([]);

  // Changed while Plan was off the screen: there, with no motion.
  const nav = page.getByRole("navigation");
  const go = (name: string) =>
    nav
      .getByRole("link", { name, exact: true })
      .filter({ visible: true })
      .click();
  await go("Accueil");
  await expect(page).toHaveURL(/\/$/);
  await elsewhere(page, account.pocketId, {
    type: "line.patch",
    id,
    body: { amount: 8800 },
  } as never);
  // The line's bar holds it, closed.
  await expect(page.getByText("sur 88 €").first()).toBeAttached();
  await page.waitForTimeout(500);
  seen = await watch(page);
  await go("Plan");
  await expect(row).toContainText("88 €");
  expect(on(await seen(), "pocket-fade-out")).toEqual([]);

  // The person's own: up, since it grows, on the highlighter.
  await page.waitForTimeout(800);
  await row.click();
  const amount = page.getByLabel("Montant", { exact: true });
  await amount.fill("95");
  seen = await watch(page);
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(row).toContainText("95 €");
  await expect
    .poll(async () => on(await seen(), "pocket-amount-move").join())
    .toContain("95 €");
  await expect
    .poll(async () => on(await seen(), "pocket-amount-lit").join())
    .toContain("95 €");
  expect(on(await seen(), "row-in")).toEqual([]);
  await expect(page.locator("[data-crossfade]")).toHaveCount(0);
});

test("other figures are not a change: a header's other line, and a dialog's total as it is typed", async ({
  page,
}) => {
  await page.goto(`/activity?line=${exampleIds.lines.sorties}&month=2026-12`);
  const header = page.getByRole("region", { name: "Sorties" });
  await expect(header).toBeVisible();
  await page.waitForTimeout(800);
  let seen = await watch(page);
  // Another line in the same header, with no page load between them.
  await page.evaluate((href) => {
    const { next } = window as unknown as {
      next: { router: { push(href: string): void } };
    };
    next.router.push(href);
  }, `/activity?line=${exampleIds.lines.courses}&month=2026-12`);
  await expect(page.getByRole("region", { name: "Courses" })).toBeVisible();
  await page.waitForTimeout(500);
  expect(on(await seen(), "pocket-fade-out")).toEqual([]);

  await page.goto("/plan");
  await page
    .getByRole("button", { name: "Plus d’actions", exact: true })
    .click();
  await page
    .getByRole("menuitem", { name: "Paiement en plusieurs fois" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: /^Montant total/ }).fill("900");
  await dialog.getByRole("textbox", { name: "Nombre de mois" }).fill("3");
  await dialog.getByRole("radio", { name: "Chaque paiement" }).click();
  const total = dialog.getByText(/^Montant total/);
  await expect(total).toContainText("900 €");
  seen = await watch(page);
  await dialog
    .getByRole("textbox", { name: /2026|2027/ })
    .first()
    .fill("350");
  await expect(total).toContainText("950 €");
  // Under an open dialog a fade starts only after its exit.
  await page.waitForTimeout(600);
  expect(on(await seen(), "pocket-fade-out")).toEqual([]);
});
