// The static 500 page (ledger C-1): what the browser gets when the server
// fails before a page starts. Built once, with no request's nonce, its inline
// scripts are refused when the answer carries the pages' policy (proxy.ts):
// it has to read right and lead back without them. On its own database: the
// spec takes the sessions' table away.
import { sql } from "@pocket/db";
import { fileDb } from "./db";
import { expect, expectAccessible, shotsDir, test } from "./fixtures";

test.afterEach(async () => {
  const db = await fileDb();
  await db.execute(sql`alter table if exists sessions_away rename to sessions`);
});

for (const refused of [true, false]) {
  test(`the server fails, its scripts ${refused ? "refused by the policy" : "allowed"}: the sentence and a way back`, async ({
    page,
    server,
  }) => {
    const asked = new URL("/reports?range=12", server.url).href;
    const refusals: string[] = [];
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (/Content Security Policy/.test(message.text()))
        refusals.push(message.text());
    });
    if (refused) {
      // The proxy fails here, so its policy isn't on the answer; a page that
      // fails after it has it. This is the policy it gives a page.
      const policy = (await fetch(`${server.url}/confidentialite`)).headers.get(
        "content-security-policy",
      );
      expect(policy).toContain("script-src");
      await page.route(asked, async (route) => {
        const response = await route.fetch();
        await route.fulfill({
          response,
          headers: {
            ...response.headers(),
            "content-security-policy": policy ?? "",
          },
        });
      });
    }
    const db = await fileDb();
    await db.execute(sql`alter table sessions rename to sessions_away`);
    const answer = await page.goto(asked);
    expect(answer?.status()).toBe(500);
    expect(refusals.length > 0, "inline scripts refused").toBe(refused);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page).toHaveTitle("Pocket");
    await expect(
      page.getByRole("heading", {
        name: "Le serveur ne répond pas. Réessaie dans un moment.",
      }),
    ).toBeVisible();
    // Pocket's own styles and fonts are there: the pill, the icon's glyph.
    const retry = page.getByRole("link", { name: "Réessayer" });
    expect((await retry.boundingBox())?.height).toBe(40);
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts]
        .filter((font) => font.status === "loaded")
        .map((font) => font.family);
    });
    expect(fonts.join(" ")).toMatch(/materialSymbols/i);
    expect(fonts.join(" ")).toMatch(/Google Sans Flex/i);
    await expectAccessible(page, "the 500 page");

    const dir = shotsDir("p7-web-core");
    if (dir && refused) {
      for (const [size, width] of [
        ["compact", 390],
        ["expanded", 1280],
      ] as const) {
        for (const colorScheme of ["light", "dark"] as const) {
          await page.setViewportSize({ width, height: 844 });
          await page.emulateMedia({ colorScheme });
          await page.screenshot({
            path: `${dir}/500-${size}-${colorScheme}.png`,
          });
        }
      }
    }
    expect(errors).toEqual([]);
    // It asks for the same page again, with its query.
    const again = page.waitForRequest((r) => r.isNavigationRequest());
    await retry.click();
    expect((await again).url()).toBe(asked);
  });
}
