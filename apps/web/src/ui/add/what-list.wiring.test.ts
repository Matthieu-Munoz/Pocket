// _C'était quoi ?_ while it is typed in: a press on a row saves, so nothing
// that has left may be drawn over it.
import type { Page } from "@playwright/test";
import { afterAll, beforeAll, expect, it } from "vitest";
import { type Screens, screens } from "../activity/screens-harness.testing";

let app: Screens;
let page: Page | undefined;
beforeAll(async () => {
  app = await screens("what-list");
}, 120_000);
afterAll(async () => {
  await page?.close();
  await app?.close();
});

it("new rows fade in; one that leaves leaves nothing behind", async () => {
  page = await app.open("/add");
  const list = page.locator("dialog").getByRole("listbox");
  await list.getByRole("option").first().waitFor();
  await page.evaluate(() => {
    const seen: { faded: string[]; copies: number } = { faded: [], copies: 0 };
    Object.assign(window, { seen });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (this.closest("dialog") && this.getAttribute("role") === "option")
        seen.faded.push(this.textContent ?? "");
      return animate.call(this, frames, options);
    };
    const look = () => {
      seen.copies += document.querySelectorAll("[data-row-out]").length;
      requestAnimationFrame(look);
    };
    look();
  });
  const seen = () =>
    (page as Page).evaluate(
      () =>
        (window as unknown as { seen: { faded: string[]; copies: number } })
          .seen,
    );
  const before = await list.getByRole("option").allTextContents();
  await page.getByRole("combobox", { name: "C’était quoi ?" }).fill("Cour");
  await expect
    .poll(async () => (await list.getByRole("option").allTextContents()).length)
    .not.toBe(before.length);
  await page.waitForTimeout(300);
  const { faded, copies } = await seen();
  expect(copies).toBe(0);
  // Only what is new.
  expect(faded.length).toBeGreaterThan(0);
  for (const text of faded) expect(before).not.toContain(text);
});
