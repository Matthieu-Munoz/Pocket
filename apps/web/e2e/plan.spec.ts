// The example world's plan, entered by hand through Premiers pas (its
// pots in Comptes, halfway), then read back in Plan for décembre 2026 (phase plan, Task P3).
//
// The clock is pinned to 5 December 2026, the budget month's first day
// (playwright.config.ts): the first month starts from the balances and plans
// its everyday lines whole. Every line starts in décembre 2026 (_À partir
// de_) and the checks read `?month=2026-12`. Pickers that only offer
// months from today on (a pot's target, a loan's end) are driven by how far
// ahead of their first month the example's month is (`monthAhead`), which
// gives the fixture's months when run in décembre 2026 and valid ones later.
//
// What it leaves is the `plan` world (e2e/world.ts), which the on-plan
// project's specs each get a copy of.
import type { Locator, Page } from "@playwright/test";
import {
  expect,
  expectAccessible,
  expectNoSidewaysScroll,
  homeForecast,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";
import { expectNothingCutNarrow } from "./narrow";
import { holdStoreWrites, storeTab } from "./store";
import { saveWorld } from "./world";

const MONTH = "2026-12";

test.afterAll(() => saveWorld("plan"));

type LineSpec = {
  group: string;
  name: string;
  /** _Quand ?_ of a _Dépense_, when it isn't the one the group starts on. */
  timing?: "À date fixe";
  amount: string;
  frequency?: "weekly" | "yearly";
  /** Month of the year for a yearly line (1–12). */
  yearMonth?: string;
  dueDay?: string;
  pot?: string;
  endMonth?: string;
  automatic?: boolean;
  subscription?: boolean;
  rollover?: boolean;
  paidFromPot?: string;
};

/** Every line of the example world but Ordinateur; the loans come from step 2. */
const LINES: LineSpec[] = [
  {
    group: "Logement",
    name: "Loyer",
    amount: "780",
    dueDay: "5",
    automatic: true,
  },
  {
    group: "Logement",
    name: "Électricité",
    amount: "68",
    dueDay: "10",
    automatic: false,
  },
  { group: "Courses", name: "Courses", amount: "35", frequency: "weekly" },
  {
    group: "Transport",
    name: "Assurance auto",
    timing: "À date fixe",
    amount: "350",
    frequency: "yearly",
    yearMonth: "7",
    dueDay: "30",
    automatic: true,
    paidFromPot: "Provision assurance auto",
  },
  { group: "Transport", name: "Carburant", amount: "80" },
  {
    group: "Abonnements",
    name: "Téléphone",
    amount: "15,99",
    dueDay: "12",
    automatic: true,
    subscription: true,
  },
  {
    group: "Abonnements",
    name: "Netflix",
    amount: "13,49",
    dueDay: "15",
    automatic: true,
    subscription: true,
  },
  {
    group: "Abonnements",
    name: "Stockage en ligne",
    amount: "29,99",
    frequency: "yearly",
    yearMonth: "3",
    dueDay: "20",
    automatic: true,
    subscription: true,
  },
  { group: "Sorties", name: "Sorties", amount: "60" },
  { group: "Santé", name: "Coiffeur", amount: "25" },
  { group: "Animaux", name: "Animaux", amount: "40" },
  { group: "Cadeaux", name: "Cadeaux", amount: "120", rollover: true },
  {
    group: "Épargne",
    name: "Voyage",
    amount: "200",
    dueDay: "5",
    pot: "Voyage",
    endMonth: "2027-06",
  },
  {
    group: "Épargne",
    name: "Épargne générale",
    amount: "100",
    dueDay: "5",
    pot: "Épargne générale",
  },
  {
    group: "Épargne",
    name: "Provision assurance auto",
    amount: "29,17",
    dueDay: "28",
    pot: "Provision assurance auto",
  },
  { group: "Revenus", name: "Salaire", amount: "2400", dueDay: "5" },
  { group: "Revenus", name: "Titres-restaurant", amount: "180", dueDay: "5" },
];

const genreOf = ({ group, timing }: LineSpec) =>
  group === "Revenus"
    ? "Revenu"
    : group === "Épargne"
      ? "Épargne"
      : timing || group === "Logement" || group === "Abonnements"
        ? "Dépense à date fixe"
        : "Dépense au fil du mois";

/** At 320 px and at 200 %, a row breaks between words and stays in its bar. */
async function expectWordsWhole(page: Page) {
  const size = page.viewportSize();
  for (const width of [320, 195]) {
    await page.setViewportSize({ width, height: 844 });
    expect
      .soft(
        await page.evaluate(() => {
          const wrong: string[] = [];
          for (const row of document.querySelectorAll(
            "main .obj-bar, main [data-row]",
          )) {
            if (!row.checkVisibility()) continue;
            const edge = row.getBoundingClientRect();
            const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
            for (let n = walker.nextNode(); n; n = walker.nextNode()) {
              if (n.parentElement?.closest("label, .sr-only, .icon")) continue;
              for (const m of (n.textContent ?? "").matchAll(/[\p{L}\d]+/gu)) {
                const range = document.createRange();
                range.setStart(n, m.index);
                range.setEnd(n, m.index + m[0].length);
                const lines = new Set(
                  [...range.getClientRects()].map((r) => Math.round(r.top)),
                );
                const box = range.getBoundingClientRect();
                if (lines.size > 1) wrong.push(`${m[0]} is broken`);
                if (box.right > edge.right + 1) wrong.push(`${m[0]} is out`);
              }
            }
          }
          return wrong;
        }),
        `whole words at ${width}px`,
      )
      .toEqual([]);
  }
  if (size) await page.setViewportSize(size);
}

/** A line row: an option of Plan's listbox. */
const rowOf = (page: Page, name: string) =>
  page.getByRole("option", { name: new RegExp(`^${name},`) });

/** A line in setup step 3: a bar opening the line's sheet. */
const setupRowOf = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^${name},`) });

async function shoot(
  page: Page,
  name: string,
  widths: readonly number[] = [390, 1000, 1440],
) {
  const dir = shotsDir("web-plan");
  if (!dir) return skipShots(page);
  // Next's dev badge is not part of the app; arrival motion at its end state.
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const size = page.viewportSize();
  // Compact and expanded (and large, where Plan is list-detail).
  for (const width of widths) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.waitForTimeout(300);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${scheme}.png`,
        fullPage: true,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  if (size) await page.setViewportSize(size);
}

/**
 * Picks the month `ahead` months after the first one a picker offers (this
 * budget month) and returns it as the app writes it (_juin 2027_).
 */
async function monthAhead(select: Locator, ahead: number): Promise<string> {
  const options = await select.locator("option").evaluateAll((all) =>
    all
      .map((o) => ({
        value: (o as HTMLOptionElement).value,
        label: o.textContent ?? "",
      }))
      .filter((o) => o.value !== ""),
  );
  const option = options[ahead];
  if (!option) throw new Error(`No month ${ahead} months ahead`);
  await select.selectOption(option.value);
  return option.label.toLocaleLowerCase("fr-FR");
}

/** A loan of setup step 2, through its sheet. */
async function addLoan(
  page: Page,
  fields: {
    name: string;
    balance: string;
    monthly: string;
    dueDay: string;
    /** _Jusqu’à_, in months after this budget month. */
    monthsLeft: number;
  },
) {
  await page.getByRole("button", { name: "Prêt", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nom").fill(fields.name);
  await dialog.getByLabel("Reste à payer").fill(fields.balance);
  await dialog.getByLabel("Mensualité").fill(fields.monthly);
  await dialog.getByLabel("Prélevé le").selectOption(fields.dueDay);
  await monthAhead(dialog.getByLabel("Jusqu’à"), fields.monthsLeft);
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toBeHidden();
}

async function addPot(
  page: Page,
  fields: {
    name: string;
    balance: string;
    target?: string;
    /** The target's month, in months after this budget month. */
    monthsAhead?: number;
  },
): Promise<void> {
  await page
    .getByRole("main")
    .getByRole("button", { name: "Ajouter", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Une poche" }).click();
  const dialog = page.getByRole("dialog", { name: "Créer une poche" });
  await dialog.getByLabel("Nom").fill(fields.name);
  await dialog.getByLabel("Solde aujourd’hui").fill(fields.balance);
  if (fields.target) {
    await dialog.getByLabel("Objectif").fill(fields.target);
    await monthAhead(dialog.getByLabel("Mois"), fields.monthsAhead ?? 0);
  }
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("main").getByText(fields.name, { exact: true }).first(),
  ).toBeVisible();
}

/**
 * Fills Plan's locked line editor in setup step 3's dialog (WP-10): amount
 * first, then the name and the schedule, the rest behind _Plus d’options_;
 * _Ajouter au plan_ closes it.
 */
async function addLine(page: Page, line: LineSpec) {
  await page.getByRole("button", { name: "Autre ligne" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle ligne" });
  // The locked editor opens on its amount.
  await expect(dialog.getByLabel("Montant", { exact: true })).toBeFocused();
  await expect(dialog.getByRole("switch")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Plus d’options" }).click();
  // It opens on the first group; what the group says is chosen by hand.
  await dialog.getByLabel("Genre").selectOption({ label: genreOf(line) });
  await dialog.getByLabel("Groupe").selectOption({ label: line.group });
  await dialog.getByLabel("Montant", { exact: true }).fill(line.amount);
  await dialog.getByLabel("Nom", { exact: true }).fill(line.name);
  if (line.frequency) {
    await dialog
      .getByLabel("Quand", { exact: true })
      .selectOption(line.frequency);
  }
  if (line.yearMonth) {
    await dialog
      .getByLabel("Mois", { exact: true })
      .selectOption(line.yearMonth);
  }
  if (line.dueDay) {
    await dialog
      .getByLabel(/^(Prélevé|Reçu|Versé) le$/)
      .selectOption(line.dueDay);
  }
  if (line.automatic !== undefined) {
    await dialog
      .getByLabel("Noté", { exact: true })
      .selectOption(line.automatic ? "auto" : "manual");
  }
  if (line.pot) {
    await dialog.getByLabel("Vers la poche").selectOption({ label: line.pot });
  }
  await dialog.getByLabel("À partir de").selectOption(MONTH);
  if (line.endMonth) {
    await dialog.getByLabel("Jusqu’à").selectOption(line.endMonth);
  }
  if (line.subscription)
    await dialog.getByLabel("Abonnement").selectOption("yes");
  if (line.rollover)
    await dialog
      .getByLabel("Reporter le reste au mois suivant")
      .selectOption("yes");
  if (line.paidFromPot) {
    await dialog
      .getByLabel("Payé avec une poche")
      .selectOption({ label: line.paidFromPot });
  }
  await expect(
    dialog.getByRole("button", { name: "Enregistrer et ajouter" }),
  ).toBeVisible();
  if (line.name === "Loyer")
    await shoot(page, "setup-line-editor", [390, 1280]);
  await dialog.getByRole("button", { name: "Ajouter au plan" }).click();
  await expect(dialog).toBeHidden();
  await expect(setupRowOf(page, line.name)).toBeVisible();
}

test.describe
  .serial("the example plan entered by hand", () => {
    test.setTimeout(300_000);
    test.use({ actionTimeout: 15_000 });

    test("Premiers pas, its four steps", async ({ app: page }) => {
      // A fresh database: the first run opens Premiers pas (setup.md §
      // Entry points), from Plan and from `/` alike.
      await expect(page).toHaveURL("/setup/start-day");
      await page.goto("/");
      await expect(page).toHaveURL("/setup/start-day");

      // _Terminer plus tard_ really leaves: Home, empty, offers to start: nothing is saved yet.
      // The tab's store stays open from Premiers pas to the app.
      const tab = await storeTab(page);
      await page.getByRole("button", { name: "Terminer plus tard" }).click();
      await expect(page).toHaveURL("/");
      expect(await storeTab(page)).toBe(tab);
      await expect(
        page.getByText("Prépare ton premier mois", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Commencer les premiers pas" }),
      ).toBeVisible();
      await expectAccessible(page, "Home, before setup");
      // Plan, empty, offers it too.
      await page.goto("/plan");
      await expect(
        page.getByText("Commence par ce que tu gagnes."),
      ).toBeVisible();
      // The shell (desktop: the sidebar): Plan is the current page; Add opens /add.
      await expect(page.getByRole("link", { name: "Plan" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(
        page.getByRole("link", { name: "Accueil" }),
      ).not.toHaveAttribute("aria-current", "page");
      await expect(
        page.getByRole("link", { name: "Ajouter une dépense" }),
      ).toHaveAttribute("href", "/add");
      await expectAccessible(page, "Plan, empty");
      const planTab = await storeTab(page);
      await page
        .getByRole("link", { name: "Reprendre les premiers pas" })
        .click();
      await expect(page).toHaveURL("/setup/start-day");
      expect(await storeTab(page)).toBe(planTab);

      // Every destination is built (Réglages last, phase 6); an unknown
      // page says so in French (R5).
      await page.goto("/nulle-part");
      await expect(
        page.getByRole("heading", { name: "Cette page n’existe pas." }),
      ).toBeVisible();
      await expectAccessible(page, "not-found page");
      await page.goto("/setup/start-day");

      // Step 1 keeps the 5th.
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: /^Étape 1 sur 4, Quand commence ton mois/,
        }),
      ).toBeVisible();
      await expect(page.getByRole("radio", { name: "Le 5" })).toBeChecked();
      await expectAccessible(page, "setup step 1");
      await expectNoSidewaysScroll(page, "setup step 1");
      await expectNothingCutNarrow(page, "setup-step-1");
      await page.getByRole("button", { name: "Continuer" }).click();
      await expect(page).toHaveURL("/setup/accounts");

      // Step 2: the accounts with today's balances, the two loans.
      const balance = (name: string) =>
        page.getByRole("textbox", { name, exact: true });
      await balance("Compte courant").fill("1482,35");

      // A missing name says so under the field and keeps focus there (R14).
      await page
        .getByRole("button", { name: "Compte courant", exact: true })
        .click();
      const sheet = page.getByRole("dialog");
      await sheet.getByLabel("Nom").fill("");
      await sheet.getByRole("button", { name: "Enregistrer" }).click();
      await expect(sheet.getByLabel("Nom")).toBeFocused();
      await expect(sheet.getByLabel("Nom")).toHaveAccessibleDescription(
        "Donne un nom à ce compte",
      );
      await expectAccessible(page, "setup step 2, account sheet with errors");
      // Annuler with changes asks first (patterns § Leaving unsaved changes);
      // _Continuer l’édition_ and Escape go back to the sheet, values kept.
      await sheet.getByLabel("Solde aujourd’hui").fill("12");
      const discard = page.getByRole("alertdialog", {
        name: "Abandonner les modifications ?",
      });
      await sheet.getByRole("button", { name: "Annuler" }).click();
      await discard
        .getByRole("button", { name: "Continuer l’édition" })
        .click();
      await expect(discard).toBeHidden();
      await expect(sheet.getByLabel("Solde aujourd’hui")).toHaveValue("12");
      await page.keyboard.press("Escape");
      await expect(discard).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(discard).toBeHidden();
      await expect(sheet.getByLabel("Solde aujourd’hui")).toHaveValue("12");
      await sheet.getByRole("button", { name: "Annuler" }).click();
      await discard.getByRole("button", { name: "Abandonner" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);

      // The name opens Comptes' own form (WS-02): an account renamed there
      // still waits for _Continuer_.
      await page
        .getByRole("button", { name: "Compte épargne", exact: true })
        .click();
      await expect(balance("Compte épargne")).toBeFocused();
      await page
        .getByRole("button", { name: "Compte épargne", exact: true })
        .click();
      await sheet.getByLabel("Nom").fill("Livret A");
      await sheet.getByRole("button", { name: "Enregistrer" }).click();
      await expect(sheet).toBeHidden();
      await balance("Livret A").fill("6200");
      await page
        .getByRole("button", { name: "Titres-restaurant", exact: true })
        .click();
      await balance("Carte titres-restaurant").fill("143,50");
      await addLoan(page, {
        name: "Prêt auto",
        balance: "3240",
        monthly: "216",
        dueDay: "10",
        monthsLeft: 15, // mars 2028 from décembre 2026
      });
      await addLoan(page, {
        name: "Prêt étudiant",
        balance: "1235",
        monthly: "95",
        dueDay: "15",
        monthsLeft: 12, // décembre 2027
      });
      await expectNoSidewaysScroll(page, "setup step 2");
      await expectNothingCutNarrow(page, "setup-step-2");
      await expectWordsWhole(page);
      // S7: the loans under their own heading, a debt apart from the money.
      await expect(
        page.getByRole("region", { name: "Prêts" }).getByRole("listitem"),
      ).toHaveCount(2);
      await expectAccessible(page, "setup step 2, accounts and loans");
      await shoot(page, "setup-step-2");
      await page.getByRole("button", { name: "Continuer" }).click();
      await expect(page).toHaveURL("/setup/lines");

      // The pots aren't setup's: left for later, Comptes makes them, and
      // Home comes back to the same step.
      await expect(setupRowOf(page, "Prêt auto")).toBeVisible();
      await page.getByRole("button", { name: "Terminer plus tard" }).click();
      await expect(page).toHaveURL("/");
      await page.goto("/accounts");
      await addPot(page, {
        name: "Voyage",
        balance: "1800",
        target: "3000",
        monthsAhead: 6, // juin 2027 from décembre 2026
      });
      await addPot(page, { name: "Épargne générale", balance: "4080" });
      await addPot(page, {
        name: "Provision assurance auto",
        balance: "116,68",
        target: "350",
        monthsAhead: 7, // juillet 2027
      });
      await page.goto("/");
      await page
        .getByRole("link", { name: "Reprendre les premiers pas" })
        .click();
      await expect(page).toHaveURL("/setup/lines");

      // Step 3: every line but Ordinateur; the loans are already there.
      // The margin is pinned with the button (S1); below zero it says so in
      // words, never a minus on money (S4).
      const strip = page.locator("[data-pinned]").filter({ visible: true });
      await expect(strip).toContainText(/^Marge prévue pour un mois/);
      await expect(strip).toContainText("311 € de trop");
      await expect(strip).not.toContainText("−");
      await shoot(page, "setup-step-3-negative", [390, 1280]);
      for (const line of LINES) await addLine(page, line);
      await expect(strip).toContainText(/^Marge prévue pour un mois\d/);
      await expect(strip).not.toContainText("de trop");
      // A yearly line not due this month stays listed with its month (S3).
      const stockage = setupRowOf(page, "Stockage en ligne");
      await expect(stockage).toContainText("en mars");
      await expect(stockage).toContainText("29,99 €");
      await expect(stockage).toHaveAttribute("data-outline", "true");
      await expectAccessible(page, "setup step 3");
      await expectNoSidewaysScroll(page, "setup step 3");
      await expectNothingCutNarrow(page, "setup-step-3");
      await expectWordsWhole(page);
      await shoot(page, "setup-step-3");

      // Step 4: the balances, and the lines to come; those due today, the
      // budget month's first day, wait to be ticked.
      await page.getByRole("button", { name: "Continuer" }).click();
      await expect(page).toHaveURL("/setup/already");
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: /^Étape 4 sur 4, Ce qui reste à venir ce mois-ci$/,
        }),
      ).toBeVisible();
      // _Reste à dépenser aujourd’hui_ pinned with the buttons, ink
      // amount.display, the figure Home will show (S1).
      // (Step 3 stays in the DOM, hidden, while step 4 shows.)
      const last = page
        .locator("[data-pinned]")
        .filter({ hasText: "Reste à dépenser aujourd’hui" });
      await expect(last.locator(".text-amount-display")).toBeVisible();
      await expectAccessible(page, "setup step 4");
      await expectNoSidewaysScroll(page, "setup step 4");
      await expectNothingCutNarrow(page, "setup-step-4");
      await shoot(page, "setup-step-4");
      for (const box of await page.getByRole("checkbox").all()) {
        await box.check();
      }
      // 1 625,85 on the accounts + 2 580 − 1 517,65 of bills and savings
      // = 2 688,20 available, − 480 of spending lines = 2 208,20.
      await expect(last).toContainText("2 208,20 €");
      await page.getByRole("button", { name: "Commencer" }).click();
      // _Commencer_ lands on Home, on the same figure.
      await expect(page).toHaveURL("/");
      await expect(homeForecast(page)).toContainText("2 208,20 €");
    });

    test("Plan for décembre 2026 matches the fixture", async ({
      app: page,
    }) => {
      // The loans started with the month setup ran in: pin them to décembre
      // too, and to the example's last months.
      for (const [name, until] of [
        ["Prêt auto", "2028-03"],
        ["Prêt étudiant", "2027-12"],
      ] as const) {
        await rowOf(page, name).click();
        const editor = page.getByRole("region", { name: "Détail" });
        await editor.getByRole("button", { name: "Plus d’options" }).click();
        const start = editor.getByLabel("À partir de"),
          end = editor.getByLabel("Jusqu’à", { exact: true });
        if (
          (await start.inputValue()) !== MONTH ||
          (await end.inputValue()) !== until
        ) {
          await start.selectOption(MONTH);
          await end.selectOption(until);
          await editor.getByRole("button", { name: "Enregistrer" }).click();
          await expect(
            editor.getByRole("button", { name: "Enregistrer" }),
          ).toBeHidden();
        }
        await page.goto("/plan");
      }

      await page.goto(`/plan?month=${MONTH}`);
      const figures = page.locator(".plan-pocket");
      await expect(figures).toContainText("Marge prévue2 208,20 €");
      await expect(page.locator(".plan-heading")).toContainText([
        "Revenus",
        "Dépenses à date fixe",
        "Dépenses au fil du mois",
        "Épargne",
        "Mois après mois",
        "Mois après mois",
      ]);
      for (const [section, total] of [
        ["Revenus", "2 580 €"],
        ["Dépenses à date fixe", "1 188,48 €"],
        ["Dépenses au fil du mois", "480 €"],
        ["Épargne", "329,17 €"],
      ] as const) {
        await expect(
          page.getByRole("region", { name: section, exact: true }),
        ).toContainText(total);
      }
      await expect(rowOf(page, "Stockage en ligne")).toHaveCount(0);
      await page.setViewportSize({ width: 1440, height: 900 });
      const pane = page.getByRole("region", { name: "Détail" });
      await expect(pane).toContainText("Ce qui change");
      await expect(
        pane.getByRole("button", { name: /Stockage en ligne/ }),
      ).toContainText("29,99 €");
      await expect(
        pane
          .getByRole("group", { name: "Marge prévue, mois par mois" })
          .getByRole("button"),
      ).toHaveCount(13);
      // Courses: 35 € a week, 155 € in a 31-day budget month.
      await rowOf(page, "Courses").click();
      await expect(page.getByRole("region", { name: "Détail" })).toContainText(
        "par semaine, soit 155 € en décembre",
      );
      await page.goto(`/plan?month=${MONTH}`);
      await expect(figures).toBeVisible();
      await expect(rowOf(page, "Loyer")).toBeVisible();
      await expectAccessible(page, "Plan");
      await expectNoSidewaysScroll(page, "Plan");

      // The list is a listbox (R32): ↑/↓ move between rows, Enter opens the
      // editor with focus in it; Escape comes back to the row.
      await page.setViewportSize({ width: 1440, height: 900 });
      await rowOf(page, "Loyer").focus();
      await page.keyboard.press("ArrowDown");
      await expect(rowOf(page, "Électricité")).toBeFocused();
      // A keyboard-focused row draws the ring (WA1, RC2: no outline-none).
      expect(
        await rowOf(page, "Électricité").evaluate(
          (row) => getComputedStyle(row).outlineStyle,
        ),
      ).toBe("solid");
      await expect(page).toHaveURL(/line=/);
      await page.keyboard.press("Enter");
      const detail = page.getByRole("region", { name: "Détail" });
      // An existing line opens on its amount (P11).
      await expect(detail.getByLabel("Montant", { exact: true })).toBeFocused();
      await expectAccessible(page, "Plan, line selected");
      // Nothing changed: Escape closes it, as in Activité (WB-49).
      await page.keyboard.press("Escape");
      await expect(rowOf(page, "Électricité")).toBeFocused();
      await expect(page).not.toHaveURL(/line=/);
      await expect(detail.getByLabel("Montant", { exact: true })).toBeHidden();
      await expect(rowOf(page, "Électricité")).toBeFocused();
      await page.goto(`/plan?month=${MONTH}`);
      await expect(rowOf(page, "Loyer")).toBeVisible();
      await shoot(page, "plan");

      // A line open in the detail pane (list-detail from large).
      await rowOf(page, "Loyer").click();
      await page.getByRole("button", { name: "Plus d’options" }).click();
      await expect(
        page.getByRole("region", { name: "Détail" }).getByLabel("Nom", {
          exact: true,
        }),
      ).toHaveValue("Loyer");
      await shoot(page, "plan-detail");
    });

    // A weekly line on a day plans one occurrence per time that day falls in
    // the budget month (owner round, Task WW1): Wednesdays fall 4 times from
    // 5 December to 4 January, so 140 € instead of 155 €.
    test("Courses on Wednesdays: 140 € in décembre, then no fixed day again", async ({
      app: page,
    }) => {
      const figures = page.locator(".plan-pocket");
      const editor = page.getByRole("region", { name: "Détail" });
      const courses = rowOf(page, "Courses");
      const setDay = async (label: string, sentence: string) => {
        await page.goto(`/plan?month=${MONTH}`);
        await courses.click();
        const day = editor.getByLabel("Jour", { exact: true });
        await day.selectOption({ label });
        await expect(editor).toContainText(sentence);
      };
      const save = async (name: string) => {
        await editor.getByRole("button", { name: "Enregistrer" }).click();
        await expect(courses).toHaveAccessibleName(name);
      };

      await page.goto(`/plan?month=${MONTH}`);

      await expect(figures).toContainText("Marge prévue2 208,20 €");

      // _Jour_ shows under _Fréquence_, on _Pas de jour fixe_.
      await courses.click();
      await expect(editor.getByLabel("Jour", { exact: true })).toHaveValue("");

      await setDay("Mercredi", "par semaine, soit 140 € en décembre");
      await expectAccessible(page, "the line editor, Courses on Wednesdays");
      await shoot(page, "line-editor-wednesdays", [390, 1280]);
      // While the save is on its way, _Fréquence_ and _Jour_ are read-only
      // (patterns § Saving states): the store's write is held until checked.
      const release = await holdStoreWrites(page);
      await editor.getByRole("button", { name: "Enregistrer" }).click();
      for (const label of ["Quand", "Jour"]) {
        await expect(editor.getByLabel(label, { exact: true })).toHaveAttribute(
          "aria-readonly",
          "true",
        );
      }
      await release();
      await expect(courses).toHaveAccessibleName(
        "Courses, 140 euros prévus, 35 € chaque mercredi",
      );

      await page.goto(`/plan?month=${MONTH}`);
      await expect(courses).toContainText("140 €");
      await expect(courses).toContainText("35 € chaque mercredi");
      // 15,00 € less planned, 15,00 € more margin.

      await expect(figures).toContainText("Marge prévue2 223,20 €");
      await expectAccessible(page, "Plan, Courses on Wednesdays");
      await shoot(page, "plan-wednesdays", [390, 1280]);

      // The editor shows the stored day; back to no fixed day: 155 € again.
      await courses.click();
      await expect(editor.getByLabel("Jour", { exact: true })).toHaveValue("3");
      await setDay("Pas de jour fixe", "par semaine, soit 155 € en décembre");
      await save("Courses, 155 euros prévus, 35 € par semaine");
      await page.goto(`/plan?month=${MONTH}`);
      await expect(courses).toContainText("155 €");
      await expect(courses).toContainText("35 € par semaine");

      await expect(figures).toContainText("Marge prévue2 208,20 €");
    });

    test("changing expense timing preserves the weekly fields", async ({
      app: page,
    }) => {
      await page.goto("/plan");
      await page
        .getByRole("button", { name: "Ajouter une ligne au plan" })
        .click();
      await page
        .getByRole("menuitem", { name: "Dépense au fil du mois" })
        .click();
      const editor = page.getByRole("region", { name: "Détail" });
      await editor.getByLabel("Nom", { exact: true }).fill("Ménage");
      await editor.getByLabel("Montant", { exact: true }).fill("20");
      const frequency = editor.getByLabel("Quand", { exact: true });
      await frequency.selectOption("weekly");
      await editor.getByLabel("Jour", { exact: true }).selectOption("3");
      await editor.getByRole("button", { name: "Plus d’options" }).click();
      const kind = editor.getByLabel("Genre", { exact: true });
      await kind.selectOption("bill");
      await expect(frequency).toHaveValue("monthly");
      await expect(
        frequency.getByRole("option", { name: "Chaque semaine" }),
      ).toHaveCount(0);
      await editor.getByLabel("Prélevé le").selectOption("5");
      await kind.selectOption("spending");
      await expect(frequency).toHaveValue("weekly");
      await expect(editor.getByLabel("Jour", { exact: true })).toHaveValue("3");
      await kind.selectOption("income");
      await kind.selectOption("bill");
      await expect(editor.getByLabel("Prélevé le")).toHaveValue("5");
      await expect(editor.getByLabel("Nom", { exact: true })).toHaveValue(
        "Ménage",
      );
    });

    test("a line added from a group starts with its group and timing", async ({
      app: page,
    }) => {
      for (const [group, kind] of [
        ["Logement", "bill"],
        ["Sorties", "spending"],
        ["Revenus", "income"],
      ] as const) {
        await page.goto("/plan");
        await page
          .getByRole("button", { name: "Ajouter une ligne au plan" })
          .click();
        await page.getByRole("menuitem", { name: "Groupes" }).click();
        await page
          .getByRole("button", { name: `Plus d’actions pour ${group}` })
          .click();
        await page.getByRole("menuitem", { name: "Ajouter une ligne" }).click();
        const editor = page.getByRole("region", { name: "Détail" });
        await expect(
          editor.getByLabel("Groupe").locator("option:checked"),
        ).toContainText(group);
        await editor.getByRole("button", { name: "Plus d’options" }).click();
        await expect(editor.getByLabel("Genre")).toHaveValue(kind);
      }
    });

    test("a one-line group's actions through its row and its editor", async ({
      app: page,
    }) => {
      await page.goto(`/plan?month=${MONTH}`);
      await expect(
        page.getByRole("button", { name: "Plus d’actions pour Sorties" }),
      ).toHaveCount(0);
      await rowOf(page, "Sorties").click({ button: "right" });
      const menu = page.getByRole("menu");
      await expect(menu.getByRole("group", { name: "Groupe" })).toBeVisible();
      await expect(menu.getByRole("menuitem")).toHaveText([
        /Voir les opérations$/,
        /Ajouter une dépense$/,
        /Prendre sur une autre ligne$/,
        /Pas ce mois-ci$/,
        /Renommer$/,
        /Dupliquer$/,
        /Archiver la ligne$/,
        /Modifier le groupe$/,
        /Ajouter une ligne$/,
        /Monter$/,
        /Descendre$/,
        /Archiver le groupe$/,
        /Supprimer la ligne$/,
      ]);
      await expectAccessible(page, "a one-line group's menu");
      await shoot(page, "plan-one-line-menu", [1280]);
      await page.keyboard.press("Escape");
      await expect(rowOf(page, "Sorties")).toBeFocused();
      await expect(page.getByRole("menu")).toHaveCount(0);

      // _Modifier le groupe_ from the editor's ⋮.
      await rowOf(page, "Sorties").click();
      const editor = page.getByRole("region", { name: "Détail" });
      await expect(page.getByRole("menu")).toHaveCount(0);
      await editor.getByRole("button", { name: "Plus d’actions" }).click();
      await expect(
        editor.getByRole("menu").getByRole("group", { name: "Groupe" }),
      ).toBeVisible();
      await editor
        .getByRole("menuitem", { name: "Modifier le groupe" })
        .click();
      await expect(
        page.getByRole("dialog", { name: "Modifier le groupe" }),
      ).toBeVisible();
    });

    test("Loyer at 0 in janvier 2027 only", async ({ app: page }) => {
      await page.goto("/plan?month=2027-01");
      await rowOf(page, "Loyer").click();
      const editor = page.getByRole("region", { name: "Détail" });
      await expect(
        editor.getByRole("radio", { name: "Dès janvier" }),
      ).toHaveCount(0);
      await editor.getByLabel("Montant", { exact: true }).fill("700");
      await expect(
        editor.getByRole("radio", { name: "Dès janvier" }),
      ).toBeVisible();
      // Zero skips the month: no scope to choose, none that would do nothing.
      await editor.getByLabel("Montant", { exact: true }).fill("0");
      await expect(editor.getByRole("radiogroup")).toHaveCount(0);
      await expectAccessible(page, "monthly amount");
      await shoot(page, "override-loyer", [390, 1280]);
      await editor.getByRole("button", { name: "Enregistrer" }).click();
      await expect(rowOf(page, "Loyer")).toHaveAccessibleName(/^Loyer, 0 euro/);
      await expect(rowOf(page, "Loyer")).toBeFocused();
      await page.goto("/plan?month=2027-02");
      await expect(rowOf(page, "Loyer")).toHaveAccessibleName(
        /^Loyer, 780 euros/,
      );
    });

    // RC25, WP-14: Plan and its page Abonnements share the list-detail
    // grid, so the title and the 430px pocket don't move between them.
    test("at 1440 Plan and Abonnements share one geometry", async ({
      app: page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      // At rest: no arrival transform in the boxes.
      await page.emulateMedia({ reducedMotion: "reduce" });
      const measure = async () => {
        const pocket = page.locator("main .obj-pocket:visible").first();
        await expect(pocket).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        // Read a single layout. The scrollbar can appear between separate
        // measurements, shifting both the page centre and the pocket.
        return pocket.evaluate((element) => {
          const h1 = Array.from(document.querySelectorAll("main h1")).find(
            (heading) => heading.getBoundingClientRect().width > 0,
          );
          if (!h1) throw new Error("Missing page title");
          // Use the first letter. The month button pads its text.
          const walk = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT, {
            acceptNode: (n) =>
              n.textContent?.trim()
                ? NodeFilter.FILTER_ACCEPT
                : NodeFilter.FILTER_SKIP,
          });
          const text = walk.nextNode();
          if (!text) throw new Error("Empty page title");
          const range = document.createRange();
          range.selectNodeContents(text);
          const title = range.getBoundingClientRect();
          const rect = element.getBoundingClientRect();
          if (!rect.width || !title.width) throw new Error("Undrawn geometry");
          const centre = document.documentElement.clientWidth / 2;
          return {
            title: Math.round(title.x - centre),
            pocket: Math.round(rect.x - centre),
            width: Math.round(rect.width),
          };
        });
      };
      await page.goto(`/plan?month=${MONTH}`);
      await expect(page.locator(".plan-pocket")).toContainText("Marge prévue");
      const plan = await measure();
      await page.goto("/subscriptions");
      await expect(
        page.getByRole("slider", { name: "Mois par mois" }),
      ).toBeVisible();
      const subscriptions = await measure();
      // One column: the pocket starts on the same x at the same 430px.
      expect(subscriptions.pocket).toBe(plan.pocket);
      expect(subscriptions.width).toBe(plan.width);
      expect(plan.width).toBeLessThanOrEqual(430);
      // The titles start on the same x (RC25, WP-14).
      expect(Math.abs(plan.title - subscriptions.title)).toBeLessThanOrEqual(1);
      // From medium the rail lists Abonnements: no row for it in the plan.
      await page.goto(`/plan?month=${MONTH}`);
      await expect(
        page
          .getByRole("main")
          .getByRole("link", { name: "Abonnements", exact: true }),
      ).toBeHidden();
      await page.goto("/plan?archived=1");
      await expect(page.getByRole("link", { name: "Retour" })).toBeHidden();
    });
  });
