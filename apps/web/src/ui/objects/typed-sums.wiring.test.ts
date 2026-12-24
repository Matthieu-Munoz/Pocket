// Sums and refused pastes in the web's amount fields, in Chromium: the
// form's field (MoneyField) and the sheets' big amount (AmountEntry), with a
// line of its own and without one.
import type { Page } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "../system/browser-harness.testing";

let harness: BrowserHarness;
beforeAll(async () => {
  harness = await browserHarness({
    name: "typed-sums",
    sources: [
      "src/ui/objects/amount-entry.tsx",
      "src/ui/system/money-field.tsx",
      "src/ui/system/money-field-total.tsx",
      "src/ui/system/text-field.tsx",
      "src/ui/system/field-frame.tsx",
      "src/ui/system/cross-fade.tsx",
      "src/ui/checkin/checkin-screen.tsx",
      "src/ui/system/button.tsx",
      "src/ui/plan/editor-parts.tsx",
    ],
    entry: `
      import { createElement as h, useState } from "react";
      import { createRoot } from "react-dom/client";
      import { rawCents } from "@/ui/add/amount";
      import { FixForm } from "@/ui/checkin/checkin-screen";
      import { AmountEntry } from "@/ui/objects/amount-entry";
      import { useSheetAmount } from "@/ui/objects/sheet-keypad";
      import { EditorAmount } from "@/ui/plan/editor-parts";
      import { MoneyField } from "@/ui/system/money-field";
      const mode = new URLSearchParams(location.search);
      function Sheet() {
        const { raw, entry, onKey } = useSheetAmount(mode.get("start") ?? "");
        const [saved, save] = useState(null);
        const cents = rawCents(raw);
        return h("form", { onSubmit: (e) => { e.preventDefault(); save(cents); } },
          h(AmountEntry, { ...entry, ink: true, note: mode.has("note") ? "Prévu 68 €" : undefined }),
          h("p", { id: "after", className: "my-3" }, "Suite"),
          h("button", { type: "submit", disabled: !cents }, "Valider"),
          h("button", { type: "button", onClick: () => onKey("back") }, "Effacer"),
          h("button", { type: "button", onClick: () => onKey("5") }, "5"),
          h("output", null, saved === null ? "" : String(saved)));
      }
      function Form() {
        const [value, set] = useState(6800);
        const [saved, save] = useState(null);
        return h("form", { onSubmit: (e) => { e.preventDefault(); save(value); } },
          h(MoneyField, { label: "Montant", value, onValueChange: set, supportingText: "Ce mois-ci" }),
          h("p", { id: "after" }, "Suite"),
          h("button", { type: "submit" }, "Valider"),
          h("button", { type: "button", onClick: () => set(4200) }, "Proposer 42"),
          h("output", null, saved === null ? "" : String(saved)));
      }
      // Plan's editors: the steps beside the figure, and the button outside
      // the form it belongs to.
      function Plan() {
        const [value, set] = useState(6800);
        const [saved, save] = useState(null);
        return h("div", null,
          h("form", { id: "plan", onSubmit: (e) => { e.preventDefault(); save(value); } },
            h(EditorAmount, { label: "Montant", value, onValueChange: (cents) => set(cents), step: true })),
          h("p", { id: "after" }, "Suite"),
          h("button", { type: "submit", form: "plan" }, "Valider"),
          h("output", null, saved === null ? "" : String(saved)));
      }
      // The sheets whose form has a gap: À venir's project, an Abonnement.
      function Gap() {
        const { entry } = useSheetAmount("68");
        return h("form", { className: mode.get("gap") + " gap-3" },
          h(AmountEntry, entry),
          h("p", { id: "after" }, "Suite"));
      }
      // Rapports' Prévoir: the figure beside its stepper, a sentence under it.
      function Beside() {
        const { entry } = useSheetAmount("450");
        return h("div", { className: "grid gap-3" },
          h("div", { className: "flex items-center gap-2" },
            h("div", { className: "me-auto min-w-0 [--entry-width:calc(min(100vw,26.875rem)-10rem)]" },
              h("div", { className: "w-fit" },
                h("small", { className: "block text-object-detail" }, "Par mois, dès janvier"),
                h(AmountEntry, entry))),
            h("button", { type: "button", className: "size-12 shrink-0" }, "−"),
            h("button", { type: "button", className: "size-12 shrink-0" }, "+")),
          h("p", { id: "after" }, "Ta marge prévue passe de 582,35 € à 145,35 €."));
      }
      function Point() {
        const [saved, save] = useState(null);
        return h("div", null,
          h(FixForm, { balance: 139516, onFix: save }),
          h("output", null, saved === null ? "" : String(saved)));
      }
      const shown = mode.has("form") ? Form : mode.has("plan") ? Plan : mode.has("gap") ? Gap : mode.has("beside") ? Beside : mode.has("point") ? Point : Sheet;
      createRoot(document.getElementById("root")).render(h(shown));
    `,
  });
});
afterAll(async () => {
  await harness?.close();
});

const saved = (page: Page) => page.locator("output").textContent();
/** Presses the button that saves, whether or not it can be. */
const press = (page: Page, name = "Valider") =>
  page.getByRole("button", { name }).click({ force: true });
const total = (page: Page) => page.locator("[data-sum-total]");
const top = (page: Page) =>
  page.locator("#after").evaluate((el) => el.getBoundingClientRect().top);
/** A real paste, without the system's clipboard. */
const paste = (page: Page, text: string) =>
  page.getByLabel("Montant").evaluate((el, value) => {
    const field = el as HTMLInputElement;
    const { value: was, selectionStart: a, selectionEnd: b } = field;
    const next = was.slice(0, a ?? 0) + value + was.slice(b ?? 0);
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(field, next);
    field.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }),
    );
  }, text);

describe.each([
  ["a form's field", "form"],
  ["a sheet's amount", "start=68"],
  ["a sheet's amount with its own line", "start=68&note"],
])("%s", (_name, query) => {
  const open = async () => {
    const page = await harness.open(query, 500);
    const field = page.getByLabel("Montant");
    await field.focus();
    // The box has taken its focused border: what is under it is where it stays.
    await page.evaluate(async () => {
      const frame = () => new Promise(requestAnimationFrame);
      await document.fonts.ready;
      await frame();
      await frame();
      await Promise.all(document.getAnimations().map((a) => a.finished));
      await frame();
    });
    return { page, field };
  };

  it("shows a sum as typed, its total under it, and moves nothing", async () => {
    const { page, field } = await open();
    const at = await top(page);
    await field.pressSequentially("12+");
    expect(await field.inputValue()).toBe("12+");
    expect(await total(page).count()).toBe(0);
    await field.pressSequentially("3,50");
    expect(await field.inputValue()).toBe("12+3,50");
    await expect.poll(() => total(page).textContent()).toContain("15,50");
    expect(await top(page)).toBe(at);
    expect(await page.getByText(/Ce mois-ci|Prévu 68/).count()).toBe(0);
    // Said once the typing pauses, not per key.
    const said = page.getByText("15 euros 50", { exact: true });
    expect(await said.count()).toBe(0);
    await said.waitFor({ state: "attached" });
    // Left incomplete again, the last total stays.
    for (let i = 0; i < 4; i++) await field.press("Backspace");
    expect(await field.inputValue()).toBe("12+");
    await expect.poll(() => total(page).textContent()).toMatch(/^15\s€$/);
    await field.press("Backspace");
    await expect.poll(() => total(page).count()).toBe(0);
  });

  it("becomes its total when left, and saves it", async () => {
    const { page, field } = await open();
    await field.pressSequentially("1200+45,30");
    await field.press("Tab");
    await expect
      .poll(async () => (await field.inputValue()).replace(/\s/g, ""))
      .toBe("1245,30");
    await page.getByRole("button", { name: "Valider" }).click();
    expect(await page.locator("output").textContent()).toBe("124530");
  });

  it("Enter saves the total and leaves what is typed as it stands", async () => {
    const { page, field } = await open();
    await field.pressSequentially("12+3,50");
    await field.press("Enter");
    expect(await page.locator("output").textContent()).toBe("1550");
    expect(await field.inputValue()).toBe("12+3,50");
  });

  it("the pointer saves too: nothing slips from under it", async () => {
    const { page, field } = await open();
    await field.pressSequentially("12+3,50");
    await page.getByRole("button", { name: "Valider" }).click();
    expect(await page.locator("output").textContent()).toBe("1550");
  });

  it("another window taking the focus settles nothing", async () => {
    const { field } = await open();
    await field.pressSequentially("12+");
    await field.evaluate((el) => {
      el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      el.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    await field.pressSequentially("3");
    expect(await field.inputValue()).toBe("12+3");
  });

  it("a paste that is no amount says so, changes nothing, and goes at the next key", async () => {
    const { page, field } = await open();
    const at = await top(page);
    for (const [text, words] of [
      ["bonjour", "Indique un montant"],
      ["1.234", "Deux chiffres après la virgule au maximum"],
    ] as const) {
      await field.selectText();
      await paste(page, text);
      expect(await field.inputValue()).toBe("68");
      await page.getByText(words).waitFor();
      expect(await top(page)).toBe(at);
    }
    await field.press("End");
    await field.press("5");
    expect(await field.inputValue()).toBe("685");
    await expect
      .poll(() => page.getByText("Deux chiffres après").count())
      .toBe(0);
  });

  it("a paste refused saves nothing until the field is edited", async () => {
    const { page, field } = await open();
    await field.selectText();
    await paste(page, "bonjour");
    const why = page.getByText("Indique un montant");
    await why.waitFor();
    await press(page);
    expect(await field.inputValue()).toBe("68");
    expect(await why.count()).toBe(1);
    await field.focus();
    await field.press("Enter");
    expect(await saved(page)).toBe("");
    expect(await why.count()).toBe(1);
    // Edited, it is worth what it shows.
    await field.press("End");
    await field.press("Backspace");
    await expect.poll(() => why.count()).toBe(0);
    await press(page);
    expect(await saved(page)).toBe("600");
  });

  it("takes the same amount put back after a paste refused", async () => {
    const { page, field } = await open();
    await field.selectText();
    await paste(page, "bonjour");
    await page.getByText("Indique un montant").waitFor();
    await field.selectText();
    await paste(page, "68");
    await expect
      .poll(() => page.getByText("Indique un montant").count())
      .toBe(0);
    await page.getByRole("button", { name: "Valider" }).click();
    expect(await page.locator("output").textContent()).toBe("6800");
  });

  it("reads a sum pasted", async () => {
    const { page, field } = await open();
    await field.selectText();
    await paste(page, "12+3,50");
    expect(await field.inputValue()).toBe("12+3,50");
    await expect.poll(() => total(page).textContent()).toContain("15,50");
  });
});

describe("a form's field", () => {
  it("an amount put there from outside ends the refusal", async () => {
    const page = await harness.open("form", 500);
    const field = page.getByLabel("Montant");
    const why = page.getByText("Indique un montant");
    for (const value of ["42", "42"]) {
      await field.selectText();
      await paste(page, "bonjour");
      await why.waitFor();
      await press(page, "Proposer 42");
      await expect.poll(() => why.count()).toBe(0);
      expect(await field.inputValue()).toBe(value);
    }
    await press(page);
    expect(await saved(page)).toBe("4200");
  });

  it("empty, ⌫ ends the refusal: there is nothing else to erase", async () => {
    const page = await harness.open("form", 500);
    const field = page.getByLabel("Montant");
    await field.fill("");
    await paste(page, "bonjour");
    const why = page.getByText("Indique un montant");
    await why.waitFor();
    await field.press("Backspace");
    await expect.poll(() => why.count()).toBe(0);
  });
});

describe("Plan's amount", () => {
  it("Enter saves with a button outside the form, the text left as typed", async () => {
    const page = await harness.open("plan", 500);
    const field = page.getByLabel("Montant");
    await field.focus();
    await field.pressSequentially("12+3,50");
    await field.press("Enter");
    expect(await saved(page)).toBe("1550");
    expect(await field.inputValue()).toBe("12+3,50");
  });

  it("a step goes on from the amount a refused paste left there", async () => {
    const page = await harness.open("plan", 500);
    const field = page.getByLabel("Montant");
    await field.focus();
    await field.selectText();
    await paste(page, "bonjour");
    const why = page.getByText("Indique un montant");
    await why.waitFor();
    await press(page);
    expect(await saved(page)).toBe("");
    await page.getByRole("button", { name: "Augmenter" }).click();
    await expect.poll(() => why.count()).toBe(0);
    expect(await field.inputValue()).toBe("69");
    await press(page);
    expect(await saved(page)).toBe("6900");
  });
});

describe("the room for a sum's total", () => {
  it.each(["grid", "flex flex-col"])("adds nothing in a %s", async (gap) => {
    const page = await harness.open(`gap=${gap.replace(" ", "+")}`, 500);
    const field = page.getByLabel("Montant");
    await page.evaluate(() => document.fonts.ready);
    const under = () =>
      field.evaluate((el) => {
        const figure = el.closest("label") as HTMLElement;
        const next = document.getElementById("after") as HTMLElement;
        return (
          next.getBoundingClientRect().top -
          figure.getBoundingClientRect().bottom
        );
      });
    // The form's own gap, and no other.
    expect(await under()).toBe(12);
    await field.focus();
    await field.pressSequentially("12+3,50");
    await expect.poll(() => total(page).count()).toBe(1);
    expect(await under()).toBe(12);
  });
});

describe("a sheet's amount", () => {
  it("left on 1.234, says why; the keypad mends it", async () => {
    const page = await harness.open("", 500);
    const field = page.getByLabel("Montant");
    await field.pressSequentially("1.234");
    expect(await page.getByRole("alert").count()).toBe(0);
    await field.press("Tab");
    await page.getByRole("alert").getByText("Deux chiffres").waitFor();
    await page.getByRole("button", { name: "Effacer" }).click();
    expect(await field.inputValue()).toBe("1,23");
    await expect.poll(() => page.getByRole("alert").count()).toBe(0);
  });

  it("never joins what a typed space parts", async () => {
    const page = await harness.open("", 500);
    const field = page.getByLabel("Montant");
    await field.pressSequentially("1\u202f23");
    expect(await field.inputValue()).toBe("1\u202f23");
    expect(
      await page.getByRole("button", { name: "Valider" }).isDisabled(),
    ).toBe(true);
  });

  it("the point erased by the keypad is still a point", async () => {
    const page = await harness.open("", 500);
    const field = page.getByLabel("Montant");
    await field.pressSequentially("1.234");
    await page.getByRole("button", { name: "Effacer" }).click();
    await field.press("End");
    await field.pressSequentially("4,56");
    expect(await field.inputValue()).toBe("1\u202f234,56");
  });

  it("a key goes on with the amount a refused paste left there", async () => {
    const page = await harness.open("start=68", 500);
    const field = page.getByLabel("Montant");
    await field.focus();
    await paste(page, "bonjour");
    await page.getByRole("button", { name: "5", exact: true }).click();
    expect(await field.inputValue()).toBe("685");
  });
});

describe("Point de la semaine's balance", () => {
  it("a paste refused saves nothing until it is edited", async () => {
    const page = await harness.open("point", 390);
    const field = page.getByLabel("Montant");
    const why = page.getByRole("alert").getByText("Indique un montant");
    const fix = "Corriger le solde";
    const refuse = async () => {
      await field.selectText();
      await paste(page, "bonjour");
      await why.waitFor();
      await press(page, fix);
      expect(await saved(page)).toBe("");
      expect(await why.count()).toBe(1);
    };
    await field.fill("120");
    await refuse();
    expect(await field.inputValue()).toBe("120");
    // The same balance put back over itself counts again.
    await field.selectText();
    await paste(page, "120");
    await expect.poll(() => why.count()).toBe(0);
    // So does its sign.
    await refuse();
    await page.getByRole("button", { name: "Changer de signe" }).click();
    await expect.poll(() => why.count()).toBe(0);
    await press(page, fix);
    expect(await saved(page)).toBe("-12000");
  });

  it("empty or a sign alone, says nothing when left", async () => {
    const page = await harness.open("point", 390);
    const field = page.getByLabel("Montant");
    const alert = page.getByRole("alert");
    await field.focus();
    await field.press("Tab");
    expect(await alert.count()).toBe(0);
    await field.focus();
    await page.getByRole("button", { name: "Changer de signe" }).click();
    expect(await field.inputValue()).toBe("−");
    expect(await alert.count()).toBe(0);
    await field.focus();
    await field.press("Tab");
    expect(await alert.count()).toBe(0);
    // What more keys could still finish is said once left.
    await field.focus();
    await field.press("End");
    await field.pressSequentially("1.234");
    expect(await alert.count()).toBe(0);
    await field.press("Tab");
    await alert.getByText("Deux chiffres").waitFor();
  });
});

describe("a refusal under an amount beside its stepper", () => {
  for (const width of [390, 320])
    it(`never runs over the sentence below, at ${width}px`, async () => {
      const page = await harness.open("beside", width);
      const field = page.getByLabel("Montant");
      await page.evaluate(() => document.fonts.ready);
      const at = await top(page);
      // One line holds in the room already there: a total, a short refusal.
      await field.fill("");
      await field.pressSequentially("5+3");
      await expect.poll(() => total(page).count()).toBe(1);
      expect(await top(page)).toBe(at);
      await field.fill("");
      await field.pressSequentially("5x");
      await page.getByText("Indique un montant").waitFor();
      expect(await top(page)).toBe(at);
      await field.fill("");
      await field.pressSequentially("5,12");
      const left = (await field.boundingBox())?.x;
      await field.press("3");
      const why = page.getByRole("alert").getByText("Deux chiffres");
      await why.waitFor();
      const box = await why.boundingBox();
      if (!box) throw Error("no message");
      expect(box.y + box.height).toBeLessThanOrEqual(await top(page));
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      // The figure keeps its place: its box doesn't widen with the message.
      expect((await field.boundingBox())?.x).toBeLessThanOrEqual(left ?? 0);
    });
});
