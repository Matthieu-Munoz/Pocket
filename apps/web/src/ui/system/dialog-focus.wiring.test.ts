// Where a dialog puts the focus as it opens, in Chromium: a dialog drawn by
// React has no `autofocus` attribute of its own, and what scrolls in it takes
// the focus before its fields do.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type BrowserHarness, browserHarness } from "./browser-harness.testing";

let harness: BrowserHarness;
beforeAll(async () => {
  harness = await browserHarness({
    name: "dialog-focus",
    sources: ["src/ui/system/dialog.tsx", "src/ui/system/button.tsx"],
    entry: `
      import { createElement as h, Fragment, useState } from "react";
      import { createRoot } from "react-dom/client";
      import { Button } from "@/ui/system/button";
      import { Dialog } from "@/ui/system/dialog";
      const kind = new URLSearchParams(location.search).get("kind");
      const long = Array.from({ length: 40 }, (_, i) => h("p", { key: i }, "Une ligne de texte."));
      const actions = h(Fragment, null,
        h(Button, { variant: "text" }, "Abandonner"),
        h(Button, { variant: "text", autoFocus: true }, "Continuer"));
      const form = h("form", null,
        h("div", { inert: true }, h("button", { type: "button" }, "Réessayer")),
        h("input", { "aria-label": "Nom" }), long, h("input", { "aria-label": "Note" }));
      function App() {
        const [open, set] = useState(false);
        const close = () => set(false);
        return h(Fragment, null,
          h("button", { id: "open", onClick: () => set(true) }, "Ouvrir"),
          kind === "form"
            ? h(Dialog, { open, onClose: close, title: "Un groupe", form: true }, open ? form : null)
            : kind === "text"
              ? h(Dialog, { open, onClose: close, title: "À lire" }, long)
              : h(Dialog, { open, onClose: close, title: "Abandonner ?", alert: true, actions },
                  kind === "long" ? long : null));
      }
      createRoot(document.getElementById("root")).render(h(App));
    `,
  });
});
afterAll(() => harness?.close());

async function opened(kind: string, height: number) {
  const page = await harness.open(`kind=${kind}`, 900);
  await page.setViewportSize({ width: 900, height });
  await page.locator("#open").click();
  await page.locator("dialog[open]").waitFor();
  const at = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    return (
      el.ariaLabel ?? (el.dataset.scroller === "" ? "scroller" : el.textContent)
    );
  });
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "detached" });
  const back = await page.evaluate(() => document.activeElement?.id);
  await page.close();
  return { at, back };
}

describe.each([800, 420])("in a window %i high", (height) => {
  it("a question opens on the button it names, however long its text", async () => {
    for (const kind of ["short", "long"])
      expect(await opened(kind, height)).toEqual({
        at: "Continuer",
        back: "open",
      });
  });

  it("a form opens on its first field, not on what scrolls", async () => {
    expect((await opened("form", height)).at).toBe("Nom");
  });

  it("a text with nothing to press keeps the focus where its keys scroll", async () => {
    expect((await opened("text", height)).at).toBe("scroller");
  });
});
