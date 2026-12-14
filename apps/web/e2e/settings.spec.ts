// Réglages (settings.md § Web layout) on the example world, the clock pinned
// to Thursday 10 December 2026 (phase 6, Task WS3): the start day changed to
// the 1st (the form, its live sentence, the confirm naming the transition
// month, then Plan's janvier running 5 → 31 janvier), the default account,
// both exports downloaded and parsed against the database's row counts,
// archived pots in Comptes archivés, and Lignes archivées still reached from
// Plan. Screenshots, with E2E_SHOTS set: compact and expanded, light and dark.
import { readFile } from "node:fs/promises";
import type { Locator, Page } from "@playwright/test";
import { createDb, sql } from "@pocket/db";
import { exportJsonSchema } from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { strFromU8, unzipSync } from "fflate";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";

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

async function count(table: string): Promise<number> {
  const db = createDb(String(process.env.DATABASE_URL));
  try {
    const [row] = await db.execute<{ n: number }>(
      sql.raw(`select count(*)::int as n from ${table}`),
    );
    return row?.n ?? 0;
  } finally {
    await db.$client.end();
  }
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

async function download(page: Page, button: Locator) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    button.click(),
  ]);
  return {
    name: file.suggestedFilename(),
    bytes: await readFile(String(await file.path())),
  };
}

const main = (page: Page) => page.getByRole("main");

test("Réglages: the sections, the footer, axe", async ({ app: page }) => {
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { level: 1, name: "Réglages" }),
  ).toBeVisible();
  await expect(main(page).getByRole("heading", { level: 2 })).toHaveText([
    "Budget",
    "Rappels",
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
  await expect(page.getByText("Exporter toutes tes données")).toBeVisible();
  await expect(
    page.getByText(/^Pocket \d+\.\d+\.\d+, synchronisé à \d\d:\d\d$/),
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
});

test("the start day to the 1st: the live sentence, the confirm, then Plan's janvier", async ({
  app: page,
}) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Début du mois, le 5." }).click();
  const form = page.getByRole("dialog", { name: "Début du mois" });
  await expect(form).toBeVisible();
  await expect(form.getByRole("radio", { name: "Le 5" })).toBeChecked();
  await expect(
    form.getByText("Décembre ira du 5 décembre au 4 janvier."),
  ).toBeVisible();

  // Another day: the transition month, live.
  await form.getByRole("radio", { name: "Un autre jour" }).check();
  await form
    .getByRole("combobox", { name: "Un autre jour" })
    .selectOption("27");
  await expect(
    form.getByText(
      "Décembre garde ses dates. Janvier ira du 5 janvier au 26 février, puis chaque mois commencera le 27.",
    ),
  ).toBeVisible();
  await form.getByRole("radio", { name: "Le 1er du mois" }).check();
  const sentence =
    "Décembre garde ses dates. Janvier ira du 5 au 31 janvier, puis chaque mois commencera le 1er.";
  await expect(form.getByText(sentence)).toBeVisible();
  await expectAccessible(page, "start day form");
  await shoot(page, "start-day-form", false);

  await form.getByRole("button", { name: "Enregistrer" }).click();
  const confirm = page.getByRole("alertdialog", {
    name: `Changer le début du mois${NNB}?`,
  });
  await expect(confirm).toBeVisible();
  await expect(confirm).toHaveAccessibleDescription(sentence);
  await expect(confirm.getByRole("button", { name: "Annuler" })).toBeFocused();
  await expectAccessible(page, "start day confirm");
  await shoot(page, "start-day-confirm", false);

  // _Annuler_ goes back to the form, the choice kept.
  await confirm.getByRole("button", { name: "Annuler" }).click();
  await expect(form).toBeVisible();
  await expect(
    form.getByRole("radio", { name: "Le 1er du mois" }),
  ).toBeChecked();
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await confirm.getByRole("button", { name: "Changer" }).click();
  await expect(confirm).toBeHidden();
  await expect(form).toBeHidden();

  // Décembre keeps its dates; the row now names the 1st.
  await expect(
    page.getByRole("button", { name: "Début du mois, le 1er." }),
  ).toBeVisible();
  await expect(page.getByText(`Décembre${NB}: 5 déc. → 4 janv.`)).toBeVisible();
  const db = createDb(String(process.env.DATABASE_URL));
  try {
    const rules = await db.execute<{ from_month: string; start_day: number }>(
      sql`select from_month, start_day from month_start_rules order by from_month`,
    );
    expect([...rules]).toEqual([
      { from_month: "2026-07", start_day: 5 },
      { from_month: "2027-02", start_day: 1 },
    ]);
  } finally {
    await db.$client.end();
  }

  // Plan's janvier runs 5 → 31 janvier.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/plan?month=2027-01");
  await expect(
    main(page).getByText("5 janv. → 31 janv.").first(),
  ).toBeVisible();

  // Opening the form again starts from the stored day; unchanged, it just closes.
  await page.goto("/settings");
  await page.getByRole("button", { name: "Début du mois, le 1er." }).click();
  await expect(
    form.getByRole("radio", { name: "Le 1er du mois" }),
  ).toBeChecked();
  await expect(
    form.getByText("Décembre ira du 5 décembre au 4 janvier."),
  ).toBeVisible();
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await expect(form).toBeHidden();
  await expect(confirm).toBeHidden();
});

test("the default account", async ({ app: page }) => {
  await page.goto("/settings");
  const select = page.getByLabel("Compte par défaut");
  // Active accounts that can pay: no loan.
  const options = await select.locator("option").allTextContents();
  expect(options).toContain("Compte courant");
  expect(options).toContain("Espèces");
  expect(options).not.toContain("Prêt auto");
  const saved = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/settings") && r.request().method() === "PATCH",
  );
  await select.selectOption({ label: "Espèces" });
  expect((await saved).ok()).toBe(true);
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

test("both exports download and hold every row", async ({ app: page }) => {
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
  const tables: [keyof typeof parsed, string][] = [
    ["rules", "month_start_rules"],
    ["accounts", "accounts"],
    ["pots", "pots"],
    ["groups", "groups"],
    ["lines", "lines"],
    ["overrides", "line_overrides"],
    ["transactions", "transactions"],
    ["tags", "tags"],
    ["pendingTransfers", "pending_transfers"],
    ["carried", "carried_entries"],
    ["closes", "month_closes"],
    ["checkIns", "check_ins"],
    ["closedMonthEdits", "closed_month_edits"],
  ];
  for (const [key, table] of tables) {
    expect((parsed[key] as unknown[]).length, key).toBe(await count(table));
  }
  expect(parsed.transactions.length).toBeGreaterThan(0);

  const zip = await download(
    page,
    page.getByRole("button", { name: "Exporter en CSV" }),
  );
  expect(zip.name).toMatch(/^pocket-export-\d{4}-\d{2}-\d{2}\.zip$/);
  const files = unzipSync(new Uint8Array(zip.bytes));
  const csv: [string, string][] = [
    ["operations.csv", "transactions"],
    ["lignes.csv", "lines"],
    ["montants-par-mois.csv", "line_overrides"],
    ["groupes.csv", "groups"],
    ["comptes.csv", "accounts"],
    ["poches.csv", "pots"],
    ["virements-a-faire.csv", "pending_transfers"],
    ["mois.csv", "month_closes"],
    ["reports.csv", "carried_entries"],
    ["etiquettes.csv", "tags"],
    ["debut-du-mois.csv", "month_start_rules"],
    ["points-de-la-semaine.csv", "check_ins"],
  ];
  expect(Object.keys(files).sort()).toEqual(csv.map(([f]) => f).sort());
  for (const [file, table] of csv) {
    const bytes = files[file] as Uint8Array;
    // UTF-8 with BOM, for a French spreadsheet (patterns § Export).
    expect([...bytes.slice(0, 3)], `${file} BOM`).toEqual([0xef, 0xbb, 0xbf]);
    const text = strFromU8(bytes);
    expect(csvRows(text), file).toBe(await count(table));
  }
});

test("an archived pot in Comptes archivés comes back with Désarchiver", async ({
  app: page,
}) => {
  const archived = await page.request.post(
    `/api/pots/${exampleIds.pots.voyage}/archive`,
  );
  expect(archived.ok()).toBe(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/accounts");
  await main(page)
    .getByRole("button", { name: "Plus d’actions", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Comptes archivés" }).click();
  const dialog = page.getByRole("dialog", { name: "Comptes archivés" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Livret A")).toBeVisible();
  await expect(dialog.getByText("Archivée")).toBeVisible();
  await expectAccessible(page, "Comptes archivés, a pot");
  await shoot(page, "archived-pot", false);
  await dialog.getByRole("button", { name: "Désarchiver Voyage" }).click();
  await expect(dialog.getByText("Voyage")).toBeHidden();
  const db = createDb(String(process.env.DATABASE_URL));
  try {
    const [pot] = await db.execute<{ archived_at: string | null }>(
      sql`select archived_at from pots where id = ${exampleIds.pots.voyage}`,
    );
    expect(pot?.archived_at).toBeNull();
  } finally {
    await db.$client.end();
  }
});

test("Lignes archivées is still reached from Plan", async ({ app: page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/plan");
  await main(page)
    .getByRole("button", { name: "Plus d’actions", exact: true })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Lignes archivées" }).click();
  await expect(page).toHaveURL(/\/plan\?archived=1$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Lignes archivées" }),
  ).toBeVisible();
});
