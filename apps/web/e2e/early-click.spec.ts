// A navigation before the page has finished streaming (ledger G-27): the
// shell is up and its links work while the browser's key and the page under
// it are still on their way. The streamed HTML is then another page's than
// the one asked for; React must drop it, not hydrate the new page on it
// (its Activity boundaries retry that mismatch for ever, and the tab's main
// thread never comes back). And every entry page hydrates with no mismatch.
import type { Page, Request } from "@playwright/test";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { test as base, expect, homeForecast } from "./fixtures";
import { type HeldStream, heldStream } from "./held-stream";

const test = base.extend<{ stream: HeldStream }>({
  stream: async ({ server }, use) => {
    const stream = await heldStream(server.url);
    await use(stream);
    await stream.close();
  },
  // The browser goes through the proxy, its key remembered on that origin.
  baseURL: async ({ stream }, use) => {
    await use(stream.url);
  },
});

/**
 * The tab answers: a timer set in it still rings after half a second, its
 * main thread isn't stuck.
 */
async function expectAlive(page: Page) {
  const answer = await Promise.race([
    page.evaluate(
      () => new Promise<string>((resolve) => setTimeout(resolve, 500, "alive")),
    ),
    new Promise<string>((resolve) => setTimeout(resolve, 5_000, "stuck")),
  ]);
  expect(answer, "the tab's main thread").toBe("alive");
}

/** What the page reports while it runs: a hydration mismatch is one. */
function errorsOf(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

/** Waits until the shell's links are React's (a click before loads the page whole). */
const shellReady = (page: Page) =>
  page.waitForFunction(() =>
    Object.keys(document.querySelector("nav a") ?? {}).some((key) =>
      key.startsWith("__reactProps$"),
    ),
  );

/**
 * Follows the page's router requests; the returned function waits until
 * they are answered and none has moved for half a second (an answer asks for
 * the next): the links' pages prefetched before the click, then the one
 * asked for ready to render while the first is still streaming. That is the
 * order that hung the tab.
 */
function routerRequests(page: Page): () => Promise<void> {
  const open = new Set<Request>();
  let moved = Date.now();
  page.on("request", (request) => {
    if (!request.headers().rsc) return;
    open.add(request);
    moved = Date.now();
  });
  const done = (request: Request) => {
    if (open.delete(request)) moved = Date.now();
  };
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  return () =>
    expect
      .poll(() => open.size === 0 && Date.now() - moved > 500, {
        message: "the router's requests answered",
      })
      .toBe(true);
}

// Every page of the app a browser can open first.
const APP_PAGES = [
  "/",
  "/plan",
  "/accounts",
  `/accounts#account=${exampleIds.accounts.compteCourant}`,
  "/activity",
  "/subscriptions",
  "/ahead",
  "/reports",
  "/check-in",
  "/close/2026-11",
  "/settings",
  "/devices",
  "/phrase",
  "/add",
];

for (const from of APP_PAGES) {
  const [to, label] =
    from === "/reports" ? ["/settings", "Réglages"] : ["/reports", "Rapports"];
  test(`${from}, then ${label} before the page has streamed: the new page shows, the tab answers`, async ({
    page,
    stream,
  }) => {
    const errors = errorsOf(page);
    const answered = routerRequests(page);
    const release = stream.hold();
    await page.goto(from, { waitUntil: "commit" });
    await shellReady(page);
    await answered();
    await page.getByRole("link", { name: label, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`${to}$`));
    await answered();
    release();
    await expectAlive(page);
    await expect(
      page.getByRole("heading", { level: 1, name: label }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test("a reload of Rapports, then Retour to Accueil before it has streamed: Accueil shows, the tab answers", async ({
  page,
  stream,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Rapports", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Rapports" }),
  ).toBeVisible();
  const errors = errorsOf(page);
  const answered = routerRequests(page);
  const release = stream.hold();
  await page.reload({ waitUntil: "commit" });
  await shellReady(page);
  await answered();
  await page.evaluate(() => history.back());
  await expect(page).toHaveURL(/\/$/);
  await answered();
  release();
  await expectAlive(page);
  await expect(page).toHaveTitle("Accueil – Pocket");
  await expect(
    page.getByRole("heading", { level: 1, name: "Rapports" }),
  ).toBeHidden();
  expect(errors).toEqual([]);
});

// What the server sent is what React renders first, whether the stream
// comes at once or late: no page logs a hydration error.
const ENTRIES = [
  ...APP_PAGES,
  "/?month=2026-11",
  "/reports?range=12",
  "/setup/start-day",
  "/setup/groups",
  "/unlock",
  "/confidentialite",
  "/compte/supprimer",
  "/nulle-part",
];

for (const entry of ENTRIES) {
  test(`${entry} hydrates with no mismatch, its stream at once or late`, async ({
    page,
    stream,
  }) => {
    const errors = errorsOf(page);
    const expectEntry = async () => {
      // /unlock redirects to Home. Its shell already has a hidden dialog
      // heading, so reloading on that alone can abort the first document.
      if (entry === "/unlock") {
        await page.waitForURL("/", { waitUntil: "load" });
        await expect(homeForecast(page)).toBeVisible();
      }
      await expect(page.locator("h1, h2").first()).toBeAttached();
    };
    await page.goto(entry);
    await expectEntry();
    const release = stream.hold();
    await page.reload({ waitUntil: "commit" });
    // Past the shell's own hydration.
    await page.waitForTimeout(300);
    release();
    await page.waitForLoadState("networkidle");
    await expectEntry();
    await expectAlive(page);
    expect(errors.filter((e) => !/status of 404/.test(e))).toEqual([]);
  });
}
