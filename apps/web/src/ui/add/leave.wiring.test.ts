// Add's way out, over the page it was opened from, in Chromium and WebKit:
// while it fades it still holds the page, and the history ends as if it had
// left at once (one step back, whatever is pressed meanwhile).
import type { Page } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Screens, screens } from "../activity/screens-harness.testing";

const where = (p: Page) =>
  p.evaluate(() => location.pathname + location.search);
/** Add has begun to leave: nothing in it can be pressed any more. */
const leaving = (p: Page) =>
  p.waitForFunction(
    () => {
      const add = document.querySelector("dialog.pocket-dialog");
      return !(add as HTMLDialogElement)?.open || (add as HTMLElement).inert;
    },
    null,
    { polling: "raf" },
  );

/** What a frame of the fade shows. */
type Frame = {
  opacity: number;
  path: string;
  modal: boolean;
  under: string | undefined;
};

describe.each(["chromium", "webkit"] as const)("Add leaves, %s", (engine) => {
  let app: Screens;
  let page: Page | undefined;
  beforeAll(async () => {
    app = await screens("add-leave", engine);
  }, 120_000);
  afterAll(async () => {
    await page?.close();
    await app?.close();
  });

  /** /plan, then Activité, then Add over it with 8 € typed; a slow exit. */
  async function add(slow = "600ms") {
    await page?.close();
    page = await app.open("/plan");
    await page.evaluate(() => history.pushState(null, "", "/activity"));
    await page.getByRole("option").first().waitFor();
    await page.evaluate((ms) => {
      document.documentElement.style.setProperty("--duration-exit", ms);
      history.pushState(null, "", "/add");
    }, slow);
    await page.locator("dialog[open]").waitFor();
    await page.waitForTimeout(400);
    await page.keyboard.type("8");
    return page;
  }
  const row = (p: Page) =>
    p.locator("dialog").getByRole("option", { name: /^Animaux/ });

  /** Out, on the page it was over, with one step from there to /plan. */
  async function expectOneStep(p: Page) {
    await expect.poll(() => where(p)).toBe("/activity");
    await p.waitForTimeout(800);
    expect(await where(p)).toBe("/activity");
    expect(await p.locator("dialog[open]").count()).toBe(0);
    expect(
      await p.evaluate(
        () =>
          (window as unknown as { control: { writes: string[] } }).control
            .writes,
      ),
    ).toHaveLength(1);
    await p.evaluate(() => history.back());
    await expect.poll(() => where(p)).toBe("/plan");
  }

  it("fades while it holds the page, then the page takes its URL back", async () => {
    const p = await add();
    const box = await row(p).boundingBox();
    const at = { x: (box?.x ?? 0) + 60, y: (box?.y ?? 0) + 20 };
    // Every frame of the fade, not one at a given time.
    await p.evaluate(({ x, y }) => {
      const fade: Frame[] = [];
      Object.assign(window, { fade });
      const look = () => {
        const dialog = document.querySelector<HTMLDialogElement>(
          "dialog.pocket-dialog",
        );
        const opacity = dialog ? Number(getComputedStyle(dialog).opacity) : 0;
        if (dialog?.inert && opacity > 0 && opacity < 1)
          fade.push({
            opacity,
            path: location.pathname,
            modal: dialog.matches(":modal"),
            under: document
              .elementFromPoint(x, y)
              ?.closest("[data-activity-full], [data-row]")?.tagName,
          });
        requestAnimationFrame(look);
      };
      look();
    }, at);
    await p.mouse.click(at.x, at.y);
    await leaving(p);
    await expect.poll(() => where(p)).toBe("/activity");
    const fade = await p.evaluate(
      () => (window as unknown as { fade: Frame[] }).fade,
    );
    // To its end: the page never takes its URL back part of the way.
    expect(fade.at(-1)?.opacity).toBeLessThan(0.5);
    for (const frame of fade) {
      expect(frame).toMatchObject({ path: "/add", modal: true });
      expect(frame.under).toBeUndefined();
    }
    await expectOneStep(p);
  });

  it("a second click lands on nothing", async () => {
    const p = await add();
    const box = await row(p).boundingBox();
    const [x, y] = [(box?.x ?? 0) + 60, (box?.y ?? 0) + 20];
    await p.mouse.click(x, y);
    await leaving(p);
    await p.mouse.click(x, y);
    // And a row of the page itself, beside Add.
    await p.mouse.click(300, 600);
    await expectOneStep(p);
  });

  it.each(["Enter", "Escape"])("a second %s does nothing", async (key) => {
    const p = await add();
    await row(p).click();
    await leaving(p);
    await p.keyboard.press(key);
    await p.keyboard.press(key);
    await expectOneStep(p);
  });

  it("Back as it leaves is that one step, not a second", async () => {
    const p = await add();
    await row(p).click();
    await leaving(p);
    await p.waitForTimeout(100);
    await p.evaluate(() => history.back());
    await expectOneStep(p);
    // What was saved is still said.
    const again = await add();
    await row(again).click();
    await leaving(again);
    await again.evaluate(() => history.back());
    await again.getByRole("button", { name: "Annuler" }).waitFor();
  });

  // A copy plays the exit when the URL changes before Add has left (browser
  // Back): never beside Add itself, and never after its own whole exit.
  it.each(["alone", "Back"])("is drawn leaving once: %s", async (how) => {
    const p = await add();
    await p.evaluate(() => {
      const seen = { copies: 0, both: 0 };
      Object.assign(window, { seen });
      new MutationObserver((changes) => {
        for (const { addedNodes } of changes)
          for (const node of addedNodes)
            if (
              node instanceof HTMLElement &&
              node.querySelector("dialog.pocket-dialog")
            )
              seen.copies++;
      }).observe(document.body, { childList: true });
      const look = () => {
        const drawn = [...document.querySelectorAll("dialog.pocket-dialog")]
          .map((el) =>
            el.checkVisibility() ? getComputedStyle(el).opacity : 0,
          )
          .filter((opacity) => Number(opacity) > 0);
        if (drawn.length > 1) seen.both++;
        requestAnimationFrame(look);
      };
      look();
    });
    await row(p).click();
    await leaving(p);
    if (how === "Back") {
      await p.waitForTimeout(200);
      await p.evaluate(() => history.back());
    }
    await expectOneStep(p);
    const seen = await p.evaluate(
      () =>
        (window as unknown as { seen: { copies: number; both: number } }).seen,
    );
    expect(seen.both).toBe(0);
    expect(seen.copies).toBeLessThanOrEqual(how === "Back" ? 1 : 0);
  });

  it("Back near the end of the exit is still one step", async () => {
    for (const part of [0.6, 0.9]) {
      const p = await add();
      await row(p).click();
      await leaving(p);
      await p.evaluate(
        (part) =>
          new Promise<void>((done) => {
            const dialog = document.querySelector("dialog.pocket-dialog");
            const look = () => {
              const [play] = dialog?.getAnimations() ?? [];
              if (play && Number(play.currentTime) < 600 * part)
                return requestAnimationFrame(look);
              history.back();
              done();
            };
            look();
          }),
        part,
      );
      await expectOneStep(p);
    }
  });
});
