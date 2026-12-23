import {
  CONFLICT_MESSAGES,
  type IsoDate,
  type MonthKey,
  SCHEMA_MESSAGES,
} from "@pocket/shared";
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
      import { ApiError, SCHEMA_MESSAGES, idFor } from "@pocket/shared";
      import { exampleWorld, exampleIds } from "@pocket/shared/fixtures/example-world";
      import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
      import { homeData } from "@/ui/home/home-data";
      import { HomeSheets } from "@/ui/home/home-sheets";

      const root = createRoot(document.getElementById("root"));
      const item = ${JSON.stringify(item)};
      const writes = { validate: async (item, real) => {
        window.saved.push(real);
        if (window.refuse === "late") await new Promise((_,reject) => {
          window.finish = () => reject(new ApiError(400,"invalid",SCHEMA_MESSAGES.archivedDestination));
        });
        if (window.refuse === "archive") throw new ApiError(400,"invalid",SCHEMA_MESSAGES.archivedDestination);
        if (window.refuse === "lost") throw new Error("no reply");
      }};
      window.saved = [];
      window.renderSheet = (change) => {
        const world = structuredClone(exampleWorld);
        const when = "${today}T10:00:00.000Z";
        const pot = world.pots.find(p => p.id === exampleIds.pots.epargneGenerale);
        const tx = world.transactions.find(t => t.id === exampleIds.transactions.virementEpargneGenerale);
        if (change === "january") {
          tx.date = "2027-01-05";
          tx.countsFor = tx.occurrenceMonth = "2027-01";
          tx.createdAt = tx.updatedAt = when;
        }
        if (change === "own") tx.id = window.saved[0].transactionId;
        if (!["paid","own","january"].includes(change)) world.transactions = world.transactions.filter(t => t !== tx);
        if (change === "skipped") world.overrides.push({
          id: idFor("lineOverride", [item.lineId,item.month]), lineId: item.lineId, month: item.month,
          amount: 0, createdAt: when, updatedAt: when,
        });
        if (change === "pot") pot.archivedAt = when;
        if (change === "account" || change === "payer") {
          const id = change === "payer" ? exampleIds.accounts.compteCourant : pot.accountId;
          world.accounts.find(a => a.id === id).archivedAt = when;
        }
        const data = homeData(stateFromWorld(world), {today:"${today}"});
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
      // It fades away first.
      await expect.poll(() => page.getByRole("alert").count()).toBe(0);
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

it.each(["paid", "skipped"])(
  "blocks a stale December form after that occurrence was %s",
  async (change) => {
    const page = await harness.open("");
    try {
      const button = page.getByRole("button", { name: "Valider", exact: true });
      await button.waitFor();
      const amount = page.locator("[data-sheet-focus]");
      await amount.fill("125");
      await page.evaluate(`window.renderSheet('${change}')`);
      await expect.poll(() => button.isDisabled()).toBe(true);
      expect(await page.getByRole("alert").textContent()).toContain(
        change === "paid"
          ? CONFLICT_MESSAGES.automaticEntryExists
          : CONFLICT_MESSAGES.changedDue,
      );
      await page
        .locator("form")
        .evaluate((f) => (f as HTMLFormElement).requestSubmit());
      expect(await page.evaluate("window.saved")).toEqual([]);
      // January can be settled while the selected December occurrence waits.
      await page.evaluate("window.renderSheet('january')");
      await expect.poll(() => button.isEnabled()).toBe(true);
      expect(await amount.inputValue()).toBe("125");
      await button.click();
      expect(await page.evaluate("window.saved")).toEqual([
        expect.objectContaining({ amount: 12500 }),
      ]);
    } finally {
      await page.close();
    }
  },
);

it.each(["archive", "lost"])(
  "preserves the form's transaction ID after a racing %s response",
  async (failure) => {
    const page = await harness.open("");
    try {
      const button = page.getByRole("button", { name: "Valider", exact: true });
      await page.evaluate(`window.refuse='${failure}'`);
      await button.click();
      await page.getByRole("alert").waitFor();
      if (failure === "archive") {
        await page.evaluate("window.renderSheet('pot')");
        await expect.poll(() => button.isDisabled()).toBe(true);
        await page.evaluate("window.renderSheet(null)");
        await expect.poll(() => page.getByRole("alert").count()).toBe(0);
      } else {
        await page.evaluate("window.renderSheet('own')");
      }
      await page.evaluate("window.refuse=null");
      await button.click({ timeout: 2000 });
      const saved = (await page.evaluate("window.saved")) as {
        transactionId: string;
      }[];
      expect(saved).toHaveLength(2);
      expect(saved[0]?.transactionId).toBeTruthy();
      expect(saved[1]?.transactionId).toBe(saved[0]?.transactionId);
    } finally {
      await page.close();
    }
  },
);

it("discards an archive refusal delivered after restoration", async () => {
  const page = await harness.open("");
  try {
    const button = page.getByRole("button", { name: "Valider", exact: true });
    await page.evaluate("window.refuse='late'");
    await button.click();
    await page.evaluate("window.renderSheet('pot')");
    await page.getByRole("alert").waitFor();
    await page.evaluate("window.renderSheet(null)");
    await expect.poll(() => page.getByRole("alert").count()).toBe(0);
    await page.evaluate("window.finish()");
    await expect.poll(() => button.isEnabled()).toBe(true);
    expect(await page.getByRole("alert").count()).toBe(0);
  } finally {
    await page.close();
  }
});
