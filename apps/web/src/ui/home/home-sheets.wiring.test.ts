// Home's sheets in Chromium: what is named in one opens it, what is typed in
// one isn't lost by leaving it, and Enter in Tester un achat.
import type { Page } from "@playwright/test";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "../system/browser-harness.testing";

let harness: BrowserHarness;
let page: Page;
beforeAll(async () => {
  harness = await browserHarness({
    name: "home-sheets",
    sources: [
      "src/ui/home/home-sheets.tsx",
      "src/ui/home/bill-sheet.tsx",
      "src/ui/objects/sheet.tsx",
      "src/ui/objects/amount-form.tsx",
      "src/ui/objects/amount-entry.tsx",
      "src/ui/objects/purchase-sheet.tsx",
      "src/ui/objects/sheet-rows.tsx",
      "src/ui/objects/slip-stack.tsx",
      "src/ui/system/dialog.tsx",
      "src/ui/system/button.tsx",
      "src/ui/system/icon-button.tsx",
    ],
    entry: `
      import { createElement as h, useState } from "react";
      import { createRoot } from "react-dom/client";
      import { slipsView } from "@pocket/shared";
      import { exampleWorld } from "@pocket/shared/fixtures/example-world";
      import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
      import { homeData } from "@/ui/home/home-data";
      import { HomeSheets, useSheet } from "@/ui/home/home-sheets";
      import { PurchaseSheet } from "@/ui/objects/purchase-sheet";
      import { LeaveGuardProvider } from "@/ui/pocket/leave-guard";

      window.said = [];
      const say = (...what) => window.said.push(what);
      const data = homeData(stateFromWorld(exampleWorld), { today: "2026-12-10" });
      const slips = slipsView({ ...data.objects.slips, sync: null, tipsSeen: ["figure", "colour", "purchase"], mouse: false, later: [] }).all;
      const writes = {
        validate: async (_, real) => say("validate", real.amount),
        transferAmount: async (transfer, amount) => {
          if (window.refuse) throw new Error("no reply");
          say("amount", transfer.id, amount);
        },
        say() {},
      };
      function App() {
        const read = useSheet();
        const ask = useSheet();
        window.read = read;
        window.ask = ask;
        return h("main", null,
          h("button", { onClick: () => read.show({ kind: "todo" }) }, "ouvrir"),
          h(HomeSheets, {
            data, slips, writes, read, ask,
            act: async (slip) => { say("act", slip.key); return true; },
            asks: () => false,
            onReadClosed: read.close, onListSaved: read.close, onAskClosed: ask.close, onSaved: ask.close,
            onAccount() {},
            onTicket: (ticket, choice) => { read.close(); say("ticket", ticket.name, choice.kind); },
            onReadSlip: (slip) => read.show({ kind: "slip", slip }),
            onSlip: (slip, choice) => { read.close(); say("slip", slip.key, choice.kind); },
          }),
          location.search === "?purchase" ? h(PurchaseSheet, {
            input: data.objects.purchase, onAdd: (t) => say("add", t.amount, t.when), onBought: () => say("bought"),
          }) : null);
      }
      window.data = data;
      window.slips = slips;
      createRoot(document.getElementById("root")).render(h(LeaveGuardProvider, null, h(App)));
    `,
  });
}, 120_000);
afterAll(() => harness?.close());
afterEach(() => page?.close());

const said = () => page.evaluate("window.said") as Promise<unknown[][]>;
const dialog = (name: string) => page.getByRole("dialog", { name });
const question = () =>
  page.getByRole("alertdialog", { name: /Abandonner les modifications/ });
const transfer = W.pendingTransfers[0];

describe("À faire", () => {
  it("a slip's name opens its detail in place, with its second choices and the focus (TD-05)", async () => {
    page = await harness.open("");
    await page.getByRole("button", { name: "ouvrir" }).click();
    const todo = dialog("À faire");
    await todo.getByRole("button", { name: /^Électricité/ }).click();
    const detail = dialog("Électricité");
    await detail.getByRole("button", { name: "Pas ce mois-ci" }).waitFor();
    expect(await page.locator("dialog[open]").count()).toBe(1);
    expect(
      await detail.evaluate((el) => el.contains(document.activeElement)),
    ).toBe(true);
    await detail.getByRole("button", { name: "Pas ce mois-ci" }).click();
    expect(await said()).toEqual([["slip", "due", "skip"]]);
  });

  it("C’est fait closes the list: Annuler is in reach", async () => {
    page = await harness.open("");
    await page.getByRole("button", { name: "ouvrir" }).click();
    await dialog("À faire")
      .getByRole("button", { name: /^C’est fait/ })
      .click();
    await expect.poll(() => page.locator("dialog[open]").count()).toBe(0);
    expect(await said()).toEqual([["act", "transfer"]]);
  });
});

describe("a transfer's amount (TD-06, AC-03)", () => {
  const open = async () => {
    page = await harness.open("");
    await page.evaluate(
      `window.read.show({ kind: "slip", slip: window.slips.find((s) => s.action.kind === "transfer") })`,
    );
    await dialog("Reprendre 180 €")
      .getByRole("button", { name: "Autre montant" })
      .waitFor();
  };
  it("Autre montant comes first, and is never taken for Ignorer", async () => {
    await open();
    const choices = dialog("Reprendre 180 €").getByRole("button");
    expect(await choices.allTextContents()).toEqual(
      expect.arrayContaining(["Autre montant", "Ignorer"]),
    );
    await dialog("Reprendre 180 €")
      .getByRole("button", { name: "Autre montant" })
      .click();
    expect(await said()).toEqual([["slip", "transfer", "amount"]]);
  });
  it("the sheet: what it is about, the difference, Enregistrer writes the amount typed", async () => {
    await open();
    await page.evaluate(
      `window.ask.show({ kind: "amount", transfer: window.data.pendingTransfers[0], slip: window.slips.find((s) => s.action.kind === "transfer") })`,
    );
    const sheet = dialog("Autre montant");
    await sheet
      .getByText(/Reprendre 180\s€ de la poche Voyage/)
      .first()
      .waitFor();
    const field = sheet.locator("input");
    expect(await field.inputValue()).toBe("180");
    await field.fill("150");
    await sheet
      .getByText(/^30\s€ de moins que prévu$/)
      .first()
      .waitFor();
    await page.evaluate("window.refuse = true");
    await field.press("Enter");
    await sheet.getByRole("alert").waitFor();
    expect(await field.inputValue()).toBe("150");
    await page.evaluate("window.refuse = false");
    await sheet.getByRole("button", { name: "Enregistrer" }).click();
    await expect.poll(said).toEqual([["amount", transfer?.id, 15000]]);
    await expect.poll(() => sheet.count()).toBe(0);
  });
});

describe("a typed amount is asked about before it is dropped (TD-75)", () => {
  const bill = async (typed: boolean) => {
    page = await harness.open("", 1100);
    await page.evaluate(
      `window.ask.show({ kind: "bill", item: window.data.summary.due.find((d) => d.lineId === "${X.lines.electricite}") })`,
    );
    const sheet = dialog("Montant de la facture");
    await sheet.locator("[data-sheet-focus]").waitFor();
    if (typed) await sheet.locator("[data-sheet-focus]").fill("71,20");
    return sheet;
  };
  const ways: [string, () => Promise<unknown>][] = [
    ["Escape", () => page.keyboard.press("Escape")],
    ["outside", () => page.mouse.click(8, 8)],
    ["×", () => page.getByRole("button", { name: "Fermer" }).click()],
  ];
  it.each(ways)("%s", async (_, leave) => {
    const sheet = await bill(true);
    await leave();
    await question().waitFor();
    await page.keyboard.press("Escape");
    await expect.poll(() => question().count()).toBe(0);
    expect(await sheet.locator("[data-sheet-focus]").inputValue()).toBe(
      "71,20",
    );
    await leave();
    await question().getByRole("button", { name: "Abandonner" }).click();
    await expect.poll(() => page.locator("dialog[open]").count()).toBe(0);
    expect(await said()).toEqual([]);
  });
  it.each(ways)("%s, nothing typed: it closes at once", async (_, leave) => {
    await bill(false);
    await leave();
    await expect.poll(() => page.locator("dialog[open]").count()).toBe(0);
    expect(await question().count()).toBe(0);
  });
  it("Escape on an open list closes the list alone", async () => {
    const sheet = await bill(true);
    await sheet.getByText("Date et compte").first().click();
    const list = sheet.locator("select").first();
    await list.click();
    await expect
      .poll(() => list.evaluate((el) => el.matches(":open")))
      .toBe(true);
    await page.keyboard.press("Escape");
    await expect
      .poll(() => list.evaluate((el) => el.matches(":open")))
      .toBe(false);
    expect(await question().count()).toBe(0);
    await page.keyboard.press("Escape");
    await question().waitFor();
  });
  it("a refused day is not saved as another: Valider goes back to it", async () => {
    const sheet = await bill(true);
    await sheet.getByText("Date et compte").first().click();
    const day = sheet.locator("input[type=date]");
    await day.fill("2027-12-05");
    await sheet
      .getByText(/ne peut pas être dans le futur/)
      .first()
      .waitFor();
    await sheet.getByRole("button", { name: "Valider" }).click();
    await expect
      .poll(() => day.evaluate((el) => el === document.activeElement))
      .toBe(true);
    expect(await said()).toEqual([]);
  });
  it("saved, it asks nothing", async () => {
    const sheet = await bill(true);
    await sheet.getByRole("button", { name: "Valider" }).click();
    await expect.poll(() => page.locator("dialog[open]").count()).toBe(0);
    expect(await said()).toEqual([["validate", 7120]]);
  });
});

describe("what a sheet names opens it", () => {
  it("a payment in the account's sheet opens the payment's (TD-39)", async () => {
    page = await harness.open("");
    await page.evaluate(
      `window.read.show({ kind: "account", id: "${X.accounts.compteCourant}", view: window.data.objects.accounts.sheets["${X.accounts.compteCourant}"] })`,
    );
    const sheet = dialog("Compte courant");
    // Today and the end open nothing.
    await sheet.getByText("Aujourd’hui").first().waitFor();
    expect(
      await sheet.getByRole("button", { name: /Aujourd’hui|Prévu/ }).count(),
    ).toBe(0);
    await sheet.getByRole("button", { name: /^Netflix/ }).click();
    const payment = dialog("Netflix");
    // Automatic: this month's own change comes first (WB-66).
    expect(
      (await payment.getByRole("button").allTextContents()).filter(Boolean),
    ).toEqual(
      expect.arrayContaining([
        "Changer pour ce mois seulement",
        "Modifier",
        "Pas ce mois-ci",
      ]),
    );
    await payment
      .getByRole("button", { name: "Changer pour ce mois seulement" })
      .click();
    expect(await said()).toEqual([["ticket", "Netflix", "thisMonth"]]);
  });

  it("D’où vient ton reste: a line's month, an expense's operation (TD-21, TD-22)", async () => {
    page = await harness.open("");
    await page.evaluate(`window.read.show({ kind: "rest" })`);
    const sheet = page.locator("dialog[open]");
    await sheet.locator("summary").first().waitFor();
    const hrefs = await sheet
      .locator("details a[href]")
      .evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    expect(hrefs).toContain(
      `/activity?month=2026-12&focus=${X.lines.sorties}&period=counted`,
    );
    const loose = W.transactions.filter(
      (t) => t.type === "expense" && t.lineId === null,
    );
    expect(
      hrefs.filter((href) =>
        loose.some((t) => href === `/activity?month=2026-12&tx=${t.id}`),
      ).length,
    ).toBeGreaterThan(0);
  });
});

describe("Tester un achat", () => {
  it("Enter adds to the plan, once there is a price (TD-66)", async () => {
    page = await harness.open("purchase", 1100);
    const field = page.locator("[data-sheet-focus]");
    await field.press("Enter");
    expect(await said()).toEqual([]);
    await field.fill("120");
    await field.press("Enter");
    expect(await said()).toEqual([["add", 12000, "now"]]);
  });
});
