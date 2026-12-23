// A sheet with a form in Chromium: every way out asks once something was
// typed, none does before, and a double click opens a sheet for good.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "../system/browser-harness.testing";

let harness: BrowserHarness;
beforeAll(async () => {
  harness = await browserHarness({
    name: "guarded-sheet",
    sources: [
      "src/ui/objects/sheet.tsx",
      "src/ui/system/dialog.tsx",
      "src/ui/system/icon-button.tsx",
      "src/ui/system/button.tsx",
    ],
    entry: `
      import { createElement as h, useState } from "react";
      import { createRoot } from "react-dom/client";
      import { ObjectSheet, SheetDraft } from "@/ui/objects/sheet";
      import { LeaveGuardProvider } from "@/ui/pocket/leave-guard";
      function App() {
        const [open, set] = useState(false);
        const [text, type] = useState("");
        return h("main", null,
          h("button", { id: "open", onClick: () => set(true),
            style: { position: "fixed", inset: "0 auto auto 0", width: 90, height: 60 } }, "Ouvrir"),
          h(ObjectSheet, { open, title: "Projet", onClose: () => { set(false); type(""); } },
            h(SheetDraft, { typed: text !== "" }),
            h("input", { "aria-label": "Nom", value: text, onChange: (e) => type(e.target.value) })));
      }
      createRoot(document.getElementById("root")).render(h(LeaveGuardProvider, null, h(App)));
    `,
  });
});
afterAll(async () => {
  await harness?.close();
});

async function sheet(typed: string) {
  const page = await harness.open("", 900);
  await page.locator("#open").click();
  const dialog = page.getByRole("dialog", { name: "Projet" });
  await dialog.waitFor();
  if (typed) await dialog.getByLabel("Nom").fill(typed);
  const ways = {
    Escape: () => page.keyboard.press("Escape"),
    "Escape with the focus gone": async () => {
      await page.evaluate(() =>
        (document.activeElement as HTMLElement | null)?.blur(),
      );
      await page.keyboard.press("Escape");
    },
    Fermer: () => dialog.getByRole("button", { name: "Fermer" }).click(),
    "the scrim": () => page.mouse.click(880, 20),
  };
  return { page, dialog, ways, ask: page.getByRole("alertdialog") };
}
const WAYS = [
  "Escape",
  "Escape with the focus gone",
  "Fermer",
  "the scrim",
] as const;

describe("ObjectSheet with a SheetDraft", () => {
  it.each(WAYS)("%s asks before what was typed is lost", async (way) => {
    const { page, dialog, ways, ask } = await sheet("Canapé");
    try {
      await ways[way]();
      await ask.waitFor();
      await ask.getByRole("button", { name: "Continuer" }).click();
      await ask.waitFor({ state: "hidden" });
      expect(await dialog.getByLabel("Nom").inputValue()).toBe("Canapé");
      await ways[way]();
      await ask.getByRole("button", { name: "Abandonner" }).click();
      await dialog.waitFor({ state: "hidden" });
    } finally {
      await page.close();
    }
  });

  it.each(WAYS)("%s closes at once with nothing typed", async (way) => {
    const { page, dialog, ways, ask } = await sheet("");
    try {
      await ways[way]();
      await dialog.waitFor({ state: "hidden" });
      expect(await ask.count()).toBe(0);
    } finally {
      await page.close();
    }
  });

  it("stays open when the press that opened it was a double click", async () => {
    const page = await harness.open("", 900);
    try {
      await page.locator("#open").dblclick();
      const dialog = page.getByRole("dialog", { name: "Projet" });
      await dialog.waitFor();
      await page.waitForTimeout(300);
      expect(await dialog.isVisible()).toBe(true);
    } finally {
      await page.close();
    }
  });
});
