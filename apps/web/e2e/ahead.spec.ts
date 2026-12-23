import type { Locator, Page } from "@playwright/test";
import { exampleIds } from "@pocket/shared/fixtures/example-world";

import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  test,
} from "./store-world";

test.describe.configure({ mode: "serial" });

async function settle(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

/** The screen as it stands at 375, 600 and 1280, light and dark. */
async function shoot(page: Page, name: string) {
  const dir = shotsDir("p5-web-ahead");
  if (!dir) return skipShots(page, { width: 1280, height: 900 });
  for (const width of [375, 600, 1280]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${scheme}.png`,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1280, height: 900 });
}

const MARGINS = [
  "582,35 €",
  "597,35 €",
  "552,36 €",
  "587,35 €",
  "582,35 €",
  "587,35 €",
  "782,35 €",
  "782,35 €",
  "787,35 €",
  "782,35 €",
  "787,35 €",
  "782,35 €",
];

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
});

test("the linked timeline, tickets, all twelve margins and direct Plan entry", async ({
  page,
}) => {
  await page.goto("/ahead");
  const reader = page.getByRole("slider", { name: "Mois par mois" });
  await expect(reader).toBeVisible();
  const rows = page.locator('button[id^="month-"]');
  await expect(rows).toHaveCount(12);
  for (const [i, amount] of MARGINS.entries())
    await expect(rows.nth(i)).toContainText(amount);
  await reader.press("Home");
  await reader.press("ArrowRight");
  await expect(
    page.getByRole("slider", { name: "Mois affiché" }),
  ).toHaveAttribute("aria-valuetext", "Janvier 2027");
  await reader.press("Escape");
  await expectAccessible(page, "À venir");
  await shoot(page, "ahead");
  await page.getByRole("button", { name: /20.*mars.*Stockage/ }).click();
  await expect(rows.nth(2)).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("link", { name: "Ouvrir le plan de mars" }).click();
  await expect(page).toHaveURL(/plan.*month=2027-03/);
});
test("legacy year links, compact width and keyboard access", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/ahead/year");
  const slider = page.getByRole("slider", { name: "Mois affiché" });
  await slider.press("End");
  await expect(slider).toHaveAttribute("aria-valuetext", "Décembre 2027");
  await page.getByRole("button", { name: "Revenus", exact: true }).click();
  await expect(page.getByText("Salaire", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await expectAccessible(page, "Ligne par ligne");
});
test("Comptes projections keep the selected pot or loan across months", async ({
  page,
}) => {
  await page.goto(`/ahead#pot-${exampleIds.pots.voyage}`);
  await expect(page.getByText(/Voyage\s:\s1.820/)).toBeVisible();
  await page.locator("#month-2027-02").click();
  await expect(page.getByText(/Voyage\s:\s2.020/)).toBeVisible();
  await page.goto(`/ahead#loan-${exampleIds.accounts.pretAuto}`);
  await expect(page.getByText(/Prêt auto\s:\s3.024/)).toBeVisible();
});
test("Back finds a pot's year where it was left", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(`/ahead#pot-${exampleIds.pots.voyage}`);
  await expect(page.getByText(/Voyage\s:\s1.820/)).toBeVisible();
  const line = page.locator("#lines a").last();
  await line.scrollIntoViewIfNeeded();
  // Read at the press itself: the pointer may scroll the line clear of the dock.
  await page.evaluate(() =>
    addEventListener(
      "pointerdown",
      () => sessionStorage.setItem("left", String(scrollY)),
      { once: true },
    ),
  );
  await line.click();
  await expect(page).not.toHaveURL(/\/ahead/);
  await page.goBack();
  await expect(line).toBeVisible();
  await page.waitForTimeout(500);
  const [left, now] = await page.evaluate(() => [
    Number(sessionStorage.getItem("left")),
    scrollY,
  ]);
  expect(left).toBeGreaterThan(400);
  expect(now).toBeCloseTo(left ?? 0, -1);
  // The Plan page kept behind it holds a full-screen form: the dock and the
  // room under the page are this page's own again.
  await expect(
    page.getByRole("navigation").getByRole("link", { name: "Accueil" }),
  ).toBeVisible();
});
test("Back before Plan has opened still finds the dock", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto("/ahead");
  const line = page.locator("#lines a").last();
  await line.click();
  await page.waitForURL(/\/plan/);
  await page.evaluate(() => history.back());
  await page.waitForURL(/\/ahead/);
  await page.waitForTimeout(1500);
  await expect(
    page.getByRole("navigation").getByRole("link", { name: "Accueil" }),
  ).toBeVisible();
});
test("the compact keypad corrects refused input without accepting a suffix", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto("/ahead");
  await page.getByRole("button", { name: "Projet" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Nom").fill("Train");
  const field = sheet.locator("input").first();
  const submit = sheet.getByRole("button", { name: "Ajouter au plan" });
  const back = sheet.getByRole("button", { name: "Effacer", exact: true });
  // Delete a physically typed dot using Pocket's keypad. The new
  // separator is a comma, so a second comma can never finish a group.
  await field.pressSequentially("1.2");
  await back.click();
  await back.click();
  await sheet.getByRole("button", { name: "Virgule", exact: true }).click();
  await field.press("End");
  await field.pressSequentially("234,56");
  await expect(field).toHaveValue("1,234,56");
  await expect(submit).toBeDisabled();
  await field.fill("");
  // If the separator remains, both kinds of Backspace preserve its origin.
  for (const physical of [true, false]) {
    await field.pressSequentially("1.234");
    if (physical) await field.press("Backspace");
    else await back.click();
    await expect(field).toHaveValue("1,23");
    await field.press("End");
    await field.pressSequentially("4.56");
    await expect(submit).toBeDisabled();
    await field.fill("");
  }
  // An explicit comma overwrites the dot even though both display as ",".
  await field.pressSequentially("1.23");
  for (const key of [
    "ArrowLeft",
    "ArrowLeft",
    "Shift+ArrowLeft",
    ",",
    "ArrowRight",
    "ArrowRight",
  ])
    await field.press(key);
  await field.pressSequentially("4,56");
  await expect(field).toHaveValue("1,234,56");
  await expect(submit).toBeDisabled();
  await field.fill("");
  await field.pressSequentially("12,345");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await sheet.getByRole("button", { name: "6", exact: true }).click();
  await expect(field).toHaveValue("12,345");
  await expect(submit).toBeDisabled();
  await back.click();
  await expect(field).toHaveValue("12,34");
  await expect(submit).toBeEnabled();
  await field.fill("100000,01");
  await expect(submit).toBeDisabled();
  await back.click({ delay: 1000 });
  await expect(field).toHaveValue("");
  await expect(field).not.toHaveAttribute("aria-invalid", "true");
  await expect(submit).toBeDisabled();
  await sheet.getByRole("button", { name: "6", exact: true }).click();
  await expect(field).toHaveValue("6");
  await expect(submit).toBeEnabled();
});

test("a compact keyboard user sees the project name and confirmation above the keypad", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto("/ahead");
  await page.getByRole("button", { name: "Projet" }).press("Enter");
  const sheet = page.getByRole("dialog");
  const field = sheet.locator("input").first();
  await field.pressSequentially("12,34");
  const name = sheet.getByLabel("Nom");
  const submit = sheet.getByRole("button", { name: "Ajouter au plan" });
  for (const control of [name, submit]) {
    for (
      let i = 0;
      i < 5 && !(await control.evaluate((e) => document.activeElement === e));
      i++
    )
      await page.keyboard.press("Tab");
    await expect(control).toBeFocused();
    await expect
      .poll(() =>
        control.evaluate((e) => {
          const r = e.getBoundingClientRect();
          return e.contains(
            document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
          );
        }),
      )
      .toBe(true);
    if (control === name) await page.keyboard.type("Train");
  }
});

test("project preview and write", async ({ page }) => {
  await page.goto("/ahead");
  await page.getByRole("button", { name: "Projet" }).click();
  const form = page.getByRole("dialog");
  await form.locator("input").first().fill("1200");
  await expect(form).toContainText("152,36 €");
  await form.getByLabel("Nom").fill("Canapé");
  await form.getByRole("button", { name: "Ajouter au plan" }).click();
  await expect(form).toBeHidden();
  await expect(page.locator("#month-2027-03")).toContainText("152,36 €");
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(page.locator("#month-2027-03")).toContainText("552,36 €");
});

test("a saved project's month opens, and Enter in the name saves (HZ-15, HZ-21)", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator('a[href="/ahead"]:visible').first().click();
  await expect(page).toHaveURL(/\/ahead$/);
  await page.getByRole("button", { name: "Projet" }).dblclick();
  const form = page.getByRole("dialog");
  await form.locator("input").first().fill("1200");
  await form.getByLabel("Nom").fill("Canapé");
  // Every way out asks first (HZ-16).
  await page.evaluate(() => history.back());
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Continuer" })
    .click();
  await form.getByLabel("Nom").press("Enter");
  await expect(form).toBeHidden();
  const march = page.locator("#month-2027-03");
  await expect(march).toHaveAttribute("aria-expanded", "true");
  await expect(march).toBeFocused();
  await expect(march).toBeInViewport();
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(march).toContainText("552,36 €");
});

test("a month's figures, notes and sentence lead to their lines, pots and loans (HZ-09 to HZ-11)", async ({
  page,
}) => {
  await page.goto("/ahead?month=2027-07");
  const month = page.locator('[data-bar="2027-07"]');
  const bills = month.getByRole("button", { name: /Dépenses à date fixe/ });
  await bills.click();
  await expect(bills).toHaveAttribute("aria-expanded", "true");
  await expect(
    month.getByRole("link", { name: /^Assurance auto.*avec sa poche/ }),
  ).toHaveAttribute(
    "href",
    `/plan?month=2027-07&line=${exampleIds.lines.assuranceAuto}`,
  );
  await expect(
    month.getByRole("link", { name: /est payée par sa poche/ }),
  ).toHaveAttribute("href", `/accounts/pots/${exampleIds.pots.provision}`);
  await month.getByRole("button", { name: /^À la fin du mois/ }).click();
  await expect(
    month.getByRole("link", { name: /^Prêt auto/ }).last(),
  ).toHaveAttribute("href", `/accounts/loans/${exampleIds.accounts.pretAuto}`);
  await expectAccessible(page, "Un mois ouvert");
  await shoot(page, "month-open");
  // Back from the line finds the month open, the page where it was.
  const loyer = month.getByRole("link", { name: /^Loyer/ });
  await loyer.scrollIntoViewIfNeeded();
  const top = await page.evaluate(() => Math.round(scrollY));
  await loyer.click();
  await expect(page).toHaveURL(/\/plan\?month=2027-07&line=/);
  await page.goBack();
  await expect(loyer).toBeInViewport();
  await expect
    .poll(() => page.evaluate((y) => Math.abs(scrollY - y), top))
    .toBeLessThan(4);
  await expect(page.locator("#month-2027-07")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
});

test("the month read stays in the address, and Ligne par ligne's is chosen from a list (HZ-17, HZ-22)", async ({
  page,
}) => {
  await page.goto("/ahead");
  const reader = page.getByRole("slider", { name: "Mois par mois" });
  await reader.press("Home");
  for (let i = 0; i < 3; i++) await reader.press("ArrowRight");
  await expect(page).toHaveURL(/\?read=2027-03$/);
  await page.reload();
  await expect(reader).toHaveAttribute("aria-valuetext", /mars 2027/i);
  const lines = page.getByRole("slider", { name: "Mois affiché" });
  await expect(lines).toHaveAttribute("aria-valuetext", "Mars 2027");
  await reader.press("Escape");
  await expect(page).toHaveURL(/\/ahead$/);
  await page.setViewportSize({ width: 390, height: 700 });
  await page.getByRole("button", { name: /^Mois, / }).click();
  const menu = page.getByRole("menu", { name: "Mois" });
  const box = await menu.boundingBox();
  expect((box?.y ?? -1) >= 0).toBe(true);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(700);
  await menu.getByRole("menuitemcheckbox", { name: "Mai 2027" }).click();
  await expect(lines).toHaveAttribute("aria-valuetext", "Mai 2027");
  await expect(
    page.locator("#lines").getByRole("link", { name: /./ }).first(),
  ).toHaveAttribute("href", /month=2027-05&line=/);
});

test("an unaffordable project gives an exact ceiling and cannot be saved", async ({
  page,
}) => {
  await page.goto("/ahead");
  await page.getByRole("button", { name: "Projet" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Nom").fill("Canapé");
  await sheet.locator("input").first().fill("9000");
  await expect(sheet).toContainText(/6.628,32/);
  await expect(
    sheet.getByRole("button", { name: "Ajouter au plan" }),
  ).toBeDisabled();
  await sheet.locator("input").first().fill("6628,32");
  await expect(sheet).toContainText("décembre 2027");
  await expect(
    sheet.getByRole("button", { name: "Ajouter au plan" }),
  ).toBeEnabled();
});

test("Plan's month link opens that month", async ({ page }) => {
  await page.goto("/ahead?month=2027-03");
  await expect(page.locator("#month-2027-03")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(page.locator("#month-2027-04")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
});

/** Every Ligne par ligne amount and its _sur_ line on one line each. */
async function oneLineAmounts(page: Page) {
  return page.locator("#lines [data-amount] > *").evaluateAll((els) =>
    els
      .filter((el) => {
        const line = Number.parseFloat(getComputedStyle(el).lineHeight);
        return el.getBoundingClientRect().height > line * 1.5;
      })
      .map((el) => el.textContent),
  );
}

for (const width of [1440, 1024, 375, 360, 320]) {
  test(`Ligne par ligne keeps its amounts on one line at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/ahead#lines");
    const slider = page.getByRole("slider", { name: "Mois affiché" });
    await expect(slider).toBeVisible();
    for (const key of ["Home", "End"]) {
      await slider.press(key);
      expect(await oneLineAmounts(page)).toEqual([]);
    }
    await slider.press("Escape");
    expect(await oneLineAmounts(page)).toEqual([]);
    // Three columns: the strip and the amount sit beside the name.
    const rows = page.locator("#lines [data-line]");
    for (const row of await rows.all()) {
      const box = await row.boundingBox();
      expect(box?.height ?? 0).toBeLessThanOrEqual(49);
    }
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const dir = shotsDir("v-web-polish");
    if (!dir) return;
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.screenshot({
        path: `${dir}/ahead-${width}-${scheme}.png`,
        fullPage: true,
      });
    }
  });
}

/** How far the month's frame is from month `at`'s bar, centre to centre, in px (FL-01). */
const offBar = (marker: Locator, at: number) =>
  marker.evaluate((frame, i) => {
    const centre = (el: Element) => {
      const box = el.getBoundingClientRect();
      return box.left + box.width / 2;
    };
    const bar = frame.parentElement?.children[i];
    if (!bar || bar === frame) throw new Error(`no bar ${i}`);
    return Math.abs(centre(frame) - centre(bar));
  }, at);

for (const width of [280, 195]) {
  test(`at ${width} (200 % zoom) Ligne par ligne stacks each name above its strip, nothing sideways (D14.5)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/ahead#lines");
    const slider = page
      .locator("#lines")
      .getByRole("slider", { name: "Mois affiché" });
    await expect(slider).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    // Nothing in the section scrolls sideways either.
    expect(
      await page
        .locator("#lines *")
        .evaluateAll((els) =>
          els
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map(
              (el) =>
                `${el.outerHTML.slice(0, 200)} ${el.scrollWidth}/${el.clientWidth}`,
            ),
        ),
    ).toEqual([]);
    // Each name sits above its strip and its amount.
    for (const row of await page.locator("#lines [data-line]").all()) {
      const name = await row.locator("[data-name]").boundingBox();
      const strip = await row.locator("[data-strip-month]").boundingBox();
      const amount = await row.locator("[data-amount]").boundingBox();
      if (!name || !strip || !amount) throw new Error("row parts");
      expect(name.y + name.height).toBeLessThanOrEqual(strip.y + 1);
      expect(amount.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
    }
    // The track sits above the rows; the slider still reads the months.
    const track = await slider.boundingBox();
    const first = await page
      .locator("#lines [data-line]")
      .first()
      .boundingBox();
    expect((track?.y ?? 0) + (track?.height ?? 0)).toBeLessThanOrEqual(
      first?.y ?? 0,
    );
    const marker = page.locator("#lines [data-strip-month]").first();
    await slider.press("Home");
    await expect(slider).toHaveAttribute("aria-valuenow", "0");
    await expect.poll(() => offBar(marker, 0)).toBeLessThanOrEqual(0.5);
    await slider.press("End");
    const last = await slider.getAttribute("aria-valuemax");
    await expect(slider).toHaveAttribute("aria-valuenow", last ?? "");
    await expect
      .poll(() => offBar(marker, Number(last)))
      .toBeLessThanOrEqual(0.5);
    await slider.press("Escape");
    await expect(slider).not.toHaveAttribute("aria-valuenow", last ?? "");
    const dir = shotsDir("x-web-misc");
    if (!dir) return;
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.locator("#lines").screenshot({
        path: `${dir}/ahead-lines-${width}-${scheme}.png`,
      });
    }
  });
}

test("below 350px Ligne par ligne takes the lock's 96px name and 84px amount, without the row's icon", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/ahead#lines");
  const row = page.locator("#lines [data-line]").first();
  await expect(row).toBeVisible();
  const columns = await row.evaluate(
    (el) => getComputedStyle(el.parentElement as Element).gridTemplateColumns,
  );
  const [name, , amount] = columns.split(" ").map(Number.parseFloat);
  expect(name).toBeCloseTo(96, 0);
  // 84px, wider only for an amount with cents that doesn't fit.
  expect(amount).toBeGreaterThanOrEqual(84);
  // Every amount's text stays in its cell: none reaches into the strip or
  // past the content edge.
  expect(
    await page.locator("#lines [data-amount]").evaluateAll((cells) =>
      cells.flatMap((cell) => {
        const box = cell.getBoundingClientRect();
        return [...cell.children]
          .filter((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const text = range.getBoundingClientRect();
            return text.left < box.left - 0.5 || text.right > box.right + 0.5;
          })
          .map((el) => el.textContent);
      }),
    ),
  ).toEqual([]);
  await expect(row.locator(".icon").first()).toBeHidden();
  // From 350 the icon is back and the name column is the lock's 118px.
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(row.locator(".icon").first()).toBeVisible();
  const wider = await row.evaluate(
    (el) => getComputedStyle(el.parentElement as Element).gridTemplateColumns,
  );
  expect(Number.parseFloat(wider)).toBeCloseTo(118, 0);
});

test("from expanded the page is the locks' 1056px column, 1.3fr and 1fr, 44px apart", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/ahead");
  await expect(page.locator("#lines")).toBeVisible();
  const grid = await page.evaluate(() => {
    const el = document.getElementById("lines")?.parentElement
      ?.parentElement as HTMLElement;
    const style = getComputedStyle(el);
    return {
      width: el.getBoundingClientRect().width,
      page: (el.parentElement as HTMLElement).getBoundingClientRect().width,
      inset:
        el.getBoundingClientRect().left -
        (el.parentElement as HTMLElement).getBoundingClientRect().left,
      columns: style.gridTemplateColumns.split(" ").map(Number.parseFloat),
      gap: style.columnGap,
    };
  });
  // The 1056px page, its 32px gutters.
  expect(grid.page).toBeCloseTo(1056, 0);
  expect(grid.inset).toBeCloseTo(32, 0);
  expect(grid.width).toBeCloseTo(992, 0);
  expect(grid.gap).toBe("44px");
  const [first = 0, second = 0] = grid.columns;
  expect(first / second).toBeCloseTo(1.3, 2);
});

test("a read month's × sits at the pocket's top end, clear of its label", async ({
  page,
}) => {
  await page.goto("/ahead");
  const reader = page.getByRole("slider", { name: "Mois par mois" });
  await reader.press("Home");
  const close = page.getByRole("button", { name: "Revenir à tous les mois" });
  await expect(close).toBeVisible();
  const { button, label, pocket } = await close.evaluate((el) => {
    const pocket = el.closest(".obj-pocket") as HTMLElement;
    // The page of the pocket they share: the × has a fade of its own around it.
    const text = el
      .closest("div:has(> p)")
      ?.querySelector(":scope > p:first-child");
    const range = document.createRange();
    range.selectNodeContents(text as Node);
    return {
      button: el.getBoundingClientRect().toJSON(),
      label: range.getBoundingClientRect().toJSON(),
      pocket: pocket.getBoundingClientRect().toJSON(),
    };
  });
  // The kit's 40px icon button (its 48px target drawn around it).
  expect(button.width).toBe(40);
  expect(label.right).toBeLessThanOrEqual(button.left);
  expect(button.top).toBeLessThan(label.bottom);
  expect(pocket.right - button.right).toBeLessThanOrEqual(8);
  await close.click();
  await expect(close).toBeHidden();
});

// ahead.md: tap, drag or the arrow keys read a month. With none read the
// reader rests on the last column; a tap there reads that month too.
test("a tap on the resting last column reads its month", async ({ page }) => {
  await page.goto("/ahead");
  const reader = page.getByRole("slider", { name: "Mois par mois" });
  await expect(reader).toBeVisible();
  const close = page.getByRole("button", { name: "Revenir à tous les mois" });
  await expect(close).toBeHidden();
  const box = await reader.boundingBox();
  if (!box) throw new Error("no reader box");
  const count = Number(await reader.getAttribute("aria-valuemax")) + 1;
  await reader.click({
    position: { x: box.width - box.width / count / 2, y: box.height / 2 },
  });
  await expect(close).toBeVisible();
  await close.click();
  await expect(close).toBeHidden();
});

test("Mois après mois names each bar by its month and margin", async ({
  page,
}) => {
  await page.goto("/ahead");
  await expect(
    page.getByRole("button", { name: /^mars 2027, marge prévue 552 euros 36/ }),
  ).toBeVisible();
});
