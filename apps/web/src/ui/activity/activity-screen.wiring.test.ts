// Activité itself, on the real commands: where a write, a refusal or an undo
// leaves the list, the focus and the page (the review of 23 December).
import type { Page } from "@playwright/test";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Screens, screens } from "./screens-harness.testing";

type Control = {
  control: { refuse: boolean; delay: number; writes: string[] };
  hold: () => void;
  release: () => void;
  plays: Record<string, number>;
};
let app: Screens;
let page: Page | undefined;
beforeAll(async () => {
  app = await screens("activity-screen");
}, 120_000);
afterAll(async () => {
  await page?.close();
  await app?.close();
});
async function open(path: string, width = 390) {
  await page?.close();
  page = await app.open(path, { width });
  await page.getByRole("option").first().waitFor();
  return page;
}
const where = (p: Page) =>
  p.evaluate(() => location.pathname + location.search + location.hash);
const act = (p: Page, what: (w: Control) => void) =>
  p.evaluate(`(${what.toString()})(window)`);
const focused = (p: Page) => p.evaluate(() => document.activeElement?.id);
const op = (p: Page, id: string) => p.locator(`[id="operation-${id}"]`);
/** The open operation's own ⋮: the list's rows and tags have theirs. */
const openMenu = (p: Page) =>
  p
    .getByRole("article")
    .getByRole("button", { name: "Plus d’actions" })
    .click();
async function deleteOpen(p: Page) {
  await openMenu(p);
  await p.getByRole("menuitem", { name: "Supprimer" }).click();
  await expect.poll(() => where(p)).not.toContain("tx=");
}
const ids = (p: Page) =>
  p
    .getByRole("option")
    .evaluateAll((rows) => rows.map((r) => r.id.replace("operation-", "")));

describe("Séparer une partie", () => {
  it("asks before its typed amount is lost, from a row and from the open one", async () => {
    const p = await open("/activity", 1280);
    const [first = ""] = await ids(p);
    const sheet = p.getByRole("dialog", { name: "Séparer une partie" });
    const ask = p.getByRole("alertdialog");
    const split = () =>
      p.getByRole("menuitem", { name: "Séparer une partie" }).click();
    for (const from of ["row", "page"]) {
      if (from === "row") await op(p, first).click({ button: "right" });
      else {
        await op(p, first).click();
        await openMenu(p);
      }
      await split();
      // Nothing typed: it just closes.
      await sheet.waitFor();
      await p.keyboard.press("Escape");
      await sheet.waitFor({ state: "hidden" });
      expect(await ask.count()).toBe(0);
      if (from === "row") await op(p, first).click({ button: "right" });
      else await openMenu(p);
      await split();
      const typed = sheet.getByRole("textbox", { name: /^Montant/ });
      await typed.fill("1,5");
      await p.keyboard.press("Escape");
      await ask.getByRole("button", { name: "Continuer" }).click();
      expect(await typed.inputValue()).toBe("1,5");
      await p.keyboard.press("Escape");
      await ask.getByRole("button", { name: "Abandonner" }).click();
      await sheet.waitFor({ state: "hidden" });
    }
  }, 60_000);
});

describe("a refused delete (phone)", () => {
  it("reopens nothing the person has left, with two on their way", async () => {
    const p = await open("/activity");
    const [first = "", second = ""] = await ids(p);
    await act(p, (w) => {
      w.hold();
      w.control.refuse = true;
    });
    await op(p, first).click();
    await deleteOpen(p);
    // Another operation opened: the first one's page is left for good.
    await op(p, second).click();
    await p.getByRole("article").waitFor();
    await deleteOpen(p);
    await act(p, (w) => w.release());
    await expect.poll(() => where(p)).toContain(`tx=${second}`);
    await p.waitForTimeout(300);
    expect(await where(p)).toContain(`tx=${second}`);
  });

  it("then Retour finds the list where it was, on that row", async () => {
    const p = await open("/activity?extra=60");
    const id = (await ids(p))[30] ?? "";
    await op(p, id).scrollIntoViewIfNeeded();
    // The header has grown compact.
    await p.waitForTimeout(500);
    expect(await p.evaluate(() => scrollY)).toBeGreaterThan(300);
    const top = async () => (await op(p, id).boundingBox())?.y ?? Number.NaN;
    const before = await top();
    await op(p, id).click();
    await p.getByRole("article").waitFor();
    await act(p, (w) => {
      w.control.refuse = true;
    });
    await openMenu(p);
    await p.getByRole("menuitem", { name: "Supprimer" }).click();
    await p.getByText("Refus de test").waitFor();
    await expect.poll(() => where(p)).toContain(`tx=${id}`);
    await p.getByRole("button", { name: "Retour à l’activité" }).click();
    await expect.poll(() => focused(p)).toBe(`operation-${id}`);
    await p.waitForTimeout(500);
    expect(Math.abs((await top()) - before)).toBeLessThan(2);
  });
});

describe("Annuler on a deleted row", () => {
  async function deleted(p: Page) {
    const id = (await ids(p))[1] ?? "";
    await op(p, id).focus();
    await p.keyboard.press("Delete");
    await expect.poll(() => op(p, id).count()).toBe(0);
    return id;
  }
  it("puts the focus on the row that came back", async () => {
    for (const how of ["mouse", "keyboard"]) {
      const p = await open("/activity");
      const id = await deleted(p);
      const undo = p.getByRole("button", { name: "Annuler" });
      if (how === "mouse") await undo.click();
      else {
        await undo.focus();
        await p.keyboard.press("Enter");
      }
      await op(p, id).waitFor();
      await p.waitForTimeout(500);
      expect(await focused(p), how).toBe(`operation-${id}`);
    }
  });
  it("leaves it where the person has put it since", async () => {
    const p = await open("/activity", 1280);
    const id = await deleted(p);
    await act(p, (w) => {
      w.control.delay = 300;
    });
    await p.getByRole("button", { name: "Annuler" }).click();
    const search = p.getByRole("searchbox").first();
    await search.focus();
    await op(p, id).waitFor();
    await p.waitForTimeout(400);
    expect(await search.evaluate((el) => el === document.activeElement)).toBe(
      true,
    );
  });
});

describe("the person's own change", () => {
  const watchRows = (p: Page) =>
    act(p, (w) => {
      w.plays = {};
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, options) {
        const id = (typeof options === "object" && options.id) || "?";
        w.plays[id] = (w.plays[id] ?? 0) + 1;
        return animate.call(this, frames, options);
      };
    });
  const plays = (p: Page) =>
    p.evaluate(() => (window as unknown as Control).plays);

  it("Refaire aujourd’hui from a line: the other rows fade in, none of them opens", async () => {
    const p = await open(
      `/activity?extra=300&focus=${exampleIds.lines.courses}`,
      1280,
    );
    await p.getByRole("option").first().click();
    await openMenu(p);
    await watchRows(p);
    await p.getByRole("menuitem", { name: /Refaire/ }).click();
    await expect.poll(() => where(p)).not.toContain("focus=");
    await p.waitForTimeout(500);
    const seen = await plays(p);
    // The new purchase alone may, in the list it was asked from.
    expect(seen["row-open"] ?? 0).toBeLessThan(2);
    expect(seen["row-in"] ?? 0).toBeGreaterThan(0);
    // Those in the window, not the whole month.
    expect(seen["row-in"]).toBeLessThan(40);
  });

  it("in the list they are looking at, a row still opens", async () => {
    const p = await open("/activity", 1280);
    await p.getByRole("option").first().click();
    await openMenu(p);
    await watchRows(p);
    await p.getByRole("menuitem", { name: /Refaire/ }).click();
    await p.waitForTimeout(700);
    expect((await plays(p))["row-open"]).toBe(1);
  });
});

it("Tout afficher keeps the focus once a line has nothing left", async () => {
  const p = await open(
    `/activity?month=2026-12&period=counted#focus=${exampleIds.lines.cadeaux}`,
  );
  while (await p.getByRole("option").count()) {
    const n = await p.getByRole("option").count();
    await p.getByRole("option").first().focus();
    await p.keyboard.press("Delete");
    await expect.poll(() => p.getByRole("option").count()).toBeLessThan(n);
  }
  await p.waitForTimeout(700);
  await p.getByRole("button", { name: "Tout afficher" }).first().focus();
  await p.keyboard.press("Enter");
  await p.waitForTimeout(400);
  expect(await p.evaluate(() => document.activeElement !== document.body)).toBe(
    true,
  );
});
