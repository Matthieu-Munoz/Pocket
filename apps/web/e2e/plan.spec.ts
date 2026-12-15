// The example world's plan, entered by hand through Premiers pas (steps 1 to
// 5), then read back in Plan for décembre 2026 (phase plan, Task P3).
//
// The app reads today from the real clock; every line is pinned to start in
// décembre 2026 (_À partir de_) and the checks read `?month=2026-12`, so the
// figures don't depend on the day the suite runs. Pickers that only offer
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

/** A line row: an option of Plan's listbox. */
const rowOf = (page: Page, name: string) =>
  page.getByRole("option", { name: new RegExp(`^${name},`) });

/** A line row in setup step 5: a button opening the line's sheet. */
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

async function addAccount(
  page: Page,
  chip: string,
  fields: {
    name?: string;
    balance: string;
    monthly?: string;
    dueDay?: string;
    /** _Jusqu’à_, in months after this budget month. */
    monthsLeft?: number;
  },
) {
  await page.getByRole("button", { name: chip, exact: true }).click();
  const dialog = page.getByRole("dialog");
  if (fields.name) await dialog.getByLabel("Nom").fill(fields.name);
  const loan = fields.monthly !== undefined;
  await dialog
    .getByLabel(loan ? "Reste à payer" : "Solde aujourd’hui")
    .fill(fields.balance);
  if (loan) {
    await dialog.getByLabel("Mensualité").fill(fields.monthly ?? "");
    await dialog.getByLabel("Prélevé le").selectOption(fields.dueDay ?? "");
    await monthAhead(dialog.getByLabel("Jusqu’à"), fields.monthsLeft ?? 0);
  }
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
): Promise<string | null> {
  await page.getByRole("button", { name: "Créer une poche" }).click();
  const dialog = page.getByRole("dialog", { name: "Créer une poche" });
  await dialog.getByLabel("Nom").fill(fields.name);
  await dialog.getByLabel("Solde aujourd’hui").fill(fields.balance);
  let month: string | null = null;
  if (fields.target) {
    await dialog.getByLabel("Objectif").fill(fields.target);
    month = await monthAhead(
      dialog.getByLabel("Mois"),
      fields.monthsAhead ?? 0,
    );
  }
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toBeHidden();
  // The nested pot row: one button, named by its sentence.
  await expect(
    page.getByRole("button", {
      name: new RegExp(`^Poche ${fields.name}, dans `),
    }),
  ).toBeVisible();
  return month;
}

async function setSwitch(
  form: Locator,
  label: string,
  on: boolean | undefined,
) {
  if (on === undefined) return;
  await form
    .getByRole("switch", { name: new RegExp(`^${label}`) })
    .setChecked(on);
}

/** Fills the quick line form (setup step 5) and saves it. */
async function addLine(page: Page, line: LineSpec) {
  await page
    .getByRole("button", { name: `Ajouter une ligne dans ${line.group}` })
    .click();
  const dialog = page.getByRole("dialog");
  if (line.timing) {
    // The radio's name goes on with its helper.
    await dialog
      .getByRole("radio", { name: new RegExp(`^${line.timing}`) })
      .check();
  }
  await dialog.getByLabel("Nom", { exact: true }).fill(line.name);
  await dialog.getByLabel("Montant", { exact: true }).fill(line.amount);
  if (line.frequency) {
    await dialog.getByLabel("Fréquence").selectOption(line.frequency);
  }
  if (line.yearMonth) {
    await dialog
      .getByLabel("Mois", { exact: true })
      .selectOption(line.yearMonth);
  }
  if (line.dueDay) {
    await dialog.getByLabel(/^(Prélevé|Reçu|Versé) le$/).fill(line.dueDay);
  }
  if (line.pot) {
    await dialog.getByLabel("Vers la poche").selectOption({ label: line.pot });
  }
  await dialog.getByRole("button", { name: "Plus d’options" }).click();
  await dialog.getByLabel("À partir de").selectOption(MONTH);
  if (line.endMonth) {
    await dialog.getByLabel("Jusqu’à").selectOption(line.endMonth);
  }
  await setSwitch(dialog, "Automatique", line.automatic);
  if (line.subscription)
    await expect(
      dialog.getByRole("switch", { name: /^Abonnement/ }),
    ).toBeChecked();
  await setSwitch(dialog, "Reporter le reste au mois suivant", line.rollover);
  if (line.paidFromPot) {
    await setSwitch(dialog, "Payé avec une poche", true);
    await dialog
      .getByLabel("Poche", { exact: true })
      .selectOption({ label: line.paidFromPot });
  }
  await dialog
    .getByRole("button", { name: "Enregistrer", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(setupRowOf(page, line.name)).toBeVisible();
}

test.describe
  .serial("the example plan entered by hand", () => {
    test.setTimeout(300_000);
    test.use({ actionTimeout: 15_000 });

    test("Premiers pas, steps 1 to 5", async ({ app: page }) => {
      // A fresh database: the first run opens Premiers pas (setup.md §
      // Entry points), from Plan and from `/` alike.
      await expect(page).toHaveURL("/setup/start-day");
      await page.goto("/");
      await expect(page).toHaveURL("/setup/start-day");

      // _Terminer plus tard_ really leaves: Home, empty, offers to resume.
      // The tab's store stays open from Premiers pas to the app.
      const tab = await storeTab(page);
      await page.getByRole("button", { name: "Terminer plus tard" }).click();
      await expect(page).toHaveURL("/");
      expect(await storeTab(page)).toBe(tab);
      await expect(
        page.getByText("Prépare ton premier mois", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Reprendre les premiers pas" }),
      ).toBeVisible();
      await expectAccessible(page, "Home, before setup");
      // Plan, empty, offers it too.
      await page.goto("/plan");
      await expect(
        page.getByRole("heading", { name: "Ton plan est vide" }),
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
          // Six steps; five on the budget month's first day (the 5th).
          name: /^Étape 1 sur [56], Quand commence ton mois/,
        }),
      ).toBeVisible();
      await expect(page.getByRole("radio", { name: "Le 5" })).toBeChecked();
      await expectAccessible(page, "setup step 1");
      await expectNoSidewaysScroll(page, "setup step 1");
      await expectNothingCutNarrow(page, "setup-step-1");
      await page.getByRole("button", { name: "Continuer" }).click();
      await expect(page).toHaveURL("/setup/accounts");

      // Step 2: the accounts with today's balances, the two loans.
      await expect(
        page.getByRole("button", { name: "Continuer" }),
      ).toBeDisabled();
      await addAccount(page, "Compte courant", { balance: "1482,35" });
      await expect(page.getByText("par défaut", { exact: true })).toBeVisible();

      // A missing name says so under the field and keeps focus there (R14).
      await page.getByRole("button", { name: "Espèces", exact: true }).click();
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

      await addAccount(page, "Compte épargne", {
        name: "Livret A",
        balance: "6200",
      });
      await addAccount(page, "Titres-restaurant", { balance: "143,50" });
      await addAccount(page, "Prêt", {
        name: "Prêt auto",
        balance: "3240",
        monthly: "216",
        dueDay: "10",
        monthsLeft: 15, // mars 2028 from décembre 2026
      });
      await addAccount(page, "Prêt", {
        name: "Prêt étudiant",
        balance: "1235",
        monthly: "95",
        dueDay: "15",
        monthsLeft: 12, // décembre 2027
      });
      for (const name of [
        "Livret A",
        "Carte titres-restaurant",
        "Prêt auto",
        "Prêt étudiant",
      ]) {
        await expect(
          page.getByRole("button", { name: `Modifier le solde de ${name}` }),
        ).toBeVisible();
      }
      await expectNoSidewaysScroll(page, "setup step 2");
      await expectNothingCutNarrow(page, "setup-step-2");
      // S7: the loans under their own heading, a debt apart from the money.
      await expect(
        page.getByRole("region", { name: "Prêts" }).getByRole("listitem"),
      ).toHaveCount(2);
      await expectAccessible(page, "setup step 2, accounts and loans");
      await shoot(page, "setup-step-2");
      await page.getByRole("button", { name: "Continuer" }).click();
      await expect(page).toHaveURL("/setup/pots");

      // Step 3: the pots nested in Livret A, what's left unassigned as
      // the last row (setup.md § Step 3, A1).
      const voyageMonth = await addPot(page, {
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
      const livret = page.getByRole("region", { name: "Livret A" });
      await expect(livret).toContainText("Compte épargne, 3 poches");
      await expect(livret).toContainText("6 200,00 €");
      await expect(
        livret.getByRole("listitem").filter({ hasText: "Poche " }),
      ).toHaveCount(3);
      await expect(livret.getByRole("listitem").last()).toContainText(
        "Non attribué",
      );
      await expect(livret.getByRole("listitem").last()).toContainText(
        "203,32 €",
      );
      await expect(
        page.getByText(
          `1 800,00 € sur 3 000 € (objectif ${(voyageMonth ?? "").split(" ")[0]}`,
        ),
      ).toBeVisible();
      await expectAccessible(page, "setup step 3");
      await expectNoSidewaysScroll(page, "setup step 3");
      await expectNothingCutNarrow(page, "setup-step-3");
      await shoot(page, "setup-step-3");
      await page.getByRole("button", { name: "Continuer" }).click();
      await expect(page).toHaveURL("/setup/groups");

      // Step 4: the ten starter groups, checked, and Prêts from step 2.
      const groups = page.getByRole("checkbox");
      await expect(groups).toHaveCount(11);
      for (const box of await groups.all()) await expect(box).toBeChecked();
      // The name opens the editor; only the box toggles.
      await page.getByRole("button", { name: "Logement", exact: true }).click();
      await expect(
        page.getByRole("dialog", { name: "Modifier le groupe" }),
      ).toBeVisible();
      await expectAccessible(page, "setup step 4, group editor");
      // Escape with changes asks; Escape again keeps editing.
      const groupEditor = page.getByRole("dialog", {
        name: "Modifier le groupe",
      });
      await groupEditor.getByLabel("Nom").fill("Logement et charges");
      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("alertdialog", {
          name: "Abandonner les modifications ?",
        }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(groupEditor.getByLabel("Nom")).toHaveValue(
        "Logement et charges",
      );
      await groupEditor.getByRole("button", { name: "Annuler" }).click();
      await page
        .getByRole("alertdialog", { name: "Abandonner les modifications ?" })
        .getByRole("button", { name: "Abandonner" })
        .click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expectAccessible(page, "setup step 4");
      await expectNoSidewaysScroll(page, "setup step 4");
      await expectNothingCutNarrow(page, "setup-step-4");
      await page.getByRole("button", { name: "Continuer" }).click();
      await expect(page).toHaveURL("/setup/lines");

      // Step 5: every line but Ordinateur; the loans are already there.
      await expect(setupRowOf(page, "Prêt auto")).toBeVisible();
      await expect(
        page.getByText("Sans revenu prévu, le reste à dépenser sera négatif."),
      ).toBeVisible();
      // The margin is a Result strip pinned with the buttons (S1); below
      // zero it says so in words, never a minus on money (S4).
      const strip = page.locator("[data-pinned]");
      await expect(strip).toContainText(/^Marge prévue en /);
      await expect(strip).toContainText("de plus que les revenus prévus");
      await expect(strip).not.toContainText("−");
      await shoot(page, "setup-step-5-negative", [390, 1280]);
      for (const line of LINES) await addLine(page, line);
      await expect(
        page.getByText("Sans revenu prévu, le reste à dépenser sera négatif."),
      ).toBeHidden();
      await expect(strip).toContainText(/^Marge prévue en [^\d]+\d/);
      await expect(strip).not.toContainText("de plus que les revenus prévus");
      // A yearly line not due this month stays listed with its month (S3).
      await expect(setupRowOf(page, "Stockage en ligne")).toContainText(
        "29,99 € · en mars",
      );
      await expectAccessible(page, "setup step 5");
      await expectNoSidewaysScroll(page, "setup step 5");
      await expectNothingCutNarrow(page, "setup-step-5");
      await shoot(page, "setup-step-5");

      // Step 6, _Avant Pocket_, unless today starts the budget month (then
      // step 5 is the last and says _Commencer_): passed, nothing recorded.
      await page
        .getByRole("button", { name: /^(Continuer|Commencer)$/ })
        .click();
      await expect(page).toHaveURL(/:\d+\/(setup\/already)?$/);
      if (page.url().endsWith("/setup/already")) {
        await expect(
          page.getByRole("heading", {
            level: 1,
            name: /^Étape 6 sur 6, Ce qui s’est déjà passé ce mois-ci$/,
          }),
        ).toBeVisible();
        // _Reste à dépenser aujourd’hui_ pinned with the buttons, ink
        // amount.display, the figure Home will show (S1).
        // (Step 5 stays in the DOM, hidden, while step 6 shows.)
        const strip6 = page
          .locator("[data-pinned]")
          .filter({ hasText: "Reste à dépenser aujourd’hui" });
        await expect(strip6).toContainText(/^Reste à dépenser aujourd’hui/);
        await expect(strip6.locator(".text-amount-display")).toBeVisible();
        await expectAccessible(page, "setup step 6");
        await expectNoSidewaysScroll(page, "setup step 6");
        await expectNothingCutNarrow(page, "setup-step-6");
        await shoot(page, "setup-step-6");
        // S9: the total shared out by line, counting down.
        const total = page.getByLabel("Déjà dépensé au quotidien");
        await total.fill("276,70");
        await page.getByRole("button", { name: "Détailler par ligne" }).click();
        await expect(page.getByText(/^276,70.€ à répartir$/)).toBeVisible();
        const courses = page.getByLabel("Courses", { exact: true });
        await expect(courses).toHaveAttribute("placeholder", "sur 155");
        await courses.fill("276,70");
        await expect(page.getByText(/^0.€ à répartir$/)).toBeVisible();
        await courses.fill("296,70");
        await expect(page.getByText(/^20.€ de trop$/)).toBeVisible();
        await expectAccessible(page, "setup step 6, by line");
        await shoot(page, "setup-step-6-by-line");
        await page.getByRole("button", { name: "Passer" }).click();
      }
      // _Commencer_ and _Passer_ land on Home.
      await expect(page).toHaveURL("/");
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
        await editor.getByLabel("À partir de").selectOption(MONTH);
        await editor.getByLabel("Jusqu’à").selectOption(until);
        await editor.getByRole("button", { name: "Enregistrer" }).click();
        await page.goto("/plan");
      }

      await page.goto(`/plan?month=${MONTH}`);
      const figures = page.getByRole("region", { name: /^Plan de décembre/ });
      await expect(figures).toContainText("Revenus prévus2 580 €");
      await expect(figures).toContainText("Dépenses prévues− 1 997,65 €");
      await expect(figures).toContainText("Marge prévue582,35 €");

      // Banded by kind (P2): the subtotals add up to the receipt (a first
      // month: Cadeaux plans 120 €, no carry).
      await expect(
        page
          .getByRole("heading", { level: 2 })
          .filter({ hasText: /prévus\.$/ }),
      ).toHaveText([
        // Revenus and Épargne hold one group of their name: the band shows
        // alone, with the group's chevron (audit question 8); the heading is
        // then the row's button, its subtotal beside it.
        "Revenus, 2580 euros prévus.",
        "Dépenses à date fixe1 188,48 €Dépenses à date fixe, 1188 euros 48 prévus.",
        "Épargne, 329 euros 17 prévus.",
        "Dépenses au fil du mois480 €Dépenses au fil du mois, 480 euros prévus.",
      ]);
      await expect(
        page.getByText("329,17 €", { exact: true }).first(),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { level: 3, name: /^Revenus,/ }),
      ).toHaveCount(0);
      const revenus = page.getByRole("button", {
        name: "Revenus, 2580 euros prévus.",
      });
      await expect(revenus).toHaveAttribute("aria-expanded", "true");
      await expect(
        page.getByRole("button", { name: "Plus d’actions pour Revenus" }),
      ).toBeVisible();
      // A one-line group is one row, no header (P4); two rows, a header.
      await expect(
        page.getByRole("heading", { level: 3, name: /^Sorties,/ }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("heading", { level: 3, name: /^Transport, 2 lignes/ }),
      ).toBeVisible();
      // A yearly line not due in décembre stays listed, counted nowhere (S3).
      await expect(rowOf(page, "Stockage en ligne")).toContainText(
        "29,99 € · en mars",
      );
      await expect(rowOf(page, "Stockage en ligne")).toHaveAccessibleName(
        "Stockage en ligne, 29 euros 99 prévus en mars, pas ce mois-ci.",
      );
      // Nothing selected from large: a quiet pane, no figures (P8).
      await page.setViewportSize({ width: 1440, height: 900 });
      const pane = page.getByRole("region", { name: "Détail" });
      await expect(pane).toContainText("Choisis une ligne pour la modifier");
      await expect(pane).not.toContainText("€");

      // Courses: 35 € a week, 155 € in a 31-day budget month.
      await rowOf(page, "Courses").click();
      await expect(page.getByRole("region", { name: "Détail" })).toContainText(
        "35 € chaque semaine, soit 155 € en décembre",
      );
      await page.goto(`/plan?month=${MONTH}`);
      await expect(figures).toBeVisible();
      await expect(rowOf(page, "Loyer")).toBeVisible();
      await expectAccessible(page, "Plan");
      await expectNoSidewaysScroll(page, "Plan");

      // The list is a listbox (R32): ↑/↓ move between rows, Enter opens the
      // editor with focus in it; from large, Escape comes back to the row.
      await page.setViewportSize({ width: 1440, height: 900 });
      await rowOf(page, "Loyer").focus();
      await page.keyboard.press("ArrowDown");
      await expect(rowOf(page, "Électricité")).toBeFocused();
      await expect(page).toHaveURL(/line=/);
      await page.keyboard.press("Enter");
      const detail = page.getByRole("region", { name: "Détail" });
      // An existing line opens on its amount (P11).
      await expect(detail.getByLabel("Montant", { exact: true })).toBeFocused();
      await expectAccessible(page, "Plan, line selected");
      await page.keyboard.press("Escape");
      await expect(rowOf(page, "Électricité")).toBeFocused();
      await expect(rowOf(page, "Électricité")).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await page.goto(`/plan?month=${MONTH}`);
      await expect(rowOf(page, "Loyer")).toBeVisible();
      await shoot(page, "plan");

      // A line open in the detail pane (list-detail from large).
      await rowOf(page, "Loyer").click();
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
      const figures = page.getByRole("region", { name: /^Plan de décembre/ });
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
      await expect(figures).toContainText("Dépenses prévues− 1 997,65 €");
      await expect(figures).toContainText("Marge prévue582,35 €");

      // _Jour_ shows under _Fréquence_, on _Pas de jour fixe_.
      await courses.click();
      await expect(editor.getByLabel("Jour", { exact: true })).toHaveValue("");

      await setDay(
        "Mercredi",
        "35 € chaque mercredi, soit 140 € en décembre (4 mercredis)",
      );
      await expectAccessible(page, "the line editor, Courses on Wednesdays");
      await shoot(page, "line-editor-wednesdays", [390, 1280]);
      // While the save is on its way, _Fréquence_ and _Jour_ are read-only
      // (patterns § Saving states): the store's write is held until checked.
      const release = await holdStoreWrites(page);
      await editor.getByRole("button", { name: "Enregistrer" }).click();
      for (const label of ["Fréquence", "Jour"]) {
        await expect(editor.getByLabel(label, { exact: true })).toHaveAttribute(
          "aria-readonly",
          "true",
        );
      }
      await release();
      await expect(courses).toHaveAccessibleName(
        "Courses, 140 euros prévus, 35 euros chaque mercredi.",
      );

      await page.goto(`/plan?month=${MONTH}`);
      await expect(courses).toContainText("140 €");
      await expect(courses).toContainText("35 € chaque mercredi");
      // 15,00 € less planned, 15,00 € more margin.
      await expect(figures).toContainText("Dépenses prévues− 1 982,65 €");
      await expect(figures).toContainText("Marge prévue597,35 €");
      await expectAccessible(page, "Plan, Courses on Wednesdays");
      await shoot(page, "plan-wednesdays", [390, 1280]);

      // The editor shows the stored day; back to no fixed day: 155 € again.
      await courses.click();
      await expect(editor.getByLabel("Jour", { exact: true })).toHaveValue("3");
      await setDay(
        "Pas de jour fixe",
        "35 € chaque semaine, soit 155 € en décembre",
      );
      await save("Courses, 155 euros prévus, 35 euros par semaine.");
      await page.goto(`/plan?month=${MONTH}`);
      await expect(courses).toContainText("155 €");
      await expect(courses).toContainText("35 € par semaine");
      await expect(figures).toContainText("Dépenses prévues− 1 997,65 €");
      await expect(figures).toContainText("Marge prévue582,35 €");
    });

    test("one Dépense: à date fixe or au fil du mois, there and back", async ({
      app: page,
    }) => {
      await page.goto(`/plan?month=${MONTH}`);
      await page
        .getByRole("button", { name: "Ajouter une ligne dans Sorties" })
        .click();
      const editor = page.getByRole("region", { name: "Détail" });
      const fixed = editor.getByRole("radio", { name: /^À date fixe/ });
      const flowing = editor.getByRole("radio", { name: /^Au fil du mois/ });
      const frequency = editor.getByLabel("Fréquence");
      const weekly = frequency.getByRole("option", { name: "Chaque semaine" });
      await editor.getByLabel("Nom", { exact: true }).fill("Ménage");
      await editor.getByLabel("Montant", { exact: true }).fill("20");
      await expect(flowing).toBeChecked();
      await expect(editor.getByLabel("Prélevé le")).toHaveCount(0);
      await frequency.selectOption("weekly");
      await editor.getByLabel("Jour").selectOption("3");

      // À date fixe has no week: the month takes its place.
      await fixed.check();
      await expect(weekly).toHaveCount(0);
      await expect(frequency).toHaveValue("monthly");
      await editor.getByLabel("Prélevé le").fill("5");
      await expect(
        editor.getByRole("switch", { name: "Abonnement" }),
      ).toBeVisible();

      // There and back: the week, the day typed, the name and the amount.
      await flowing.check();
      await expect(frequency).toHaveValue("weekly");
      await expect(editor.getByLabel("Jour")).toHaveValue("3");
      await editor.getByRole("radio", { name: "Revenu", exact: true }).check();
      await expect(
        editor.getByRole("radiogroup", { name: /^Quand/ }),
      ).toHaveCount(0);
      await editor.getByRole("radio", { name: "Dépense", exact: true }).check();
      await expect(flowing).toBeChecked();
      await fixed.check();
      await expect(editor.getByLabel("Prélevé le")).toHaveValue("5");
      await expect(editor.getByLabel("Nom", { exact: true })).toHaveValue(
        "Ménage",
      );
      await expect(editor.getByLabel("Montant", { exact: true })).toHaveValue(
        /^20/,
      );
      await expectAccessible(page, "a new line, à date fixe");
      await shoot(page, "line-editor-a-date-fixe", [390, 1280]);
    });

    // A line added from a group starts in that group (owner round, plan-group):
    // the row under the group, then the group's ⋮. Logement is the first
    // group, so Sorties proves the group isn't just the default.
    test("a line added from a group opens on that group", async ({
      app: page,
    }) => {
      const editor = page.getByRole("region", { name: "Détail" });
      const opensOn = async (group: string, kind: string) => {
        const select = editor.getByLabel("Groupe");
        const value = await select
          .getByRole("option", { name: group, exact: true })
          .getAttribute("value");
        await expect(select).toHaveValue(value ?? "");
        await expect(
          editor.getByRole("radio", { name: new RegExp(`^${kind}`) }),
        ).toBeChecked();
      };
      for (const [group, timing] of [
        ["Logement", "À date fixe"],
        ["Sorties", "Au fil du mois"],
      ] as const) {
        await page.goto(`/plan?month=${MONTH}`);
        await page
          .getByRole("button", { name: `Ajouter une ligne dans ${group}` })
          .click();
        // plan.md § Fields by kind: a new line starts from its group.
        await opensOn(group, timing);
      }
      // A group with a header has its own ⋮ with _Ajouter une ligne_.
      await page.goto(`/plan?month=${MONTH}`);
      await page
        .getByRole("button", { name: "Plus d’actions pour Logement" })
        .click();
      await page.getByRole("menuitem", { name: "Ajouter une ligne" }).click();
      await opensOn("Logement", "À date fixe");
      await page.goto(`/plan?month=${MONTH}`);
      await page
        .getByRole("button", { name: "Ajouter une ligne dans Revenus" })
        .click();
      await opensOn("Revenus", "Revenu");
      await expectAccessible(page, "a new line in Revenus");
    });

    // A one-line group has no header, so no ⋮ of its own (P4): its actions
    // are in the editor's menu, under _Groupe_, which the row's right-click
    // opens too.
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
        /Archiver la ligne$/,
        /Modifier le groupe$/,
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

    test("Changer pour un mois: Loyer at 0 in janvier 2027", async ({
      app: page,
    }) => {
      await page.goto(`/plan?month=${MONTH}`);
      await rowOf(page, "Loyer").click();
      await page.getByRole("button", { name: "Changer pour un mois" }).click();
      const dialog = page.getByRole("dialog");
      // The result, pinned above the buttons (P15): the usual amount while
      // the field is empty, the month named with its year (not this one).
      const strip = dialog.locator("[data-footer]");
      await dialog.getByLabel("Mois").selectOption("2027-01");
      await expect(strip).toContainText("Loyer : 780 € en janvier 2027");
      await dialog.getByLabel("Montant").fill("0");
      await expect(strip).toContainText(
        "Loyer : 0 € en janvier 2027 au lieu de 780 €",
      );
      await expectAccessible(page, "the override sheet with its result");
      await shoot(page, "override-loyer", [390, 1280]);
      // Annuler asks; _Continuer l’édition_ comes back with the values kept.
      await dialog.getByRole("button", { name: "Annuler" }).click();
      await page
        .getByRole("alertdialog", { name: "Abandonner les modifications ?" })
        .getByRole("button", { name: "Continuer l’édition" })
        .click();
      await expect(dialog.getByLabel("Montant")).toHaveValue("0");
      await expect(dialog.getByLabel("Mois")).toHaveValue("2027-01");
      await dialog.getByRole("button", { name: "Enregistrer" }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText("Montants différents")).toBeVisible();

      await page.goto("/plan?month=2027-01");
      await expect(rowOf(page, "Loyer")).toContainText("780 € d’habitude");
      await expect(rowOf(page, "Loyer")).toHaveAccessibleName(/^Loyer, 0 euro/);
      await page.goto("/plan?month=2027-02");
      await expect(rowOf(page, "Loyer")).toHaveAccessibleName(
        /^Loyer, 780 euros/,
      );
    });
  });
