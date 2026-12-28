// setup.plan.add-a-usual-line, in Chromium: the new bar waits empty behind
// its sheet, then draws to its length; at once under reduced motion.
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "@/ui/system/browser-harness.testing";

let harness: BrowserHarness;
beforeAll(async () => {
  harness = await browserHarness({
    name: "setup-line-bar",
    sources: [
      "src/app/setup/steps/line-bar.tsx",
      "src/ui/system/bar-fill.tsx",
      "src/ui/system/icon.tsx",
    ],
    entry: `
      import { createElement as h, useState } from "react";
      import { createRoot } from "react-dom/client";
      import { flushSync } from "react-dom";
      import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
      import { LineBar } from "@/app/setup/steps/line-bar";
      import { ownChange } from "@/ui/pocket/own-change";
      const line = W.lines.find((l) => l.name === "Loyer");
      const group = W.groups.find((g) => g.id === line.groupId);
      function App() {
        const [empty, setEmpty] = useState(true);
        window.saved = () => ownChange(async () => flushSync(() => setEmpty(false)));
        return h("div", { style: { width: 400 } }, h(LineBar, { empty, onClick() {},
          row: { line, group, icon: group.icon, amount: 78000, note: "le 5", outline: false, level: 0.5, spoken: "Loyer" } }));
      }
      createRoot(document.getElementById("root")).render(h(App));
    `,
  });
}, 120_000);
afterAll(() => harness?.close());

it.each([
  [false, ["width"]],
  [true, []],
])("reduced motion %s: plays %j", async (reduced, plays) => {
  const page = await harness.open("", 390);
  await page.emulateMedia({
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  const fill = page.locator(".obj-level");
  const width = () => fill.evaluate((el) => el.getBoundingClientRect().width);
  await fill.waitFor({ state: "attached" });
  expect(await width()).toBe(0);
  const seen = await page.evaluate(async () => {
    await (window as unknown as { saved: () => Promise<void> }).saved();
    const el = document.querySelector(".obj-level") as Element;
    getComputedStyle(el).width;
    return el
      .getAnimations()
      .map((a) => (a as CSSTransition).transitionProperty);
  });
  for (const play of plays) expect(seen).toContain(play);
  if (reduced) expect(seen).toEqual([]);
  await expect.poll(width).toBe(200);
  await page.close();
});
