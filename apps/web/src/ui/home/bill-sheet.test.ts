import { type IsoDate, type MonthKey, SCHEMA_MESSAGES } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "../system/browser-harness.testing";
import { homeData } from "./home-data";

const today = "2027-01-06" as IsoDate;
const month = "2026-12" as MonthKey;
const transactions = W.transactions.filter(
  (t) => t.id !== X.transactions.virementEpargneGenerale,
);
const data = homeData(stateFromWorld({ ...W, transactions }), { today });
if (data.kind !== "month") throw new Error("Missing January");
const item = data.summary.due.find(
  (d) => d.lineId === X.lines.epargneGenerale && d.month === month,
);

let harness: BrowserHarness;
beforeAll(async () => {
  harness = await browserHarness({
    name: "bill-sheet",
    sources: [
      "src/ui/home/bill-sheet.tsx",
      "src/ui/objects/sheet.tsx",
      "src/ui/system/dialog.tsx",
      "src/ui/system/icon-button.tsx",
      "src/ui/system/tooltip.tsx",
      "src/ui/objects/sheet-error.tsx",
      "src/ui/system/button.tsx",
      "src/ui/objects/amount-entry.tsx",
      "src/ui/objects/sheet-keypad.tsx",
      "src/ui/objects/sheet-rows.tsx",
    ],
    entry: `
      import { createElement as h } from "react";
      import { createRoot } from "react-dom/client";
      import { HomeSheets } from "@/ui/home/home-sheets";

      const root = createRoot(document.getElementById("root"));
      const item = ${JSON.stringify(item)};
      const base = ${JSON.stringify(data)};
      const writes = { validate: async (item, real) => window.saved.push(real) };
      window.saved = [];
      window.renderSheet = (archived) => {
        const data = structuredClone(base);
        const when = "${today}T10:00:00.000Z";
        const pot = data.pots.find(p => p.id === "${X.pots.epargneGenerale}");
        if (archived === "pot") pot.archivedAt = when;
        if (archived === "account" || archived === "payer") {
          const id = archived === "payer" ? "${X.accounts.compteCourant}" : pot.accountId;
          data.allAccounts.find(a => a.id === id).archivedAt = when;
          data.payers = data.payers.filter(a => a.id !== id);
        }
        root.render(h(HomeSheets, {
          data, writes, read: { open: false },
          ask: { open: true, round: 1, shown: { kind: "bill", item }, isOpen: () => true },
          onSaved() {}, onAskClosed() {}, onReadClosed() {}
        }));
      };
      window.renderSheet(location.search.slice(1));
    `,
  });
});
afterAll(async () => {
  await harness?.close();
});

it.each(["pot", "account"])(
  "blocks the pending deposit when its %s is archived",
  async (kind) => {
    expect(item).toMatchObject({ status: "due", planned: 10000 });
    const page = await harness.open(
      kind === "pot" ? "" : kind,
      kind === "pot" ? 375 : 1100,
    );
    try {
      const button = page.getByRole("button", { name: "Valider", exact: true });
      await button.waitFor({ timeout: 5000 });
      if (kind === "pot") {
        await page.emulateMedia({ reducedMotion: "no-preference" });
        expect(await button.isEnabled()).toBe(true);
        await page.evaluate("window.renderSheet('pot')");
      }
      await expect.poll(() => button.isDisabled()).toBe(true);
      expect(await page.getByRole("alert").textContent()).toContain(
        SCHEMA_MESSAGES.archivedDestination,
      );
      await page
        .locator("form")
        .evaluate((f) => (f as HTMLFormElement).requestSubmit());
      expect(await page.evaluate("window.saved")).toEqual([]);
      await page.evaluate("window.renderSheet(null)");
      await expect.poll(() => button.isEnabled()).toBe(true);
      expect(await page.getByRole("alert").count()).toBe(0);
      await button.press("Enter");
      await expect
        .poll(() => page.evaluate("window.saved"))
        .toEqual([
          expect.objectContaining({
            amount: 10000,
            accountId: X.accounts.compteCourant,
            date: "2026-12-05",
          }),
        ]);
    } finally {
      await page.close();
    }
  },
);

it("an archived payer can be replaced without changing the deposit destination", async () => {
  const page = await harness.open("payer");
  try {
    const button = page.getByRole("button", { name: "Valider", exact: true });
    const payer = page.getByRole("combobox");
    expect(await payer.inputValue()).toBe("");
    await button.click();
    expect(await page.evaluate("window.saved")).toEqual([]);
    expect(await payer.getAttribute("aria-invalid")).toBe("true");
    await payer.selectOption(X.accounts.especes);
    await button.click();
    expect(await page.evaluate("window.saved")).toEqual([
      expect.objectContaining({ accountId: X.accounts.especes, amount: 10000 }),
    ]);
  } finally {
    await page.close();
  }
});
