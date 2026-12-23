// The kit's wiring in Chromium (the Wave A reviews): each test fails if the
// wiring it names is undone, not only the helpers under it.
// - useModalDialog as a whole: hiding the screen (a hidden Activity, as Next
//   keeps a left screen) then showing it keeps a closed dialog closed.
// - Menu: focuses its first item on every open, not only the first.
// - MonthList: its sheet header (handle, title, Fermer) is gone from medium.
// - MoneyField: plain text while focused, grouped text once left.
import type { Page } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type BrowserHarness, browserHarness } from "./browser-harness.testing";
import { formatMoneyInput, restingMoneyText } from "./money-field-logic";

const entry = `
  import { Activity, createElement as h, useRef, useState } from "react";
  import { createRoot } from "react-dom/client";
  import { flushSync } from "react-dom";
  import { useModalDialog } from "@/ui/system/dialog";
  import { Menu } from "@/ui/system/menu";
  import { MoneyField } from "@/ui/system/money-field";
  import { MonthList } from "@/ui/pocket/month-list";

  function Modal() {
    const ref = useRef(null);
    const [open, setOpen] = useState(false);
    useModalDialog(ref, open, { onClose: () => setOpen(false) });
    window.openModal = () => flushSync(() => setOpen(true));
    return [
      h("output", { key: "o", id: "owner" }, open ? "open" : "closed"),
      h("dialog", { key: "d", ref, id: "modal" }, h("button", { type: "button" }, "Dedans")),
    ];
  }
  function Screen() {
    const [hidden, setHidden] = useState(false);
    window.hideScreen = (value) => flushSync(() => setHidden(value));
    return h(Activity, { mode: hidden ? "hidden" : "visible" }, h(Modal));
  }

  const items = [
    { label: "Modifier", icon: "edit", onSelect() {} },
    { label: "Archiver", icon: "archive", onSelect() {} },
  ];
  function Menus() {
    return h("div", { style: { padding: 40 } }, h(Menu, { items, label: "Plus d’actions" }));
  }

  const rows = ["2026-12", "2026-11"].map((month, i) => ({
    month, title: i ? "Novembre" : "Décembre", range: null,
    spoken: i ? "Novembre" : "Décembre", closed: false,
    isCurrent: i === 0, isFuture: false, selected: i === 0, disabled: false,
  }));
  function Months() {
    return h(MonthList, { open: true, onClose() {}, title: "Choisir un mois", rows, onSelect() {} });
  }

  function Money() {
    const [value, setValue] = useState(123456);
    return h("div", { style: { padding: 16 } },
      h(MoneyField, { label: "Montant", value, onValueChange: (c) => setValue(c) }),
      h("button", { type: "button" }, "Ailleurs"));
  }

  const mode = new URLSearchParams(location.search).get("mode");
  const view = { modal: Screen, menu: Menus, months: Months, money: Money }[mode];
  createRoot(document.getElementById("root")).render(h(view));
`;

let harness: BrowserHarness;
let page: Page | undefined;

beforeAll(async () => {
  harness = await browserHarness({
    name: "kit-wiring",
    entry,
    sources: [
      "src/ui/system/dialog.tsx",
      "src/ui/system/menu.tsx",
      "src/ui/system/money-field.tsx",
      "src/ui/system/text-field.tsx",
      "src/ui/system/field-frame.tsx",
      "src/ui/system/icon-button.tsx",
      "src/ui/system/icon.tsx",
      "src/ui/system/tooltip.tsx",
      "src/ui/system/button.tsx",
      "src/ui/pocket/month-list.tsx",
    ],
  });
}, 120_000);

afterAll(async () => {
  await page?.close();
  await harness?.close();
});

async function at(query: string, width?: number) {
  await page?.close();
  page = await harness.open(query, width);
  return page;
}

describe("useModalDialog, wired (RC18)", () => {
  it("opens with showModal and tells its owner when Escape closes it", async () => {
    const p = await at("mode=modal");
    await p.evaluate(() =>
      (window as unknown as { openModal(): void }).openModal(),
    );
    await expect
      .poll(() =>
        p.evaluate(() =>
          (document.getElementById("modal") as HTMLDialogElement).matches(
            ":modal",
          ),
        ),
      )
      .toBe(true);
    await p.keyboard.press("Escape");
    await expect.poll(() => p.locator("#owner").textContent()).toBe("closed");
  });

  it("hidden then shown again, the dialog stays closed and so does its owner", async () => {
    const p = await at("mode=modal");
    const modal = () =>
      p.evaluate(
        () => (document.getElementById("modal") as HTMLDialogElement).open,
      );
    await p.evaluate(() =>
      (window as unknown as { openModal(): void }).openModal(),
    );
    await expect.poll(modal).toBe(true);
    const hide = (value: boolean) =>
      p.evaluate(
        (v) =>
          (window as unknown as { hideScreen(v: boolean): void }).hideScreen(v),
        value,
      );
    await hide(true);
    // The close event arrives a task after hiding.
    await p.waitForTimeout(50);
    await hide(false);
    await p.waitForTimeout(50);
    expect(await modal()).toBe(false);
    expect(await p.locator("#owner").textContent()).toBe("closed");
  });
});

describe("Menu, wired", () => {
  it("focuses its first item on every open", async () => {
    const p = await at("mode=menu");
    const trigger = p.getByRole("button", { name: "Plus d’actions" });
    const focused = () =>
      p.evaluate(() => document.activeElement?.textContent ?? "");
    for (const round of [1, 2, 3]) {
      await trigger.click();
      await expect
        .poll(focused, { message: `open ${round}` })
        .toMatch(/Modifier$/);
      await p.keyboard.press("Escape");
      await expect.poll(() => p.getByRole("menu").isVisible()).toBe(false);
    }
  });
});

describe("MonthList, wired", () => {
  it("shows its sheet header on a phone and hides it from medium", async () => {
    const phone = await at("mode=months", 375);
    await expect
      .poll(() =>
        phone.getByRole("heading", { name: "Choisir un mois" }).isVisible(),
      )
      .toBe(true);
    expect(
      await phone.getByRole("button", { name: "Fermer" }).isVisible(),
    ).toBe(true);
    const wide = await at("mode=months", 840);
    await expect.poll(() => wide.getByRole("listbox").isVisible()).toBe(true);
    expect(
      await wide.getByRole("heading", { name: "Choisir un mois" }).isVisible(),
    ).toBe(false);
    expect(await wide.getByRole("button", { name: "Fermer" }).isVisible()).toBe(
      false,
    );
  });
});

describe("MoneyField, wired (AS-25 web side)", () => {
  it("shows the plain text while focused and the grouped text once left", async () => {
    const p = await at("mode=money");
    const field = p.getByRole("textbox", { name: "Montant" });
    const plain = formatMoneyInput(123456);
    const resting = restingMoneyText(plain);
    expect(plain).not.toBe(resting);
    expect(await field.inputValue()).toBe(resting);
    await field.focus();
    expect(await field.inputValue()).toBe(plain);
    await p.getByRole("button", { name: "Ailleurs" }).focus();
    expect(await field.inputValue()).toBe(resting);
  });

  it.each(["a click", "the keyboard"])(
    "is all selected on %s, so typing replaces the amount",
    async (way) => {
      const p = await at("mode=money");
      const field = p.getByRole("textbox", { name: "Montant" });
      if (way === "a click") await field.click();
      else await p.keyboard.press("Tab");
      await p.keyboard.type("98");
      expect(await field.inputValue()).toBe("98");
    },
  );

  it("puts the caret where a second click lands", async () => {
    const p = await at("mode=money");
    const field = p.getByRole("textbox", { name: "Montant" });
    await field.click();
    await field.click();
    const caret = await field.evaluate((el: HTMLInputElement) => [
      el.selectionStart,
      el.selectionEnd,
    ]);
    expect(caret[0]).toBe(caret[1]);
  });
});
