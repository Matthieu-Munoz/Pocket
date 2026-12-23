// When Point writes its week done (weekly-check-in.md § As locked), in
// Chromium: once its last answer can't be undone, or as the page is left.
import type { Page } from "@playwright/test";
import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "../system/browser-harness.testing";

let harness: BrowserHarness;
let page: Page;
beforeAll(async () => {
  harness = await browserHarness({
    name: "week-done",
    sources: ["src/ui/system/snackbar.tsx"],
    entry: `
      import { Activity, createElement as h, useRef, useState } from "react";
      import { createRoot } from "react-dom/client";
      import { flushSync } from "react-dom";
      import { useWeekDone } from "@/ui/checkin/use-week-done";
      import { ownChange } from "@/ui/pocket/own-change";
      import { SnackbarProvider, useSnackbar } from "@/ui/system/snackbar";

      window.wrote = 0;
      window.failures = 0;
      function Point() {
        const [pending, setPending] = useState(false);
        const undoing = useRef(0);
        const bar = useSnackbar();
        const week = useWeekDone(pending, undoing, async () => {
          window.wrote += 1;
          if (window.refuse) throw new Error("no");
        }, () => { window.failures += 1; });
        window.answer = () => {
          bar.show("Solde vérifié", { label: "Annuler", onAction: () => {
            undoing.current += 1;
            window.undone = () => { undoing.current -= 1; setPending(false); };
          } });
          flushSync(() => setPending(true));
        };
        // Answered from an operation's menu or its page: their Annuler is
        // theirs, a write like any other screen's.
        window.answeredElsewhere = () => {
          bar.show("Dépense rangée dans Courses", { label: "Annuler", onAction: () => {
            ownChange(() => new Promise((landed, refused) => {
              window.undone = () => { setPending(false); landed(); };
              window.undoRefused = () => refused(new Error("no"));
            })).catch(() => bar.show("Réessaie."));
          } });
          flushSync(() => setPending(true));
        };
        window.answeredLate = () => {
          bar.show("Solde vérifié", { label: "Annuler", onAction() {} });
          week.lastAnswered();
        };
        return h("p", null, week.settled ? "settled" : "open");
      }
      function App() {
        const [hidden, hide] = useState(false);
        window.hide = (value) => flushSync(() => hide(value));
        return h(SnackbarProvider, null, h(Activity, { mode: hidden ? "hidden" : "visible" }, h(Point)));
      }
      createRoot(document.getElementById("root")).render(h(App));
    `,
  });
}, 120_000);
afterAll(() => harness?.close());
afterEach(() => page?.close());

const wrote = () => page.evaluate("window.wrote");
const undo = () => page.getByRole("button", { name: "Annuler" });

it("left with the last answer still to undo: written once, and its Annuler goes", async () => {
  page = await harness.open("");
  await page.evaluate("window.answer()");
  await undo().waitFor();
  expect(await wrote()).toBe(0);
  await page.evaluate("window.hide(true)");
  await expect.poll(wrote).toBe(1);
  await expect.poll(() => undo().count()).toBe(0);
  // Back on it, and left again: nothing more.
  await page.evaluate("window.hide(false)");
  await page.evaluate("window.hide(true)");
  expect(await wrote()).toBe(1);
});

it("left while its Annuler is on its way: the week stays open", async () => {
  page = await harness.open("");
  await page.evaluate("window.answer()");
  await undo().click();
  await page.evaluate("window.hide(true)");
  await page.evaluate("window.undone()");
  await page.waitForTimeout(500);
  expect(await wrote()).toBe(0);
});

it("left before the last answer is saved: written as it lands, its Annuler never offered", async () => {
  page = await harness.open("");
  await page.evaluate("window.hide(true)");
  await page.evaluate("window.answeredLate()");
  await expect.poll(wrote).toBe(1);
  await expect.poll(() => undo().count()).toBe(0);
});

it("stayed on: once Annuler has gone; refused, it says so once and leaving tries again", async () => {
  page = await harness.open("");
  await page.evaluate("window.refuse = true");
  await page.evaluate("window.answer()");
  await page.waitForTimeout(1000);
  expect(await wrote()).toBe(0);
  await expect.poll(wrote, { timeout: 12_000 }).toBe(1);
  await page.waitForTimeout(700);
  expect(await wrote()).toBe(1);
  expect(await page.evaluate("window.failures")).toBe(1);
  await page.evaluate("window.refuse = false");
  await page.evaluate("window.hide(true)");
  await expect.poll(wrote).toBe(2);
});

it("answered from an operation's menu: its Annuler on its way keeps the week open", async () => {
  page = await harness.open("");
  await page.evaluate("window.answeredElsewhere()");
  await undo().click();
  // Several looks at the snackbar, already gone.
  await page.waitForTimeout(1000);
  expect(await wrote()).toBe(0);
  await page.evaluate("window.undone()");
  await page.waitForTimeout(700);
  expect(await wrote()).toBe(0);
});

it("left while that Annuler is on its way: the week stays open", async () => {
  page = await harness.open("");
  await page.evaluate("window.answeredElsewhere()");
  await undo().click();
  await page.evaluate("window.hide(true)");
  await page.evaluate("window.undone()");
  await page.waitForTimeout(500);
  expect(await wrote()).toBe(0);
});

it("that Annuler refused: the answer stands, the week is written", async () => {
  page = await harness.open("");
  await page.evaluate("window.answeredElsewhere()");
  await undo().click();
  await page.waitForTimeout(500);
  expect(await wrote()).toBe(0);
  await page.evaluate("window.undoRefused()");
  await expect.poll(wrote).toBe(1);
});
