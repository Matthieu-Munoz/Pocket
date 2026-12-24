// The motion probe's interactions, screen by screen, on the example world
// (Thursday 10 December 2026; the check-in on Sunday the 13th). What it
// records and what it calls a finding: recorder.ts and reporter.ts.
//
//   pnpm --filter @pocket/web e2e --config e2e/motion/playwright.config.ts
//     -g "plan .*390 · normal"  one screen, one mode
//   PROBE_ONLY="delete|undo"     only the interactions whose name has one of these
//   PROBE_SHOTS=1                every frame as a picture (needs PROBE_ONLY to stay small)
//   PROBE_RATE=0.25              animations at a quarter speed
//   PROBE_CHECK=1 PROBE_MISSES=1 which interactions reach nothing, and what was on screen
//   E2E_WORKERS=12               how many screens at once
import { randomBytes } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { schema, sql } from "@pocket/db";
import type { Id, IsoDate } from "@pocket/shared";
import {
  exampleNovembreTransactions,
  exampleWorld,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { fileDb } from "../db";
import { homeForecast } from "../fixtures";
import { createE2eAccount, SIGNED_OUT, sessionState } from "../session";
import { pocketOf, runOnRelay } from "../store";
import { Probe, screen, test } from "./kit";

const shown = (l: Locator) => l.filter({ visible: true }).first();
const button = (s: Page | Locator, name: string | RegExp, exact = false) =>
  shown(s.getByRole("button", { name, exact }));
const link = (s: Page | Locator, name: string | RegExp) =>
  shown(s.getByRole("link", { name }));
const item = (s: Page | Locator, name: string | RegExp) =>
  shown(s.getByRole("menuitem", { name }));
const option = (s: Page | Locator, name: string | RegExp) =>
  shown(s.getByRole("option", { name }));
const dialog = (page: Page) => page.locator("dialog[open]").last();
const ask = (page: Page) => page.getByRole("alertdialog");
const add = (page: Page) =>
  page.locator("[data-add-button]").filter({ visible: true }).first();
const amount = (s: Page | Locator) =>
  shown(s.getByRole("textbox", { name: /^Montant/ }));
const undo = (page: Page) => button(page, "Annuler", true);
const TODAY = "2026-12-10" as IsoDate;

/** Opens a sheet with `open`, then closes it with Escape, both recorded. */
async function sheet(p: Probe, name: string, open: Locator) {
  await p.tap(`${name}: open`, open);
  await p.key(`${name}: close (Escape)`, "Escape");
}

screen(
  "tabs",
  async (p, page) => {
    await p.part("tabs", "/", async () => {
      await p.tap("to Activité", link(page, "Activité"), { for: 800 });
      await p.tap("to Plan", link(page, "Plan"), { for: 800 });
      await p.tap("to Comptes", link(page, /^Comptes/), { for: 800 });
      await p.tap("to Accueil", link(page, "Accueil"), { for: 800 });
      await p.back("back to Comptes");
      await p.back("back to Plan");
      await p.run("quick taps on two tabs", async () => {
        const a = await link(page, "Activité").boundingBox();
        const b = await link(page, "Accueil").boundingBox();
        if (!a || !b) throw new Error("no tabs");
        await page.mouse.click(a.x + a.width / 2, a.y + a.height / 2);
        await page.waitForTimeout(60);
        await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      });
    });
    await p.part("loads", "/", async () => {
      await p.load("Accueil loads", "/");
      await p.load("Activité loads", "/activity");
      await p.load("Plan loads", "/plan");
      await p.load("Comptes loads", "/accounts");
    });
  },
  2,
);

screen(
  "home",
  async (p, page) => {
    await p.part("months", "/", async () => {
      await p.tap("previous month", link(page, "Mois précédent"), { for: 800 });
      await p.tap("next month", link(page, "Mois suivant"), { for: 800 });
      await p.back("back to the month before");
      await p.tap("month list: open", button(page, /Choisir un mois/));
      await p.tap("month list: pick janvier", option(page, /[Jj]anvier/), {
        for: 800,
      });
      await p.tap(
        "back to the current month",
        link(page, /^Revenir à décembre/).or(
          button(page, /^Revenir à décembre/),
        ),
        { for: 800 },
      );
    });
    await p.part("pocket", "/", async () => {
      await p.tap("pocket: page 2", button(page, /page 2 sur 2/));
      await p.tap("pocket: page 1", button(page, /page 1 sur 2/));
      await p.tap(
        "slips: the next one to the front",
        button(page, "Reprendre 180 €", true),
        { at: { x: 40, y: 12 } },
      );
      await p.tap(
        "slips: Électricité back to the front",
        button(page, /^Électricité/),
        { at: { x: 40, y: 12 } },
      );
      await sheet(p, "D’où vient ton reste", homeForecast(page));
      await p.tap("D’où vient ton reste: reopen", homeForecast(page));
      await p.tap(
        "D’où vient ton reste: unfold a part",
        dialog(page).locator("summary").first(),
      );
      await p.tap(
        "D’où vient ton reste: fold it",
        dialog(page).locator("summary").first(),
      );
      await p.key("D’où vient ton reste: close again", "Escape");
      await sheet(p, "rythme", button(page, /Voir ton rythme/));
    });
    await p.part("lines", "/", async () => {
      const courses = button(page, /^Courses, reste/);
      await p.tap("line: open Courses", courses);
      await p.tap(
        "line: open Sorties while Courses is open",
        button(page, /^Sorties, /),
      );
      await p.tap("line: close Sorties", button(page, /^Sorties, /));
      await p.tapTwice("line: open and close at once", courses);
      await p.tap("line: open Hors plan", button(page, /^Hors plan, /));
      await p.tap("line: open Sorties again", button(page, /^Sorties, /));
      await sheet(p, "Rattraper", button(page, "Rattraper"));
    });
    await p.part("ahead", "/", async () => {
      await sheet(p, "a bill to come (Netflix)", button(page, /^Netflix, 13/));
      await sheet(
        p,
        "a bill to confirm (Provision)",
        button(page, /^Provision assurance auto, 29/),
      );
    });
    await p.part("accounts", "/", async () => {
      await sheet(p, "account sheet", button(page, /^Compte courant, 1253/));
    });
    await p.part("validate", "/", async () => {
      await p.tap("Valider: open", button(page, "Valider Électricité"));
      await p.when("Valider: confirm the amount", dialog(page), () =>
        p.tap("Valider: confirm the amount", button(dialog(page), /^Valider/), {
          for: 1400,
        }),
      );
      await p.tap("Valider: undo", undo(page), { for: 1400 });
    });
    await p.part("repay", "/", async () => {
      await p.tap(
        "repay: to the front",
        button(page, "Reprendre 180 €", true),
        {
          at: { x: 40, y: 12 },
        },
      );
      await p.tap("repay: C’est fait", button(page, /^C’est fait/), {
        for: 1200,
      });
      await p.tap("repay: undo", undo(page), { for: 1200 });
    });
    await p.part("other device", "/", async () => {
      await runOnRelay(
        pocketOf(page),
        {
          type: "transaction.upsert",
          id: "01939a00-0000-7000-8000-00000000aa01" as Id,
          body: {
            type: "expense",
            amount: 3000,
            date: TODAY,
            accountId: X.accounts.compteCourant,
            name: "Boulangerie",
          } as never,
        },
        TODAY,
      );
      await p.run(
        "a sync brings an expense",
        async () => {
          await page.evaluate(() => {
            window.dispatchEvent(
              new KeyboardEvent("keydown", { key: "Shift" }),
            );
            window.dispatchEvent(new Event("online"));
            window.dispatchEvent(new Event("focus"));
            document.dispatchEvent(new Event("visibilitychange"));
          });
        },
        { for: 2500, quiet: true },
      );
    });
  },
  4,
);

screen(
  "add",
  async (p, page) => {
    const sheetOf = () => page.getByRole("dialog", { name: /^Nouve/ });
    const digits = async () => {
      if (p.compact) {
        await p.tap("a first digit", button(sheetOf(), "4", true));
        await p.tap("a second digit", button(sheetOf(), "2", true));
        await p.tap("the comma", button(sheetOf(), "Virgule", true));
        await p.tap("a decimal", button(sheetOf(), "5", true));
        await p.tap("erase", button(sheetOf(), "Effacer", true));
        await p.tap("a decimal again", button(sheetOf(), "5", true));
      } else {
        await p.type("typing an amount", amount(sheetOf()), "42,5");
        await p.key("erase", "Backspace");
      }
    };
    await p.part("expense", "/", async () => {
      await p.tap("open", add(page), { for: 800 });
      await p.tap(
        "type: Revenu",
        shown(sheetOf().getByRole("radio", { name: "Revenu" })),
      );
      await p.tap(
        "type: Virement",
        shown(sheetOf().getByRole("radio", { name: "Virement" })),
      );
      await p.tap(
        "type: Dépense",
        shown(sheetOf().getByRole("radio", { name: "Dépense" })),
      );
      await digits();
      if (p.compact) {
        await p.tap("Suivant", button(sheetOf(), "Suivant"));
        const back = button(sheetOf(), /^(Retour|Montant|Modifier le montant)/);
        await p.when("back to the amount", back, async () => {
          await p.tap("back to the amount", back);
          await p.tap("Suivant again", button(sheetOf(), "Suivant"));
        });
      }
      const search = shown(
        sheetOf().getByRole("combobox", { name: /^C’était quoi/ }),
      );
      await p.type("typing a name", search, "Bou");
      await p.type("typing more of it", search, "langerie");
      await p.run("clearing the name", () => search.fill(""));
      await p.tap("choosing Carburant saves", option(sheetOf(), /^Carburant/), {
        for: 1800,
      });
      await p.tap("undo the save", undo(page), { for: 1400 });
    });
    await p.part("options", "/plan", async () => {
      await p.tap("open over Plan", add(page), { for: 800 });
      await p.key("close (Escape)", "Escape");
      await p.tap("open again", add(page));
      if (p.compact) {
        await button(sheetOf(), "8", true).click();
        await button(sheetOf(), "Suivant").click();
      } else await amount(sheetOf()).fill("8");
      await p.settle();
      if (p.compact) {
        await p.tap("Remboursement: on", button(sheetOf(), "Remboursement"));
        // The note, the tags and the account each open a sheet over Add.
        await sheet(p, "Note", button(sheetOf(), "Note", true));
        await sheet(p, "Étiquettes", button(sheetOf(), /^Étiquette/));
        await p.tap("Compte: open", button(sheetOf(), /^Compte/));
        await p.key("Compte: close", "Escape");
      } else {
        await p.tap(
          "Plus d’options: open",
          button(sheetOf(), "Plus d’options"),
        );
        await p.tap(
          "Remboursement: on",
          shown(sheetOf().getByRole("switch", { name: "Remboursement" })),
        );
        await p.tap("Plus d’options: close", button(sheetOf(), /options/));
      }
      // From the phone's second step, Escape first goes back to the amount.
      if (p.compact) await p.key("Escape: back to the amount", "Escape");
      await p.key("Escape asks first", "Escape");
      await p.tap("Continuer l’édition", button(ask(page), /Continuer/));
      await p.key("Escape asks again", "Escape");
      await p.tap("Abandonner", button(ask(page), "Abandonner"), { for: 800 });
    });
    await p.part("pickers", "/plan", async () => {
      await add(page).click();
      if (p.compact) {
        await button(sheetOf(), "8", true).click();
        await button(sheetOf(), "Suivant").click();
      } else await amount(sheetOf()).fill("8");
      await shown(
        sheetOf().getByRole("combobox", { name: /^C’était quoi/ }),
      ).fill("Boulangerie");
      await p.settle();
      await sheet(p, "Émoji", button(sheetOf(), /Émoji, Créer .*Boulangerie/));
      await p.tap("Toutes les lignes: open", button(sheetOf(), "Ligne…"));
      // The search holds the focus: its first Escape only leaves the field.
      await page.keyboard.press("Escape");
      await p.settle();
      await p.key("Toutes les lignes: close (Escape)", "Escape");
    });
    await p.part("transfer", "/", async () => {
      await add(page).click();
      await p.settle();
      await p.tap(
        "Virement from the start",
        shown(sheetOf().getByRole("radio", { name: "Virement" })),
      );
      if (p.compact) {
        await button(sheetOf(), "9", true).click();
        await p.settle();
        await p.tap("Virement: Suivant", button(sheetOf(), /^Suivant/));
      }
      await p.key("Virement: Escape", "Escape");
    });
    await p.part("hold", "/", async () => {
      // A finger's hold shows what Add offers; a mouse, its hover.
      if (p.compact) await p.hold("hold Add: the menu", add(page));
      else await p.hover("hover Add: the menu", add(page));
      await p.key("hold Add: Escape", "Escape");
      await page.mouse.move(0, 0);
      await page.waitForTimeout(400);
      await add(page).focus();
      await p.key("arrow on Add: the menu", "ArrowUp");
      await p.key("arrow: next", "ArrowUp");
      await p.key("arrow: Escape", "Escape");
    });
  },
  5,
);

screen(
  "activity",
  async (p, page) => {
    const list = page.getByRole("region", { name: "Liste" });
    const field = shown(page.getByRole("searchbox"));
    await p.part("months", "/activity", async () => {
      await p.tap("previous month", link(page, "Mois précédent"), { for: 800 });
      await p.tap("next month", link(page, "Mois suivant"), { for: 800 });
    });
    await p.part("pocket", "/activity", async () => {
      const line = page.getByRole("group", { name: "Par ligne" }).first();
      await p.tap("a line's part: Sorties", button(line, /^Sorties/));
      await p.tap("another part: Courses", button(line, /^Courses/));
      await p.tap("the same part again", button(line, /^Courses/));
      if (p.compact)
        await p.tap("pocket: page 2", button(page, /page 2 sur 2/));
      await p.tap("Factures et prêts", button(page, /^Factures et prêts/));
      await p.tap("Tout afficher", button(page, /Tout afficher/));
    });
    await p.part("search", "/activity", async () => {
      if (p.compact)
        await p.tap("search: open", button(page, "Rechercher une opération"));
      else await p.tap("search: focus", field);
      await p.type("search: first letters", field, "ci");
      await p.type("search: more letters", field, "né");
      await p.run("search: no result", () => field.fill("zzzz"));
      await p.tap(
        "search: clear",
        button(page, /Effacer la recherche|Effacer/),
      );
      const close = button(page, /^(Fermer|Retour|Annuler)/);
      if (p.compact)
        await p.when("search: close", close, () =>
          p.tap("search: close", close),
        );
    });
    await p.part("operation", "/activity", async () => {
      await p.tap("operation: open Croquettes", option(list, /^Croquettes/), {
        for: 800,
      });
      if (!p.compact)
        await p.tap(
          "operation: open Pharmacie beside",
          option(list, /^Pharmacie/),
        );
      const form = page.getByRole("article");
      await p.run("operation: change the amount", () =>
        amount(form).fill("13,40"),
      );
      await p.run("operation: an amount of nothing", () =>
        amount(form).fill(""),
      );
      await p.tap("operation: save with an error", button(form, "Enregistrer"));
      await p.run("operation: fix the error", () => amount(form).fill("13,40"));
      await p.tap("operation: save", button(form, "Enregistrer"), {
        for: 1200,
      });
      await p.tap("operation: undo the save", undo(page), { for: 1000 });
    });
    await p.part("operation back", "/activity", async () => {
      await option(list, /^Croquettes/).click();
      await p.settle();
      await p.back("operation: back");
    });
    await p.part("operation menu", "/activity", async () => {
      await option(list, /^Croquettes/).click();
      await p.settle();
      const more = button(page, "Plus d’actions", true);
      await p.tap("operation menu: open", more);
      await p.key("operation menu: close", "Escape");
      await more.click();
      await p.settle();
      await p.tap("operation: delete", item(page, "Supprimer"), { for: 1000 });
      await p.tap("operation: undo the delete", undo(page), { for: 1000 });
    });
    await p.part("delete key", "/activity", async () => {
      await option(list, /^Pharmacie/).focus();
      await p.key("list: Delete on a row", "Delete", { for: 1000 });
      await p.tap("list: undo", undo(page), { for: 1000 });
    });
    await p.part(
      "split",
      `/activity#tx=${X.transactions.sortiesResto}`,
      async () => {
        await button(page, "Plus d’actions", true).click();
        await p.settle();
        await p.tap("split: open", item(page, "Séparer une partie"));
        await p.key("split: close", "Escape");
        await amount(page.getByRole("article")).fill("45");
        await p.tap(
          "operation: leave with changes asks",
          button(page.getByRole("article"), /^(Fermer|Retour)/),
        );
        await p.tap("operation: Abandonner", button(ask(page), "Abandonner"));
      },
    );
  },
  4,
);

screen(
  "plan",
  async (p, page) => {
    const detail = page.getByRole("region", { name: "Détail" });
    await p.part("months", "/plan", async () => {
      await p.tap("previous month", link(page, "Mois précédent"), { for: 800 });
      await p.tap("next month", link(page, "Mois suivant"), { for: 800 });
      await p.tap(
        "pocket: À date fixe",
        button(page, /^Dépenses à date fixe, /),
      );
      await p.tap("pocket: Épargne", button(page, /^Épargne, /));
    });
    await p.part("line", "/plan", async () => {
      await p.tap("line: open Courses", option(page, /^Courses, /), {
        for: 800,
      });
      if (!p.compact)
        await p.tap("line: open Sorties beside", option(page, /^Sorties, /));
      await p.tap("line: Plus d’options", button(page, "Plus d’options"));
      await p.tap("line: Moins d’options", button(page, /options$/));
      const money = shown(page.getByLabel("Montant", { exact: true }));
      await p.run("line: change the amount", () => money.fill("70"));
      await p.run("line: an amount of nothing", () => money.fill(""));
      await p.tap("line: save with an error", button(page, "Enregistrer"));
      await p.run("line: fix the error", () => money.fill("70"));
      await p.tap("line: save", button(page, "Enregistrer"), { for: 1400 });
      const u = undo(page);
      await p.when("line: undo", u, () =>
        p.tap("line: undo", u, { for: 1200 }),
      );
    });
    await p.part("line fields", `/plan#line=${X.lines.courses}`, async () => {
      const when = shown(page.getByLabel("Quand", { exact: true }));
      await p.run("line: Quand to chaque mois", () =>
        when.selectOption({ index: 0 }),
      );
      await p.run("line: Quand to une fois par an", () =>
        when.selectOption({ index: 2 }),
      );
      await p.tap(
        "line: leave with changes asks",
        button(page, /^(Retour au plan|Fermer)/),
      );
      await p.tap("line: Abandonner", button(ask(page), "Abandonner"));
    });
    await p.part("line back", "/plan", async () => {
      await option(page, /^Loyer, /).click();
      await p.settle();
      await p.back("line: back");
    });
    await p.part("line menu", `/plan#line=${X.lines.cadeaux}`, async () => {
      const more = button(page, "Plus d’actions", true);
      await p.tap("line menu: open", more);
      await p.tap(
        "line menu: Supprimer la ligne",
        item(page, "Supprimer la ligne"),
      );
      await p.key("line delete: close", "Escape");
    });
    await p.part(
      "override",
      `/plan#line=${X.lines.stockageEnLigne}`,
      async () => {
        await sheet(
          p,
          "Changer pour un mois",
          button(page, "Changer pour un mois"),
        );
      },
    );
    await p.part("add line", "/plan", async () => {
      await p.tap(
        "Ligne menu: open",
        button(page, "Ajouter une ligne au plan"),
      );
      await p.tap(
        "Ligne menu: a new line",
        item(page, "Dépense au fil du mois"),
        {
          for: 800,
        },
      );
      await p.tap(
        "new line: save empty",
        button(page, /^(Ajouter au plan|Enregistrer)/),
      );
      await shown(page.getByLabel("Nom", { exact: true })).fill("Ménage");
      await shown(page.getByLabel("Montant", { exact: true })).fill("20");
      await p.settle();
      await p.tap(
        "new line: save",
        button(page, /^(Ajouter au plan|Enregistrer)$/),
        {
          for: 1600,
        },
      );
    });
    await p.part("groups", "/plan?panel=groups", async () => {
      await p.tap("group: new", button(page, "Nouveau groupe"));
      await p.tap("group: save empty", button(dialog(page), "Enregistrer"));
      await p.tap(
        "group: a colour",
        dialog(page)
          .getByRole("group", { name: "Couleur" })
          .locator("label")
          .nth(6),
      );
      await dialog(page).getByLabel("Nom").fill("Jardin");
      await p.settle();
      await p.tap("group: save", button(dialog(page), "Enregistrer"), {
        for: 1000,
      });
      await p.tap(
        "group menu: open",
        button(page, /^Plus d’actions pour Transport/),
      );
      await p.tap("group: move down", item(page, /[Dd]escendre|[Bb]as/), {
        for: 800,
      });
      await button(page, /^Plus d’actions pour Transport/).click();
      await p.settle();
      await p.tap("group: move up", item(page, /[Mm]onter|[Hh]aut/), {
        for: 800,
      });
      await button(page, /^Plus d’actions pour Logement/).click();
      await p.settle();
      await p.tap("group: archive asks", item(page, /Archiver/));
      await p.key("group: archive, Escape", "Escape");
    });
    await p.part("months ahead", "/plan", async () => {
      await p.tap(
        "Ce qui change: Stockage",
        button(page, /Stockage en ligne/),
        {
          for: 800,
        },
      );
      await p.open("/plan");
      await p.tap("Mois après mois: mars", button(page, /^Mars 2027/), {
        for: 800,
      });
    });
    await p.part("archived", "/plan", async () => {
      await p.tap("Lignes archivées", link(page, "Lignes archivées"), {
        for: 800,
      });
    });
    void detail;
  },
  5,
);

screen(
  "accounts",
  async (p, page) => {
    await p.part("list", "/accounts", async () => {
      await p.tap(
        "account: open Compte courant",
        link(page, /^Compte courant,/),
        {
          for: 800,
        },
      );
      if (p.compact)
        await p.tap("account: Retour", button(page, "Retour"), { quiet: true });
      else await p.tap("pot: open Voyage beside", link(page, /^Poche Voyage/));
      await sheet(p, "Reprendre 180 €", button(page, /^Reprendre 180/));
      await sheet(p, "Répartir", button(page, "Répartir"));
      await p.tap("C’est fait", button(page, /^C’est fait/), { for: 1200 });
      await p.tap("C’est fait: undo", undo(page), { for: 1200 });
    });
    await p.part("reader", "/accounts", async () => {
      const reader = shown(
        page.getByRole("slider", { name: "Compte courant, jour par jour" }),
      );
      await reader.focus();
      await p.key("day reader: next day", "ArrowRight");
      await p.key("day reader: the last day", "End");
      await p.key("day reader: Escape", "Escape");
    });
    await p.part("loans", "/accounts", async () => {
      await p.tap("loan: open Prêt auto", button(page, /^Prêt auto,/));
      await p.tap(
        "loan: 266 € a month",
        page.getByRole("radio", { name: "266 €" }),
      );
      await p.tap("loan: open the other", button(page, /^Prêt étudiant,/));
      await p.tap("loan: close", button(page, /^Prêt étudiant,/));
      await p.tapTwice(
        "loan: open and close at once",
        button(page, /^Prêt auto,/),
      );
    });
    await p.part("add menu", "/accounts", async () => {
      await p.tap("Ajouter menu: open", button(page, "Ajouter", true));
      await p.tap("Ajouter: Un compte", item(page, "Un compte"));
      await p.tap(
        "account form: save empty",
        button(dialog(page), "Enregistrer"),
      );
      await p.key("account form: close", "Escape");
      await button(page, "Ajouter", true).click();
      await p.settle();
      await p.tap("Ajouter: Un prêt", item(page, "Un prêt"));
      await p.key("loan form: close", "Escape");
      await button(page, "Ajouter", true).click();
      await item(page, "Une poche").click();
      await p.settle();
      await p.run("pot form: a target shows its month", () =>
        dialog(page)
          .getByLabel(/^Objectif/)
          .fill("300"),
      );
      await dialog(page).getByLabel("Nom").fill("Vélo");
      await p.settle();
      await p.tap("pot form: save", button(dialog(page), "Enregistrer"), {
        for: 1200,
      });
    });
    await p.part(
      "account",
      `/accounts#account=${X.accounts.compteCourant}`,
      async () => {
        const pane = page.getByRole("region", {
          name: "Compte courant",
          exact: true,
        });
        await p.tap(
          "Corriger le solde: open",
          button(pane, "Corriger le solde"),
        );
        if (p.compact)
          await p.tap("Corriger: a key", button(dialog(page), "8", true));
        else await p.type("Corriger: typing", amount(dialog(page)), "1400");
        await p.tap(
          "Corriger: save",
          button(dialog(page), /^(Corriger le solde|C’est le bon)/),
          { for: 1200 },
        );
        const u = undo(page);
        await p.when("Corriger: undo", u, () =>
          p.tap("Corriger: undo", u, { for: 1200 }),
        );
        await sheet(p, "Virement", button(pane, "Virement"));
        await p.tap("account menu: open", button(pane, "Plus d’actions", true));
        await p.tap("account: Modifier", item(page, /^Modifier$/));
        await p.key("account: Modifier, close", "Escape");
      },
    );
    await p.part("pot", `/accounts#pot=${X.pots.voyage}`, async () => {
      const pane = page.getByRole("region", { name: "Voyage", exact: true });
      await p.tap("pot: 10 € more", button(pane, "10 euros de plus"));
      await p.tap("pot: 10 € more again", button(pane, "10 euros de plus"));
      await p.tap("pot: Annuler", button(pane, "Annuler"));
      await p.tap("pot: Viser 3000 €", button(pane, /^Viser/));
      await p.tap("pot: Garder", button(pane, /^Garder/), { for: 1200 });
    });
  },
  3,
);

screen(
  "ahead",
  async (p, page) => {
    await p.part("reader", "/plan", async () => {
      await p.tap("open from Plan", link(page, /Mois après mois/), {
        for: 800,
      });
      await p.back("back to Plan");
    });
    await p.part("reader", "/ahead", async () => {
      const reader = shown(page.getByRole("slider", { name: "Mois par mois" }));
      await reader.focus();
      await p.key("reader: a month before", "ArrowLeft");
      await p.key("reader: Home", "Home");
      await p.key("reader: Escape", "Escape");
      await p.tap("reader: a press on the curve", reader);
      await p.tap("Ce qui change: Voyage", button(page, /Voyage 200/), {
        for: 800,
      });
    });
    await p.part("lines", "/ahead", async () => {
      await p.tap("fold: Revenus", button(page, "Revenus", true));
      await p.tap("fold: Revenus again", button(page, "Revenus", true));
      await p.tap("fold: À date fixe", button(page, "À date fixe", true));
      const month = shown(page.getByRole("slider", { name: "Mois affiché" }));
      await month.focus();
      await p.key("Mois affiché: next", "ArrowRight");
      await p.tap("Mois après mois: mars", button(page, /^mars 2027, marge/), {
        for: 800,
      });
    });
    await p.part("project", "/ahead", async () => {
      await p.tap("Projet: open", button(page, "Projet"));
      await p.tap(
        "Projet: submit empty",
        button(dialog(page), /^(Voir|Essayer|Ajouter|Enregistrer|Continuer)/),
      );
      await p.key("Projet: close", "Escape");
    });
  },
  2,
);

screen("reports", async (p, page) => {
  await p.part("open", "/plan", async () => {
    await p.tap("open from Plan", link(page, "Rapports"), { for: 800 });
    await p.back("back to Plan");
  });
  await p.part("reader", "/reports", async () => {
    const reader = shown(page.getByRole("slider", { name: "Mois" }));
    await reader.focus();
    await p.key("reader: a month", "ArrowLeft");
    await p.key("reader: another month", "ArrowLeft");
    await p.key("reader: Escape", "Escape");
    await p.tap("À date fixe: open", button(page, /^À date fixe, /));
    await p.tap("Au fil du mois: open", button(page, /^Au fil du mois, /));
    await p.tap("Au fil du mois: close", button(page, /^Au fil du mois, /));
    await p.tap("Achats ponctuels: open", button(page, /^Achats ponctuels/));
  });
});

screen(
  "subscriptions",
  async (p, page) => {
    await p.part("list", "/plan", async () => {
      const b = page
        .getByRole("button", { name: "Abonnements", exact: true })
        .or(page.getByRole("link", { name: "Abonnements", exact: true }));
      await p.tap("open from Plan", shown(b), { for: 800 });
    });
    await p.part("reader", "/subscriptions", async () => {
      const reader = shown(page.getByRole("slider", { name: "Mois par mois" }));
      await reader.focus();
      await p.key("reader: a month", "ArrowRight");
      await p.key("reader: Escape", "Escape");
    });
    await p.part("edit", "/subscriptions", async () => {
      await p.tap("open Netflix", button(page, /^Netflix/));
      await p.tap("open Téléphone after it", button(page, /^Téléphone/));
      await p.tap("open Netflix again", button(page, /^Netflix/));
      await p.tap("Tester sans", button(page, "Tester sans"));
      await p.tap(
        "Après le 15",
        page.getByRole("radio", { name: /Après le/ }).first(),
      );
      await p.tap("Arrêter Netflix", button(page, "Arrêter Netflix"), {
        for: 1200,
      });
      const again = button(page, /^(Reprendre|Annuler)$/);
      await p.when("Reprendre", again, () =>
        p.tap("Reprendre", again, { for: 1200 }),
      );
    });
    await p.part("price", "/subscriptions", async () => {
      await button(page, /^Netflix/).click();
      await p.settle();
      await sheet(p, "Autre prix", button(page, "Autre prix"));
    });
    await p.part("new", "/subscriptions", async () => {
      await p.tap("Nouveau: open", button(page, "Nouveau"));
      await p.tap(
        "Nouveau: Tous les ans",
        dialog(page).getByRole("radio", { name: "Tous les ans" }),
      );
      await p.tap(
        "Nouveau: save empty",
        button(dialog(page), "Ajouter au plan"),
      );
      await dialog(page).getByLabel("Nom").fill("Cinéma");
      await p.type(
        "Nouveau: the amount clears the error",
        dialog(page).locator("input").first(),
        "60",
      );
      await p.tap("Nouveau: save", button(dialog(page), "Ajouter au plan"), {
        for: 1200,
      });
    });
  },
  2,
);

screen(
  "settings",
  async (p, page) => {
    await p.part("open", "/", async () => {
      await p.tap("open from Accueil", link(page, "Réglages"), { for: 800 });
      await p.back("back to Accueil");
    });
    await p.part("budget", "/settings", async () => {
      await p.tap("Début du mois: open", button(page, /^Début du mois/));
      await p.tap(
        "Début du mois: le 1er",
        dialog(page).getByRole("radio", { name: /1er/ }),
      );
      await p.tap(
        "Début du mois: save asks",
        button(dialog(page), "Enregistrer"),
      );
      await p.key("Début du mois: Escape", "Escape");
      await p.key("Début du mois: Escape again", "Escape");
      await p.run("Compte par défaut: Espèces", () =>
        page
          .getByRole("combobox", { name: "Compte par défaut" })
          .selectOption({ label: "Espèces" }),
      );
    });
    await p.part("sync", null, async () => {
      // A phone that is up to date: only one can keep the budget.
      const db = await fileDb();
      const pocketId = pocketOf(page) as never;
      const [own] = await db
        .select({ userId: schema.devices.userId })
        .from(schema.devices)
        .where(sql`${schema.devices.pocketId} = ${pocketId}`)
        .limit(1);
      if (!own) throw new Error("no device");
      await db.insert(schema.devices).values({
        pocketId,
        userId: own.userId,
        platform: "android",
        label: "Pixel 8",
        publicKey: randomBytes(32),
        pulledSeq: 1_000_000,
      });
      await p.open("/settings");
      await p.tap(
        "sync switch: off asks",
        page.getByRole("switch", { name: /^Synchroniser/ }),
      );
      await p.tap(
        "sync off: Pixel 8",
        dialog(page).getByRole("radio", { name: /^Pixel 8/ }),
      );
      await p.tap("sync off: Continuer", button(dialog(page), "Continuer"));
      await p.tap(
        "sync off: no backup",
        dialog(page).getByRole("checkbox", { name: /sauvegarde/ }),
      );
      await p.tap(
        "sync off: Continuer again",
        button(dialog(page), "Continuer"),
      );
      await p.key("sync off: Escape", "Escape");
    });
    await p.part("words", "/settings", async () => {
      await sheet(
        p,
        "Changer mes mots",
        button(page, "Changer mes mots de récupération"),
      );
    });
    await p.part("devices", "/settings", async () => {
      await p.tap("device menu: open", button(page, /^Plus d’actions pour/));
      await p.tap("device: Renommer", item(page, "Renommer"));
      await p.run("device: an empty name", () =>
        dialog(page).locator("input").first().fill(""),
      );
      await p.tap(
        "device: save with an error",
        button(dialog(page), "Enregistrer"),
      );
      await dialog(page).locator("input").first().fill("Ordi du salon");
      await p.settle();
      await p.tap("device: save", button(dialog(page), "Enregistrer"), {
        for: 1200,
      });
    });
    await p.part("account", "/settings", async () => {
      await sheet(p, "Se déconnecter", button(page, "Se déconnecter", true));
      await sheet(
        p,
        "Supprimer mon compte",
        button(page, "Supprimer mon compte"),
      );
    });
  },
  2,
);

test.describe("closing novembre", () => {
  // No novembre row of its own: every bill is still to confirm.
  const gone = new Set<string>(exampleNovembreTransactions.map((t) => t.id));
  test.use({
    seed: {
      ...exampleWorld,
      transactions: exampleWorld.transactions.filter((t) => !gone.has(t.id)),
    },
  });
  screen("close", async (p, page) => {
    await p.part("detail", "/close/2026-11", async () => {
      const rows = page.locator("details summary").filter({ visible: true });
      await p.tap("détail: unfold Au fil du mois", rows.nth(2));
      await p.tap("détail: fold it", rows.nth(2));
    });
    await p.part("steps", "/close/2026-11", async () => {
      await p.tap("menu: open", button(page, "Plus d’actions pour novembre"));
      await p.tap("menu: Rouvrir asks", item(page, /^Rouvrir/));
      await p.tap("Rouvrir", button(ask(page), "Rouvrir"), { for: 1400 });
      const front = page.locator(".cl-pk [data-slip-front]");
      const boxes = front.getByRole("checkbox");
      await p.when("bills: untick one", boxes, async () => {
        await p.tap("bills: untick one", front.locator("label").first());
        await p.tap("bills: tick it back", front.locator("label").first());
      });
      await p.tap("bills: Valider", button(front, /^Valider les? \d+/), {
        for: 1400,
      });
      const shut = button(front, "Clôturer novembre");
      await p.tap("the rest: close with no choice", shut);
      const voyage = page.getByRole("radio", { name: /^Voyage/ });
      await p.tap("the rest: Voyage", voyage);
      await p.tap("the rest: Moins", button(front, "Moins"));
      await p.tap(
        "the rest: décembre",
        page.getByRole("radio", { name: /^En décembre/ }),
      );
      await p.tap("the rest: Voyage again", voyage);
      await p.tap("Clôturer: the pocket shuts", shut, { for: 2200 });
      const done = button(page, "C’est fait", true);
      await p.when("the transfer: C’est fait", done, () =>
        p.tap("the transfer: C’est fait", done, { for: 1200 }),
      );
    });
  });
});

screen("check-in @sunday", async (p, page) => {
  const front = page.locator("[data-slip-front]").filter({ visible: true });
  await p.part("reader", "/check-in", async () => {
    const reader = shown(page.getByRole("slider", { name: "Jour" }));
    await reader.focus();
    await p.key("reader: a day", "Home");
    await p.key("reader: the next day", "ArrowRight");
    await p.key("reader: the day after", "ArrowRight");
    await p.key("reader: Escape", "Escape");
  });
  await p.part("budget line", "/check-in", async () => {
    await p.tap("budget: open Courses", button(page, /^Courses, 22/));
    await p.tap("budget: close Courses", button(page, /^Courses, 22/));
  });
  await p.part("slips", "/check-in", async () => {
    await p.tap("Pharmacie into Courses", button(front, /^Courses/), {
      for: 1400,
    });
    await p.tap("undo", undo(page), { for: 1400 });
    await p.tap("Laisser hors plan", button(front, "Laisser hors plan"), {
      for: 1400,
    });
    const no = button(front, "Non, corriger");
    await p.when("Non, corriger", no, async () => {
      await sheet(p, "Non, corriger", no);
      await p.tap("Oui: the week is done", button(front, "Oui", true), {
        for: 2000,
      });
    });
  });
});

test.describe("premiers pas", () => {
  test.use({
    seed: {
      ...exampleWorld,
      settings: { ...exampleWorld.settings, setupDoneAt: null },
      // A group with lines stays ticked: this one has none.
      groups: [
        ...exampleWorld.groups,
        ...exampleWorld.groups.slice(-1).map((g) => ({
          ...g,
          id: "01939a00-0000-7000-8000-00000000aa02" as Id,
          name: "Jardin",
          sortOrder: g.sortOrder + 1,
        })),
      ],
    },
  });
  screen("setup", async (p, page) => {
    await p.part("steps", "/setup/start-day", async () => {
      await p.tap(
        "start day: le 1er",
        page.getByRole("radio", { name: /1er/ }),
      );
      await p.tap("start day: Continuer", button(page, "Continuer"), {
        for: 900,
      });
      await p.tap("accounts: Espèces", button(page, "Espèces", true));
      await dialog(page).getByLabel("Nom").fill("");
      await p.tap(
        "account sheet: save with an error",
        button(dialog(page), "Enregistrer"),
      );
      await dialog(page).getByLabel("Nom").fill("Tirelire");
      await dialog(page).getByLabel("Solde aujourd’hui").fill("12");
      await p.settle();
      await p.tap("account sheet: save", button(dialog(page), "Enregistrer"), {
        for: 1000,
      });
      await p.tap("accounts: Continuer", button(page, "Continuer"), {
        for: 900,
      });
      await sheet(p, "Créer une poche", button(page, "Créer une poche"));
      await p.tap("pots: Continuer", button(page, "Continuer"), { for: 900 });
      // A group with lines stays ticked: one that can change.
      const box = page.locator("label:has(input[type=checkbox]:enabled)");
      await p.when("groups: untick one", box, async () => {
        await p.tap("groups: untick one", box.first());
        await p.tap("groups: tick it back", box.first());
      });
      await p.tap("groups: Continuer", button(page, "Continuer"), { for: 900 });
      await sheet(
        p,
        "Ajouter une ligne",
        button(page, /^Ajouter une ligne dans/),
      );
      await p.tap("lines: Continuer", button(page, "Continuer"), { for: 900 });
      await p.back("review: back to lines");
    });
  });
});

const GSI_STUB = `window.google={accounts:{id:{initialize(c){window.__gsi=c},renderButton(parent){const b=document.createElement("button");b.type="button";b.textContent="Continuer avec Google";b.style.cssText="height:40px;width:100%;border-radius:20px;border:1px solid #747775;background:#fff";b.onclick=()=>window.__gsi.callback({credential:"stub.id.token"});parent.append(b)}}}};`;
const google = (page: Page) =>
  page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({ contentType: "text/javascript", body: GSI_STUB }),
  );

test.describe("signed out", () => {
  test.use({ seed: null, storageState: SIGNED_OUT });
  screen("sign-in", async (p, page) => {
    await google(page);
    await p.part("sign-in", "/confidentialite", async () => {
      await p.load("connexion loads", "/connexion");
      await page.route("**/api/auth/google/token", (route) =>
        route.fulfill({ status: 403, json: { error: "forbidden" } }),
      );
      await p.tap(
        "sign-in refused: the note",
        button(page, "Continuer avec Google"),
        {
          for: 1200,
        },
      );
      await p.tap("Confidentialité", link(page, "Confidentialité"), {
        for: 800,
      });
      await p.back("back to connexion");
    });
  });
});

test.describe("locked", () => {
  // A second browser of an account whose Pocket has its words.
  test.use({ seed: null });
  screen("unlock", async (p, page) => {
    const browser = page.context().browser();
    await page.goto("/confidentialite");
    const origin = new URL(page.url()).origin;
    if (!browser) throw new Error("no browser");
    const account = await createE2eAccount({ sessions: 2, device: false });
    const contexts = await Promise.all(
      account.tokens.map((token) =>
        browser.newContext({
          storageState: sessionState(origin, token),
          locale: "fr-FR",
          timezoneId: "Europe/Paris",
        }),
      ),
    );
    const [first, second] = await Promise.all(
      contexts.map((context) => context.newPage()),
    );
    if (!first || !second) throw new Error("no page");
    const q = new Probe(second, p.screen, p.mode, p.out);
    await q.setup();
    await first.goto(`${origin}/phrase`);
    await first.getByRole("list", { name: "Tes 12 mots" }).waitFor();
    await q.part("unlock", `${origin}/confidentialite`, async () => {
      await q.load("unlock loads", `${origin}/plan`, { for: 2500 });
      await q.tap(
        "Je n’ai pas mon téléphone",
        button(second, "Je n’ai pas mon téléphone"),
      );
      const word = second.getByLabel("Mot n° 1", { exact: true });
      await word.fill("ZZZZZ");
      await q.key("a word that isn’t in the list", "Tab");
      await q.tap(
        "Ouvrir mon budget with words missing",
        button(second, "Ouvrir mon budget"),
      );
      await q.run("the word corrected", () => word.fill("abandon"));
    });
    for (const context of contexts) await context.close();
  });
});

screen("words", async (p, page) => {
  await p.part("words", "/settings", async () => {
    await p.load("phrase loads", "/phrase", { for: 1500 });
  });
});
