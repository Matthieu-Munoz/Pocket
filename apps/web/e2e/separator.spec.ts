// The thousands separator can be seen after a 1 at every amount size
// (audit R3): _1 800_ never reads _1800_. Measured on the ink, in the
// app's font: the blank columns between the 1 and the 8.
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { expect, test } from "./fixtures";

const NNBSP = " ";

/** Every style an amount is written in; running text widens the separator (`MoneyInText`). */
const STYLES: [name: string, classes: string, text?: true][] = [
  ["hero", "text-amount-hero"],
  ["display", "text-amount-display num-ink"],
  ["display, pencil", "text-amount-display num-pencil"],
  ["title", "text-amount-title num-ink"],
  ["title, pencil", "text-amount-title num-pencil"],
  ["body", "text-amount-body num-ink"],
  ["body, total", "text-amount-body font-semibold num-ink"],
  ["body, pencil", "text-amount-body num-pencil"],
  ["small", "text-amount-small num-ink"],
  ["small, pencil", "text-amount-small num-pencil"],
  ["caption", "text-amount-caption num-ink"],
  ["caption, pencil", "text-amount-caption num-pencil"],
  ["body text", "text-body-large", true],
  ["meta", "text-body-medium", true],
  ["small text", "text-body-small", true],
];

/** Pages whose sentences and metas hold amounts of a thousand or more. */
const URLS = [
  "/",
  "/plan",
  "/accounts",
  `/accounts/pots/${exampleIds.pots.voyage}`,
  `/accounts/loans/${exampleIds.accounts.pretAuto}`,
  "/activity",
  "/subscriptions",
  "/ahead",
  "/reports",
  "/close/2026-11",
];

test.describe("the thousands separator", () => {
  test.use({ deviceScaleFactor: 4 });

  test("shows after a 1 at every size (R3)", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    const gaps: Record<string, number> = {};
    for (const [name, classes, text] of STYLES) {
      await page.evaluate(
        ([classes, sep, text]) => {
          document.querySelector("#separator")?.remove();
          const box = document.createElement("div");
          box.id = "separator";
          box.style.cssText =
            "position:fixed;inset:0;z-index:9999;padding:20px;background:white";
          const line = document.createElement("span");
          line.className = classes as string;
          line.style.color = "black";
          if (text) {
            const space = document.createElement("span");
            space.className = "money-sep";
            space.textContent = sep as string;
            line.append("1", space, "800,00");
          } else line.textContent = `1${sep}800,00`;
          box.append(line);
          document.body.append(box);
        },
        [classes, NNBSP, text] as const,
      );
      const line = page.locator("#separator span").first();
      const box = await line.boundingBox();
      if (!box) throw new Error("No box");
      const png = await page.screenshot({
        clip: {
          x: 0,
          y: box.y,
          width: box.x + box.width + 20,
          height: box.height,
        },
      });
      const size = await line.evaluate((el) =>
        Number.parseFloat(getComputedStyle(el).fontSize),
      );
      const px = await page.evaluate(async (data) => {
        // No fetch of a data: URL: the page's CSP refuses it.
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        const image = await createImageBitmap(new Blob([bytes]));
        const canvas = new OffscreenCanvas(image.width, image.height);
        const draw = canvas.getContext("2d");
        if (!draw) throw new Error("No canvas");
        draw.drawImage(image, 0, 0);
        const { data: rgba } = draw.getImageData(
          0,
          0,
          image.width,
          image.height,
        );
        const ink = Array.from({ length: image.width }, (_, x) => {
          for (let y = 0; y < image.height; y++)
            if ((rgba[(y * image.width + x) * 4] ?? 255) < 128) return true;
          return false;
        });
        const first = ink.indexOf(true);
        const gap = ink.indexOf(false, first);
        return ink.indexOf(true, gap) - gap;
      }, png.toString("base64"));
      gaps[name] = px / 4 / size;
    }
    // Three times the blank between two digits (about 0.09 em).
    for (const [name, gap] of Object.entries(gaps))
      expect(gap, name).toBeGreaterThanOrEqual(0.3);
  });

  test("no amount in running text is left without it", async ({ page }) => {
    for (const url of URLS) {
      await page.goto(url);
      await expect(page.locator("main").first()).toBeVisible();
      await page.waitForTimeout(500);
      // A text node holding a whole grouped number must be in tabular
      // figures, which draw the separator wide; MoneyInText cuts it out.
      const bare = await page.evaluate((sep) => {
        const found: string[] = [];
        const walk = document.createTreeWalker(
          document.body,
          NodeFilter.SHOW_TEXT,
        );
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          const el = n.parentElement;
          if (!el || !new RegExp(`\\d${sep}\\d`).test(n.textContent ?? ""))
            continue;
          // Screen-reader and hidden text isn't drawn.
          const box = el.getBoundingClientRect();
          if (box.width <= 1 || !el.checkVisibility({ opacityProperty: true }))
            continue;
          if (!getComputedStyle(el).fontFeatureSettings.includes("tnum"))
            found.push(n.textContent ?? "");
        }
        return found;
      }, NNBSP);
      expect(bare, url).toEqual([]);
    }
  });
});
