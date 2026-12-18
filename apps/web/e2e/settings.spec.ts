// Réglages (settings.md § Web layout) on the example world, the clock pinned
// to Thursday 10 December 2026 (phase 6, Task WS3), from the browser's store
// (local-first plan, Task WM1): the start day changed to the 1st (the form,
// its live sentence, the confirm naming the transition month, the relay's
// rules, then Plan's janvier running 5 → 31 janvier), the default account,
// both exports downloaded and parsed against what the relay holds, archived
// pots in Comptes archivés, and Lignes archivées still reached from Plan.
// Screenshots, with E2E_SHOTS set: compact and expanded, light and dark.
import { readFile } from "node:fs/promises";
import type { Locator, Page } from "@playwright/test";
import { exportDataFrom, exportJsonSchema, type IsoDate } from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { strFromU8, unzipSync } from "fflate";
import { checkByKeys, tabTo } from "./fixtures";
import { storeTab } from "./store";
import {
  expect,
  expectAccessible,
  relayState,
  runOnRelay,
  shotsDir,
  skipShots,
  synced,
  test,
} from "./store-world";

const NB = "\u00a0";
const NNB = "\u202f";

async function shoot(page: Page, name: string, fullPage = true) {
  const dir = shotsDir("p6-web-settings");
  if (!dir) return skipShots(page, { width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${scheme}.png`,
        fullPage,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
}

/** A CSV's data rows: CRLF-ended records, quoted fields may hold line breaks. */
function csvRows(text: string): number {
  let records = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') quoted = !quoted;
    else if (c === "\n" && !quoted) records++;
  }
  return records - 1; // the header
}

/** Keyboard only (WS-A7): Tab to the export's button, Enter, the file. */
async function download(page: Page, button: Locator) {
  await tabTo(page, button);
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.keyboard.press("Enter"),
  ]);
  return {
    name: file.suggestedFilename(),
    bytes: await readFile(String(await file.path())),
  };
}

const main = (page: Page) => page.getByRole("main");

test("Réglages: the sections, the footer, axe", async ({ page }) => {
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { level: 1, name: "Réglages" }),
  ).toBeVisible();
  await expect(main(page).getByRole("heading", { level: 2 })).toHaveText([
    "Budget",
    "Rappels",
    "Synchronisation",
    "Appareils",
    "Mes données",
    "Compte Google",
  ]);
  await expect(
    page.getByRole("button", { name: "Début du mois, le 5." }),
  ).toBeVisible();
  await expect(page.getByText(`Décembre${NB}: 5 déc. → 4 janv.`)).toBeVisible();
  await expect(page.getByLabel("Compte par défaut")).toHaveValue(
    exampleIds.accounts.compteCourant,
  );
  await expect(
    page.getByText("Les rappels se règlent dans l’appli Android."),
  ).toBeVisible();
  // The exports are the card's own rows now (FO-17), without a sentence.
  await expect(
    page.getByRole("button", { name: "Exporter en CSV" }),
  ).toBeVisible();
  // French clock times (FW-16): _14 h 32_.
  await expect(
    page.getByText(
      /^Pocket \d+\.\d+\.\d+, synchronisé à \d{1,2}\sh(\s\d\d)?$/,
    ),
  ).toBeVisible();
  // The sidebar's _Réglages_ is the current destination.
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByRole("link", { name: "Réglages" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expectAccessible(page, "Réglages, expanded");
  await page.setViewportSize({ width: 390, height: 844 });
  await expectAccessible(page, "Réglages, compact");
  await shoot(page, "settings");
  // One segment to another (Réglages → Rapports → Réglages) keeps the tab's
  // store: no new open, and the footer's sync time stays.
  await page.setViewportSize({ width: 1440, height: 900 });
  const tab = await storeTab(page);
  await page.getByRole("link", { name: "Rapports" }).click();
  await expect(page).toHaveURL("/reports");
  await page.getByRole("link", { name: "Réglages" }).click();
  await expect(page).toHaveURL("/settings");
  await expect(
    page.getByText(/^Pocket \d+\.\d+\.\d+, synchronisé à \d{1,2}\sh(\s\d\d)?$/),
  ).toBeVisible();
  expect(await storeTab(page)).toBe(tab);
});

test("Confidentialité from Réglages: Retour back to them, focus on the title (WC6)", async ({
  page,
}) => {
  await page.goto("/settings");
  await page.getByRole("link", { name: "Confidentialité" }).click();
  await expect(page).toHaveURL("/confidentialite");
  const title = page.getByRole("heading", {
    level: 1,
    name: "Confidentialité",
  });
  await expect(title).toBeFocused();
  // The pocket mark and the wordmark in Encre, back to Pocket (WX17).
  await expect(page.locator("header svg")).toHaveCount(2);
  await page.getByRole("button", { name: "Retour" }).click();
  await expect(page).toHaveURL("/settings");
});

// G-29: `close` arrives a task after _Annuler_; by then the dialog may be
// open again (a fast second tap, a slow device).
test("a dialog opened again at once after Annuler stays open", async ({
  page,
}) => {
  await page.goto("/settings");
  const row = page.getByRole("button", { name: "Début du mois, le 5." });
  await row.click();
  const form = page.getByRole("dialog", { name: "Début du mois" });
  await expect(form).toBeVisible();
  const cancel = await form
    .getByRole("button", { name: "Annuler" })
    .elementHandle();
  // Both in one task, React rendering between them (a microtask).
  await row.evaluate(async (button: HTMLElement, close) => {
    (close as HTMLElement).click();
    for (let i = 0; i < 10; i++) await null;
    button.click();
  }, cancel);
  // Time for a late event to arrive.
  await page.waitForTimeout(300);
  await expect(form).toBeVisible();
  await form.getByRole("button", { name: "Annuler" }).click();
  await expect(form).toBeHidden();
});

// Keyboard only (WS-A7): every step from the keyboard, never a click.
test("the start day to the 1st: the live sentence, the confirm, then Plan's janvier", async ({
  page,
  store,
}) => {
  await page.goto("/settings");
  await tabTo(page, page.getByRole("button", { name: "Début du mois, le 5." }));
  await page.keyboard.press("Enter");
  const form = page.getByRole("dialog", { name: "Début du mois" });
  await expect(form).toBeVisible();
  await expect(form.getByRole("radio", { name: "Le 5" })).toBeChecked();
  await expect(
    form.getByText("Décembre ira du 5 décembre au 4 janvier."),
  ).toBeVisible();

  // Another day: the transition month, live (the select by type-ahead).
  const days = form.getByRole("radiogroup");
  await checkByKeys(
    page,
    days,
    form.getByRole("radio", { name: "Un autre jour" }),
  );
  const other = form.getByRole("combobox", { name: "Un autre jour" });
  await tabTo(page, other, 5);
  await page.keyboard.type("Le 27");
  await expect(other).toHaveValue("27");
  await expect(
    form.getByText(
      "Décembre garde ses dates. Janvier ira du 5 janvier au 26 février, puis chaque mois commencera le 27.",
    ),
  ).toBeVisible();
  await checkByKeys(
    page,
    days,
    form.getByRole("radio", { name: "Le 1er du mois" }),
    "ArrowUp",
    "Shift+Tab",
  );
  const sentence =
    "Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er.";
  await expect(form.getByText(sentence)).toBeVisible();
  await expectAccessible(page, "start day form");
  await shoot(page, "start-day-form", false);

  const save = form.getByRole("button", { name: "Enregistrer" });
  await tabTo(page, save, 20);
  await page.keyboard.press("Enter");
  const confirm = page.getByRole("alertdialog", {
    name: `Changer le début du mois${NNB}?`,
  });
  await expect(confirm).toBeVisible();
  await expect(confirm).toHaveAccessibleDescription(sentence);
  await expect(confirm.getByRole("button", { name: "Annuler" })).toBeFocused();
  await expectAccessible(page, "start day confirm");
  await shoot(page, "start-day-confirm", false);

  // _Annuler_ goes back to the form, the choice kept, focus back on
  // _Enregistrer_ that opened the confirm (WF-1).
  await page.keyboard.press("Enter");
  await expect(form).toBeVisible();
  await expect(save).toBeFocused();
  await expect(
    form.getByRole("radio", { name: "Le 1er du mois" }),
  ).toBeChecked();
  await tabTo(page, save, 20);
  await page.keyboard.press("Enter");
  await expect(confirm.getByRole("button", { name: "Annuler" })).toBeFocused();
  const changed = Date.now();
  await tabTo(page, confirm.getByRole("button", { name: "Changer" }), 3);
  await page.keyboard.press("Enter");
  await expect(confirm).toBeHidden();
  await expect(form).toBeHidden();

  // Décembre keeps its dates; the row now names the 1st.
  await expect(
    page.getByRole("button", { name: "Début du mois, le 1er." }),
  ).toBeVisible();
  await expect(page.getByText(`Décembre${NB}: 5 déc. → 4 janv.`)).toBeVisible();
  // On the relay: décembre keeps the 5th, février starts on the 1st.
  await synced(page, changed);
  const { rules } = exportDataFrom(await relayState(store.pocketId));
  expect(rules.map((r) => [r.fromMonth, r.startDay])).toEqual([
    ["2026-07", 5],
    ["2027-02", 1],
  ]);

  // Opening the form again starts from the stored day; unchanged, it just closes.
  await page.goto("/settings");
  await tabTo(
    page,
    page.getByRole("button", { name: "Début du mois, le 1er." }),
  );
  await page.keyboard.press("Enter");
  await expect(
    form.getByRole("radio", { name: "Le 1er du mois" }),
  ).toBeChecked();
  await expect(
    form.getByText("Décembre ira du 5 décembre au 4 janvier."),
  ).toBeVisible();
  await tabTo(page, save, 20);
  await page.keyboard.press("Enter");
  await expect(form).toBeHidden();
  await expect(confirm).toBeHidden();

  // Plan's janvier runs 5 → 31 janvier.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/plan?month=2027-01");
  await expect(
    main(page).getByText("5 janv. → 31 janv.").first(),
  ).toBeVisible();
});

test("the default account", async ({ page }) => {
  await page.goto("/settings");
  const select = page.getByLabel("Compte par défaut");
  await expect(select).toHaveValue(exampleIds.accounts.compteCourant);
  // Active accounts that can pay: no loan.
  const options = await select.locator("option").allTextContents();
  expect(options).toContain("Compte courant");
  expect(options).toContain("Espèces");
  expect(options).not.toContain("Prêt auto");
  const saved = Date.now();
  await select.selectOption({ label: "Espèces" });
  await synced(page, saved);
  await page.reload();
  await expect(page.getByLabel("Compte par défaut")).toHaveValue(
    exampleIds.accounts.especes,
  );
  // Add starts on it.
  await page.goto("/add");
  await expect(
    page.getByRole("main").getByRole("combobox", { name: "Compte" }),
  ).toHaveValue(exampleIds.accounts.especes);
});

test("both exports download and hold every row", async ({ page, store }) => {
  await page.goto("/settings");

  const json = await download(
    page,
    page.getByRole("button", { name: "Exporter en JSON" }),
  );
  await expect(page.getByText("Export prêt")).toBeVisible();
  expect(json.name).toMatch(/^pocket-export-\d{4}-\d{2}-\d{2}\.json$/);
  const parsed = exportJsonSchema.parse(
    JSON.parse(json.bytes.toString("utf8")),
  );
  // Every row the relay holds, opened with the key.
  const relay = exportDataFrom(await relayState(store.pocketId));
  const keys = [
    "rules",
    "accounts",
    "pots",
    "groups",
    "lines",
    "overrides",
    "transactions",
    "tags",
    "pendingTransfers",
    "carried",
    "closes",
    "checkIns",
    "closedMonthEdits",
  ] as const;
  for (const key of keys) {
    expect(parsed[key].length, key).toBe(relay[key].length);
  }
  expect(parsed.transactions.length).toBeGreaterThan(0);

  const zip = await download(
    page,
    page.getByRole("button", { name: "Exporter en CSV" }),
  );
  expect(zip.name).toMatch(/^pocket-export-\d{4}-\d{2}-\d{2}\.zip$/);
  const files = unzipSync(new Uint8Array(zip.bytes));
  const csv: [string, (typeof keys)[number]][] = [
    ["operations.csv", "transactions"],
    ["lignes.csv", "lines"],
    ["montants-par-mois.csv", "overrides"],
    ["groupes.csv", "groups"],
    ["comptes.csv", "accounts"],
    ["poches.csv", "pots"],
    ["virements-a-faire.csv", "pendingTransfers"],
    ["mois.csv", "closes"],
    ["reports.csv", "carried"],
    ["etiquettes.csv", "tags"],
    ["debut-du-mois.csv", "rules"],
    ["points-de-la-semaine.csv", "checkIns"],
  ];
  expect(Object.keys(files).sort()).toEqual(csv.map(([f]) => f).sort());
  for (const [file, key] of csv) {
    const bytes = files[file] as Uint8Array;
    // UTF-8 with BOM, for a French spreadsheet (patterns § Export).
    expect([...bytes.slice(0, 3)], `${file} BOM`).toEqual([0xef, 0xbb, 0xbf]);
    const text = strFromU8(bytes);
    expect(csvRows(text), file).toBe(relay[key].length);
  }
});

test("an archived pot in Comptes archivés comes back with Désarchiver", async ({
  page,
  store,
}) => {
  // Voyage archived on another device.
  await runOnRelay(
    store.pocketId,
    { type: "pot.archive", id: exampleIds.pots.voyage },
    "2026-12-10" as IsoDate,
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/accounts");
  await main(page)
    .getByRole("button", { name: "Comptes archivés", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Comptes archivés" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Livret A")).toBeVisible();
  await expect(dialog.getByText("Archivée")).toBeVisible();
  await expectAccessible(page, "Comptes archivés, a pot");
  await shoot(page, "archived-pot", false);
  const since = Date.now();
  await dialog.getByRole("button", { name: "Désarchiver Voyage" }).click();
  await expect(dialog.getByText("Voyage")).toBeHidden();
  await synced(page, since);
  const pot = (await relayState(store.pocketId)).get(
    "pot",
    exampleIds.pots.voyage,
  );
  expect(pot?.archivedAt).toBeNull();
});

test("Lignes archivées is still reached from Plan", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/plan");
  await main(page).getByRole("button", { name: "Lignes archivées" }).click();
  await expect(page).toHaveURL(/\/plan\?archived=1$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Lignes archivées" }),
  ).toBeVisible();
});
