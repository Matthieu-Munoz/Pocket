// Setup's messages stay above its pinned bar (brief act-gaps), in Chromium:
// on a page shorter than the window the bar isn't at the window's foot but at
// the end of the content, and moves with it without a scroll or a resize.
import type { Page } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "@/ui/system/browser-harness.testing";

let harness: BrowserHarness;
beforeAll(async () => {
  harness = await browserHarness({
    name: "pinned-bar",
    sources: [
      "src/app/setup/steps/step-frame.tsx",
      "src/ui/system/snackbar.tsx",
      "src/ui/system/button.tsx",
    ],
    entry: `
      import { createElement as h, Fragment, useEffect, useState } from "react";
      import { createRoot } from "react-dom/client";
      import { StepButtons } from "@/app/setup/steps/step-frame";
      import { SnackbarProvider, useSnackbar } from "@/ui/system/snackbar";
      const query = new URLSearchParams(location.search);
      const arrives = query.has("arrives");
      function Step() {
        const [rows, setRows] = useState(Number(query.get("rows")));
        const [banner, setBanner] = useState(false);
        const snackbar = useSnackbar();
        useEffect(() => snackbar.show("Ligne supprimée"), [snackbar]);
        return h("div", { style: { minHeight: "100dvh" } },
          h("div", { role: "status" }, banner ? h("p", { style: { height: 56 } }, "Pas de connexion.") : null),
          h("main", null,
            h("div", { className: arrives ? "pocket-arrive" : "" },
              h("button", { id: "remove", onClick: () => setRows(rows - 1) }, "Supprimer"),
              h("button", { id: "add", onClick: () => setRows(rows + 1) }, "Ajouter"),
              h("button", { id: "banner", onClick: () => setBanner(!banner) }, "Hors ligne"),
              Array.from({ length: rows }, (_, i) => h("div", { key: i, style: { height: 56 } }, "Ligne " + i)),
              h(StepButtons, { step: "lines", busy: null, pinned: true, onContinue() {},
                before: h("p", null, "Marge prévue pour un mois complet") }))));
      }
      createRoot(document.getElementById("root")).render(
        h(SnackbarProvider, null, h(Step)));
    `,
  });
});
afterAll(() => harness?.close());

/** From the message's foot to the bar's top, once two frames are drawn. */
const gap = (page: Page) =>
  page.evaluate(async () => {
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    const rect = (at: string) =>
      document.querySelector(at)?.getBoundingClientRect() as DOMRect;
    return Math.round(
      rect("[data-pinned]").top - rect(".pocket-snackbar").bottom,
    );
  });
const press = (page: Page, id: string) =>
  page.evaluate((at) => document.getElementById(at)?.click(), id);

describe.each([
  ["shorter than the window", 5],
  ["taller than the window", 30],
])("on a page %s", (_, rows) => {
  it.each(["remove", "add", "banner"])("%s: just above the bar", async (id) => {
    const page = await harness.open(`rows=${rows}`, 1280);
    await page.locator(".pocket-snackbar").waitFor();
    expect(await gap(page)).toBe(8);
    await press(page, id);
    expect(await gap(page)).toBe(8);
    await page.close();
  });
});

it("just above the bar once the step has arrived", async () => {
  const page = await harness.open("rows=5&arrives", 1280, (p) =>
    p.emulateMedia({ reducedMotion: "no-preference" }),
  );
  await page.locator(".pocket-snackbar").waitFor();
  await page.evaluate(() =>
    Promise.all(
      (document.querySelector(".pocket-arrive") as Element)
        .getAnimations()
        .map((a) => a.finished),
    ),
  );
  expect(await gap(page)).toBe(8);
  await page.close();
});
