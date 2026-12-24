// What a page asks the server for (local-first design § 9.3): the page and
// the month, whatever is open on it. The records it names and what is
// searched stay in the browser, and the emoji all come in one image.
import type { Page } from "@playwright/test";
import {
  type ExampleWorld,
  exampleWorld,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { browserBack, expect, expectSearched, test } from "./fixtures";

const RESTO = X.transactions.sortiesResto;
const WORDS = "zanzibar";

test.use({ seed: exampleWorld });
test.setTimeout(90_000);

/** Every id of the budget, at any depth. */
function idsOf(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const v of value) idsOf(v, found);
  else if (value && typeof value === "object")
    for (const [key, v] of Object.entries(value))
      if (key === "id" && typeof v === "string") found.add(v);
      else idsOf(v, found);
  return found;
}
const IDS = [...idsOf(exampleWorld)];

/** All the browser sends: address, headers and body. */
async function sentBy(page: Page) {
  const sent: string[] = [];
  const emoji = new Set<string>();
  const waiting: Promise<unknown>[] = [];
  page.context().on("request", (r) => {
    if (/emoji|sprite/.test(new URL(r.url()).pathname))
      emoji.add(new URL(r.url()).pathname);
    waiting.push(
      r
        .allHeaders()
        .catch(() => r.headers())
        .then((headers) =>
          sent.push(
            `${r.method()} ${r.url()} ${JSON.stringify(headers)} ${r.postData() ?? ""}`,
          ),
        ),
    );
  });
  return {
    emoji,
    all: async () => {
      await page.waitForLoadState("networkidle");
      await Promise.all(waiting);
      return sent;
    },
  };
}

/** What `sent` holds of the budget, encoded or not. */
function budgetIn(sent: string[]): string[] {
  const words = [...IDS, WORDS, ...["account=", "pot=", "loan=", "line="]];
  return sent.flatMap((request) => {
    let plain = request;
    try {
      plain = decodeURIComponent(request);
    } catch {}
    return words
      .filter((w) => request.includes(w) || plain.includes(w))
      .map((w) => `${w} in ${request.slice(0, 300)}`);
  });
}

const visible = (page: Page, name: RegExp | string) =>
  page.getByRole("link", { name }).filter({ visible: true }).first();

/** What each page shows once it is there. */
const PAGES: [name: string, href: string, there: (p: Page) => Promise<void>][] =
  [
    ["Home", "/", (p) => expect(visible(p, "Plan")).toBeVisible()],
    [
      "an account",
      `/accounts#account=${X.accounts.compteCourant}`,
      (p) => expect(p).toHaveTitle("Compte courant – Pocket"),
    ],
    [
      "a pot",
      `/accounts#pot=${X.pots.voyage}`,
      (p) => expect(p).toHaveTitle("Voyage – Pocket"),
    ],
    [
      "a loan",
      `/accounts#loan=${X.accounts.pretAuto}`,
      (p) =>
        expect(
          p.getByRole("button", { name: /^Prêt auto, reste/ }),
        ).toHaveAttribute("aria-expanded", "true"),
    ],
    [
      "a line of the plan",
      `/plan?month=2026-12#line=${X.lines.courses}`,
      (p) =>
        expect(p.getByRole("region", { name: "Détail" })).toContainText(
          "Courses",
        ),
    ],
    [
      "an operation",
      `/activity#tx=${RESTO}`,
      (p) => expect(p.getByRole("article")).toBeVisible(),
    ],
    [
      "a line's operations",
      `/activity?month=2026-12&period=counted#focus=${X.lines.courses}`,
      (p) => expect(p.getByRole("option").first()).toBeVisible(),
    ],
    [
      "À venir",
      `/ahead#pot-${X.pots.voyage}`,
      (p) =>
        expect(p.getByRole("slider", { name: "Mois affiché" })).toBeVisible(),
    ],
    [
      "Add",
      `/add#line=${X.lines.courses}`,
      (p) => expect(p.getByRole("textbox", { name: /^Montant/ })).toBeVisible(),
    ],
  ];

for (const [name, href, there] of PAGES)
  test(`${name}: its link, a reload and a sync send no record`, async ({
    page,
  }) => {
    const { all } = await sentBy(page);
    await page.goto(href);
    await there(page);
    await page.waitForLoadState("networkidle");
    await page.reload();
    await there(page);
    expect(new URL(page.url()).hash).toBe(new URL(href, page.url()).hash);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    expect(budgetIn(await all())).toEqual([]);
  });

test("from page to page by their links, and Back", async ({ page }) => {
  const { all } = await sentBy(page);
  await page.goto("/");
  await visible(page, "Comptes").click();
  await visible(page, /^Compte courant,/).click();
  await expect(page).toHaveTitle("Compte courant – Pocket");
  await expect(page).toHaveURL(/\/accounts#account=/);
  await visible(page, "Plan").click();
  await expect(page).toHaveURL(/\/plan$/);
  await visible(page, "Activité").click();
  await expect(page).toHaveURL(/\/activity$/);
  // Plan, kept hidden, has rows too.
  await page.getByRole("option").filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/activity#tx=/);
  await visible(page, "À venir").click();
  await expect(page).toHaveURL(/\/ahead/);
  await page.goBack();
  await expect(page.getByRole("article")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/activity$/);
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveTitle("Compte courant – Pocket");
  await page.getByRole("link", { name: "Ajouter une dépense" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(budgetIn(await all())).toEqual([]);
});

test("what is searched stays in the browser: typed, reloaded, left and come back to", async ({
  page,
}) => {
  const { all } = await sentBy(page);
  await page.goto("/activity");
  const search = page.getByRole("searchbox").filter({ visible: true });
  await search.fill(WORDS);
  await expectSearched(page, WORDS);
  await page.reload();
  await expect(search).toHaveValue(WORDS);
  await visible(page, "Plan").click();
  await expect(page).toHaveURL(/\/plan$/);
  await browserBack(page);
  await expect(search).toHaveValue(WORDS);
  expect(page.url()).not.toContain(WORDS);
  expect(budgetIn(await all())).toEqual([]);
});

/** Links from before: asked for once as they are, then never again. */
const OLD: [from: string, to: string, there: (p: Page) => Promise<void>][] = [
  [
    `/accounts/${X.accounts.compteCourant}`,
    `/accounts#account=${X.accounts.compteCourant}`,
    (p) => expect(p).toHaveTitle("Compte courant – Pocket"),
  ],
  [
    `/accounts/pots/${X.pots.voyage}`,
    `/accounts#pot=${X.pots.voyage}`,
    (p) => expect(p).toHaveTitle("Voyage – Pocket"),
  ],
  [
    `/plan?line=${X.lines.courses}&month=2026-12`,
    `/plan?month=2026-12#line=${X.lines.courses}`,
    (p) =>
      expect(p.getByRole("region", { name: "Détail" })).toContainText(
        "Courses",
      ),
  ],
  [
    `/activity?tx=${RESTO}`,
    `/activity#tx=${RESTO}`,
    (p) => expect(p.getByRole("article")).toBeVisible(),
  ],
  [
    `/activity?q=${WORDS}`,
    "/activity",
    (p) =>
      expect(p.getByRole("searchbox").filter({ visible: true })).toHaveValue(
        WORDS,
      ),
  ],
  [
    `/add?line=${X.lines.courses}`,
    `/add#line=${X.lines.courses}`,
    (p) => expect(p.getByRole("textbox", { name: /^Montant/ })).toBeVisible(),
  ],
];

for (const [from, to, there] of OLD)
  test(`an old link still opens, in today's form: ${from.replace(/[0-9a-f]{8}-[0-9a-f-]+/, "<id>")}`, async ({
    page,
  }) => {
    const { all } = await sentBy(page);
    await page.goto(from);
    await there(page);
    await expect(page).toHaveURL(to);
    // The link's own request, and what it loads before the page runs.
    const before = (await all()).length;
    if (!to.startsWith("/add")) {
      await visible(page, "Accueil").click();
      await expect(page).toHaveURL(/\/$/);
      await browserBack(page);
      await there(page);
    }
    await page.reload();
    await there(page);
    expect(budgetIn((await all()).slice(before))).toEqual([]);
  });

test("a session that ends comes back to the operation and the search", async ({
  page,
}) => {
  const { all } = await sentBy(page);
  await page.goto("/activity");
  await page.getByRole("searchbox").filter({ visible: true }).fill("resto");
  await expectSearched(page, "resto");
  await page.getByRole("option").first().click();
  await expect(page).toHaveURL(/#tx=/);
  const place = page.url();
  await page.context().clearCookies();
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page).toHaveURL(/\/connexion\?/);
  expect(page.url()).not.toMatch(/resto|tx/);
  const kept = await page.evaluate(() =>
    sessionStorage.getItem("pocket.return"),
  );
  expect(JSON.parse(kept ?? "null")).toEqual({
    href: new URL(place).pathname + new URL(place).hash,
    q: "resto",
  });
  expect(budgetIn(await all())).toEqual([]);
});

const plain: ExampleWorld = {
  ...exampleWorld,
  lines: exampleWorld.lines.map((l) => ({ ...l, emoji: null })),
  pots: exampleWorld.pots.map((p) => ({ ...p, emoji: null })),
};

for (const [name, seed] of [
  ["with emoji", exampleWorld],
  ["without one", plain],
] as const)
  test.describe(`a budget ${name}`, () => {
    test.use({ seed });
    test("asks for the one emoji image", async ({ page }) => {
      const { all, emoji } = await sentBy(page);
      for (const href of ["/", "/accounts", "/plan", "/activity", "/ahead"]) {
        await page.goto(href);
        await expect(page.locator("[data-skeleton]:visible")).toHaveCount(0);
        await all();
      }
      expect([...emoji]).toEqual([
        expect.stringMatching(/^\/_next\/static\/media\/sprite\.[\w-]+\.webp$/),
      ]);
    });
  });
