// Clôture's two typed sheets in Chromium: what was typed or picked in one is
// asked about before it is dropped (plan of the actions round, decision 6).
import type { Page } from "@playwright/test";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "@/ui/system/browser-harness.testing";

let harness: BrowserHarness;
let page: Page;

beforeAll(async () => {
  harness = await browserHarness({
    name: "close-typed-sheets",
    sources: [
      "src/ui/close/bills-slip.tsx",
      "src/ui/objects/sheet.tsx",
      "src/ui/objects/amount-entry.tsx",
      "src/ui/system/dialog.tsx",
      "src/ui/system/button.tsx",
      "src/ui/system/icon-button.tsx",
      "src/ui/system/disclosure.tsx",
      "src/ui/system/date-field.tsx",
      "src/ui/system/select.tsx",
    ],
    entry: `
      import { createElement as h, useState } from "react";
      import { createRoot } from "react-dom/client";
      import { PaidSheet, ShareSheet } from "@/ui/close/bills-slip";
      import { LeaveGuardProvider } from "@/ui/pocket/leave-guard";

      window.said = [];
      const bill = {
        name: "Électricité", month: "2026-11", planned: 6800, amount: 6800,
        date: "2026-11-10", accountId: "a",
      };
      const from = {
        today: "2026-12-10",
        rules: [{ from: "2026-01", day: 1 }],
        accounts: [{ id: "a", name: "Compte courant" }, { id: "b", name: "Compte joint" }],
      };
      function App() {
        const [open, setOpen] = useState(true);
        const close = () => setOpen(false);
        const done = (said) => { window.said.push(said); close(); };
        return location.search === "?share"
          ? h(ShareSheet, { target: open ? { put: 5000, max: 12640 } : null, onClose: close, onShare: done })
          : h(PaidSheet, { target: open ? bill : null, from, onClose: close, onPaid: done });
      }
      createRoot(document.getElementById("root")).render(h(LeaveGuardProvider, null, h(App)));
    `,
  });
}, 120_000);
afterAll(() => harness?.close());
afterEach(() => page?.close());

const question = () =>
  page.getByRole("alertdialog", { name: /Abandonner les modifications/ });
const open = () => page.locator("dialog[open]");
const field = () => open().first().getByRole("textbox").first();

const typed: [string, string, () => Promise<unknown>, () => Promise<string>][] =
  [
    [
      "the amount paid",
      "",
      () => field().fill("71,20"),
      () => field().inputValue(),
    ],
    [
      "the day it was paid",
      "",
      async () => {
        await page.getByText("Date et compte").click();
        await page.getByLabel(/^Date/).fill("2026-11-12");
      },
      () => page.getByLabel(/^Date/).inputValue(),
    ],
    [
      "the account it was paid from",
      "",
      async () => {
        await page.getByText("Date et compte").click();
        await page.getByLabel("Compte", { exact: true }).selectOption("b");
      },
      () => page.getByLabel("Compte", { exact: true }).inputValue(),
    ],
    [
      "the pot's share",
      "share",
      () => field().fill("85,50"),
      () => field().inputValue(),
    ],
  ];
const ways: [string, () => Promise<unknown>][] = [
  ["Escape", () => page.keyboard.press("Escape")],
  ["outside", () => page.mouse.click(8, 8)],
  ["×", () => page.getByRole("button", { name: "Fermer" }).click()],
];

describe.each(typed)("%s", (_, query, type, value) => {
  it.each(ways)("%s asks first", async (_, leave) => {
    page = await harness.open(query, 1100);
    await type();
    const kept = await value();
    // The sheet hears of a change in an effect: a key in the same frame,
    // which only a script sends, would come first.
    await page.evaluate(
      () =>
        new Promise((done) => requestAnimationFrame(() => setTimeout(done))),
    );
    await leave();
    await question().waitFor();
    await question()
      .getByRole("button", { name: "Continuer l’édition" })
      .click();
    await expect.poll(() => question().count()).toBe(0);
    expect(await value()).toBe(kept);
    await leave();
    await question().getByRole("button", { name: "Abandonner" }).click();
    await expect.poll(() => open().count()).toBe(0);
    expect(await page.evaluate("window.said")).toEqual([]);
  });
});

describe.each(["", "share"])("nothing changed (?%s)", (query) => {
  it.each(ways)("%s closes at once", async (_, leave) => {
    page = await harness.open(query, 1100);
    await field().waitFor();
    await leave();
    await expect.poll(() => open().count()).toBe(0);
    expect(await question().count()).toBe(0);
  });

  it("saved, it asks nothing", async () => {
    page = await harness.open(query, 1100);
    await field().fill("71,20");
    await page.getByRole("button", { name: "Valider" }).click();
    await expect.poll(() => open().count()).toBe(0);
    expect(await question().count()).toBe(0);
    expect(await page.evaluate("window.said.length")).toBe(1);
  });
});

it("a refused day is never saved as the one before: Valider goes back to it", async () => {
  page = await harness.open("", 1100);
  const row = page.getByText("Date et compte");
  await row.click();
  const day = page.getByLabel(/^Date/);
  await day.fill("2027-11-12");
  await page
    .getByText(/ne peut pas être dans le futur/)
    .first()
    .waitFor();
  await row.click();
  await page.getByRole("button", { name: "Valider" }).click();
  await expect
    .poll(() => day.evaluate((el) => el === document.activeElement))
    .toBe(true);
  expect(await page.evaluate("window.said")).toEqual([]);
  await day.fill("2026-11-12");
  await page.getByRole("button", { name: "Valider" }).click();
  await expect.poll(() => open().count()).toBe(0);
  expect(await page.evaluate("window.said")).toMatchObject([
    { date: "2026-11-12", amount: 6800 },
  ]);
});
