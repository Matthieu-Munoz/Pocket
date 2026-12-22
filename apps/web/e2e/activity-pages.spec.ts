// Activity's search results after the first page (hardening plan, Task W2):
// the pages loaded as the list scrolls follow a change, so the list and its
// summary row always count the same rows. Local-first (plan, Task WT1): the
// browser's store holds the example world's plan and 60 matching expenses
// of 10 December, the oldest (1,00 €) last.
import type { Page } from "@playwright/test";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { expect, test } from "./fixtures";
import { quietWorld, worldTransaction } from "./store";

const WORD = "Pagew";
const COUNT = 60;

test.use({
  seed: quietWorld(
    Array.from({ length: COUNT }, (_, i) =>
      worldTransaction({
        id: `0000e2e2-0000-4000-8000-${String(i).padStart(12, "0")}`,
        amount: 100 + i,
        description: `${WORD} ${i}`,
        createdAt: `2026-12-10T08:${String(i).padStart(2, "0")}:00.000Z`,
        updatedAt: `2026-12-10T08:${String(i).padStart(2, "0")}:00.000Z`,
      }),
    ),
  ),
});

/** Scrolls the list until every result has loaded. */
async function loadAll(page: Page, expected: number) {
  const rows = page.getByRole("region", { name: "Liste" }).getByRole("option");
  await expect(async () => {
    await rows.last().scrollIntoViewIfNeeded();
    expect(await rows.count()).toBe(expected);
  }).toPass({ timeout: 10_000 });
}

test("pages after the first follow an add and an edit", async ({ page }) => {
  await page.goto(`/activity?q=${WORD}`);
  const list = page.getByRole("region", { name: "Liste" });
  const rows = list.getByRole("option");
  const summary = list.getByRole("status");
  await expect(summary).toHaveText(/^60 opérations, 77,70/);
  await expect(rows).toHaveCount(50);
  // A page boundary must never change the day's total.
  const day = list.getByRole("heading", { name: /^Aujourd’hui/ });
  await expect(day).toHaveAccessibleName(/77 euros 70 dépensés/);
  await loadAll(page, 60);
  // A long first day must not scroll its budget month out of view.
  await expect(
    list.getByRole("heading", { name: "Décembre", exact: true }),
  ).toBeInViewport();
  await expect(day).toBeInViewport();
  await expect(day).toHaveAccessibleName(/77 euros 70 dépensés/);

  // Selecting rows (a click, arrow keys from large) changes only `?tx=`:
  // the loaded pages stay, nothing is listed again (nor asked of the server).
  let lists = 0;
  page.on("request", (r) => {
    if (r.method() === "GET" && /\/api\/transactions\?/.test(r.url())) {
      lists++;
    }
  });
  const last = rows.last();
  await last.click();
  await expect(page).toHaveURL(/[?&]tx=/);
  await expect(last).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await rows.first().click();
  await expect(rows.first()).toHaveAttribute("aria-selected", "true");
  await page.waitForTimeout(1_000);
  expect(lists).toBe(0);
  await expect(rows).toHaveCount(60);

  // A matching expense logged from Add over the list: 61 everywhere.
  await page.getByRole("link", { name: "Ajouter une dépense" }).click();
  const add = page.getByRole("dialog", { name: "Nouvelle dépense" });
  await expect(add).toBeVisible();
  await page.keyboard.type("5");
  await add.getByLabel("Note (facultatif)").fill(`${WORD} neuve`);
  await add
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(add).toBeHidden();
  await expect(summary).toHaveText(/^61 opérations,/);
  await expect(rows).toHaveCount(61);

  // A row from the second page (the last one, the oldest), edited: its new
  // amount shows.
  const id = (await rows.last().getAttribute("id"))?.replace(/^operation-/, "");
  if (!id) throw new Error("no second page");
  const row = page.locator(`[id="operation-${id}"]`);
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await expect(page).toHaveURL(new RegExp(`[?&]tx=${id}`));
  // History can update while the previous row's editor is still visible.
  await expect(row).toHaveAttribute("aria-selected", "true");
  const edit = page.locator("article");
  await expect(edit).toBeVisible();
  await expect(edit).toHaveAccessibleName(`${WORD} 0`);
  const amount = edit.getByRole("textbox", { name: /^Montant/ });
  await expect(amount).toHaveValue("1");
  await amount.fill("77,77");
  await expect(amount).toHaveValue("77,77");
  await edit.getByRole("button", { name: "Enregistrer" }).click();
  await expect(edit).toBeHidden();
  // 100…159 cents, 5 € more, and 1 € become 77,77 €.
  await expect(summary).toHaveText(/159,47/);
  await expect(row).toHaveAccessibleName(/(^|, )77 euros 77, /);
  await expect(rows).toHaveCount(61);
});

test("a line's link from Home is the pocket's one-line state: its name, what's left, no old header (WT2)", async ({
  page,
}) => {
  const courses = exampleIds.lines.courses;
  await page.goto(`/activity?month=2026-12&focus=${courses}&period=counted`);
  const pocket = page.locator(".obj-pocket");
  await expect(pocket).toContainText("Courses");
  await expect(pocket).toContainText(/il reste|de trop/);
  await expect(pocket).not.toContainText("·");
  await expect(page.getByText("Détail de la ligne")).toHaveCount(0);
  await page.getByRole("button", { name: "Tout afficher" }).click();
  await expect(page).toHaveURL("/activity?month=2026-12");
  await expect(pocket).toContainText("Dépensé au fil du mois");
  // This world has no Courses segment. The new label precedes the bar.
  await expect(
    pocket.locator("p").filter({ hasText: /^Dépensé au fil du mois$/ }),
  ).toBeFocused();
});

test.describe("activity pocket at doubled text size", () => {
  test.use({
    seed: quietWorld([
      worldTransaction({
        id: "0000e2e2-0000-4000-8000-000000000111",
        lineId: exampleIds.lines.courses,
        amount: 156250,
      }),
    ]),
    viewport: { width: 320, height: 680 },
  });

  test("the overage keeps its euro sign with the amount", async ({ page }) => {
    await page.goto(`/activity?focus=${exampleIds.lines.courses}`);
    await page.addStyleTag({ content: "html { font-size: 32px !important; }" });
    const hint = page.locator(".obj-pocket span.obj-note");
    await expect(hint).toHaveText(/1\s?407,50\s€ de trop/);
    const lines = await hint.evaluate((element) => {
      const node = element.firstChild as Text;
      const amount = new Range();
      amount.setStart(node, 0);
      amount.setEnd(node, node.data.indexOf("€") + 1);
      return new Set([...amount.getClientRects()].map((rect) => rect.y)).size;
    });
    expect(lines).toBe(1);
  });
});
