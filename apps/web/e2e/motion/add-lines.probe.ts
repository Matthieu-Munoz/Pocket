// What the actions round added to Add and the operation editor (`ledger-add`),
// on the motion probe: a known name's menu, the line list, the form of a new
// line over the operation, the date's _OK_, the names under _Nom_. The
// approved parts are reused as they are: a finding here is a new use of one.
//
//   pnpm --filter @pocket/web e2e --config e2e/motion/playwright.config.ts -g "add-lines"
import type { Locator, Page } from "@playwright/test";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { quietWorld, worldTransaction } from "../store";
import { screen, test } from "./kit";

const CARREFOUR = "0000e2e3-0000-4000-8000-0000000000a2";
const LOOSE = "0000e2e3-0000-4000-8000-0000000000a4";
test.use({
  seed: quietWorld([
    worldTransaction({
      id: CARREFOUR,
      amount: 4590,
      date: "2026-12-09" as never,
      name: "Carrefour",
      emoji: "\u{1F6D2}",
      lineId: X.lines.courses,
    }),
    worldTransaction({
      id: LOOSE,
      amount: 1500,
      date: "2026-12-08" as never,
      lineId: null,
    }),
  ]),
});

const shown = (l: Locator) => l.filter({ visible: true }).first();
const button = (s: Page | Locator, name: string | RegExp) =>
  shown(s.getByRole("button", { name, exact: true }));
const item = (page: Page, name: string) =>
  shown(page.getByRole("menuitem", { name, exact: true }));
const lineSearch = (page: Page) =>
  shown(page.getByRole("combobox", { name: "Rechercher une ligne" }));

screen(
  "add-lines",
  async (p, page) => {
    const sheet = () => page.getByRole("dialog", { name: /^Nouvelle dépense/ });
    const what = async () => {
      await shown(page.locator("[data-add-button]")).click();
      if (p.compact) {
        await button(sheet(), "8").click();
        await button(sheet(), "Suivant").click();
      } else
        await shown(sheet().getByRole("textbox", { name: /^Montant/ })).fill(
          "8",
        );
      await p.settle();
    };
    await p.part("known name", "/plan", async () => {
      await what();
      const known = shown(sheet().getByRole("option", { name: /^Carrefour/ }));
      await p.run("a name's menu: open", () =>
        known.click({ button: "right" }),
      );
      await p.tap(
        "Ligne…: the menu leaves, the list comes",
        item(page, "Ligne…"),
        {
          for: 800,
        },
      );
      await p.type("the list: a letter", lineSearch(page), "c");
      await p.type("the list: no line of that name", lineSearch(page), "zz");
      await p.key("the list: Escape", "Escape");
    });
    await p.part("new line", "/plan", async () => {
      await what();
      await shown(
        sheet().getByRole("combobox", { name: /^C’était quoi/ }),
      ).fill("Pressing");
      await p.settle();
      await p.tap("Ligne… of a new name", button(sheet(), "Ligne…"));
      await lineSearch(page).fill("Pressing");
      await p.settle();
      await p.key("Créer la ligne: the list leaves, the form comes", "Enter", {
        for: 800,
      });
      await p.key("the form: Escape", "Escape");
    });
    await p.part("date", "/plan", async () => {
      await what();
      if (!p.compact) return;
      await p.tap(
        "Date: open",
        shown(sheet().getByRole("button", { name: /^Date/ })),
      );
      await p.tap(
        "Autre date…: the field and OK",
        shown(page.getByText("Autre date…", { exact: true })),
      );
    });
    await p.part("editor", "/activity", async () => {
      await page.locator(`#operation-${CARREFOUR}`).click();
      const form = page.getByRole("article");
      const name = form.getByRole("textbox", { name: "Nom", exact: true });
      await name.fill("");
      await p.settle();
      await p.type("known names come under Nom", name, "Carr");
      await p.tap(
        "a known name: taken, the names leave",
        button(form, "Carrefour"),
      );
    });
    await p.part("editor list", "/activity", async () => {
      await page.locator(`#operation-${LOOSE}`).click();
      const change = async (name: string) => {
        await button(page, "Plus d’actions").click();
        await p.settle();
        await p.tap(name, item(page, "Changer de ligne"), { for: 800 });
      };
      await change("Changer de ligne: open");
      await lineSearch(page).fill("cadeaux");
      await p.settle();
      await p.key("a line chosen: the list leaves", "Enter");
      await change("Changer de ligne: open again, on that line");
      await p.key("open again: Escape", "Escape");
    });
  },
  5,
);
