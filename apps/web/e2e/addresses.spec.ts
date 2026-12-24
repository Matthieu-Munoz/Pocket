// What a page asks the server for (local-first design § 9.3): the page and
// the month, whatever is open on it. The records it names and what is
// searched stay in the browser, and the emoji all come in one image.
import type { BrowserContext, Page } from "@playwright/test";
import {
  type ExampleWorld,
  exampleWorld,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import {
  browserBack,
  expect,
  expectSearched,
  openSettings,
  slipInFront,
  test,
} from "./fixtures";
import { createE2eAccount, type E2eAccount, sessionState } from "./session";
import { unlockStore } from "./store";
import { E2E_DATA_KEY, seedEncrypted } from "./world";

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
  const words = [
    ...IDS,
    WORDS,
    ...["account=", "pot=", "loan=", "line=", "open=", "pending="],
  ];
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
    [
      "a subscription",
      `/subscriptions#open=${X.lines.netflix}`,
      (p) =>
        expect(p.getByRole("button", { name: /^Netflix/ })).toHaveAttribute(
          "aria-expanded",
          "true",
        ),
    ],
    ["Rapports", "/reports", (p) => expect(p).toHaveTitle("Rapports – Pocket")],
    [
      "Clôture",
      "/close/2026-11",
      (p) => expect(p.getByRole("heading", { level: 1 })).toBeVisible(),
    ],
    [
      "Point de la semaine",
      "/check-in",
      (p) => expect(p.getByRole("heading", { level: 1 })).toBeVisible(),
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

/** Stockage en ligne, paid once a year: its reminder is today's. */
const renewing: ExampleWorld = structuredClone(exampleWorld);
for (const line of renewing.lines)
  if (line.id === X.lines.stockageEnLigne)
    Object.assign(line, {
      anchorMonth: "2026-12",
      dueDay: 17,
      renewalReminder: "week",
    });

test.describe("a subscription about to renew", () => {
  test.use({ seed: renewing });
  test("Accueil's slip opens its row, and the request names no line", async ({
    page,
  }) => {
    const { all } = await sentBy(page);
    await page.goto("/");
    const slip = await slipInFront(page, "Stockage en ligne");
    await slip.getByRole("button", { name: /^Voir/ }).click();
    await expect(page).toHaveURL(
      `/subscriptions#open=${X.lines.stockageEnLigne}`,
    );
    const row = page.getByRole("button", { name: /^Stockage en ligne/ });
    await expect(row).toHaveAttribute("aria-expanded", "true");
    await expect(row).toBeFocused();
    await expect(row).toBeInViewport();
    await row.click();
    await expect(page).toHaveURL(/\/subscriptions$/);
    await browserBack(page);
    await expect(page).toHaveURL(/\/$/);
    expect(budgetIn(await all())).toEqual([]);
  });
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
    `/accounts/loans/${X.accounts.pretAuto}`,
    `/accounts#loan=${X.accounts.pretAuto}`,
    (p) =>
      expect(
        p.getByRole("button", { name: /^Prêt auto, reste/ }),
      ).toHaveAttribute("aria-expanded", "true"),
  ],
  [
    `/accounts?pending=${X.pendingTransfers.voyageBilletsDeTrain}`,
    `/accounts#pending=${X.pendingTransfers.voyageBilletsDeTrain}`,
    (p) => expect(p.locator("#virements:visible")).toBeInViewport(),
  ],
  [
    `/subscriptions?open=${X.lines.netflix}`,
    `/subscriptions#open=${X.lines.netflix}`,
    (p) =>
      expect(p.getByRole("button", { name: /^Netflix/ })).toHaveAttribute(
        "aria-expanded",
        "true",
      ),
  ],
  [
    `/plan?panel=cover&line=${X.lines.courses}`,
    `/plan#panel=cover&line=${X.lines.courses}`,
    (p) =>
      expect(p.getByRole("region", { name: "Détail" })).toContainText(
        "Courses",
      ),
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

const NOBODY = "01939a00-0000-7000-8000-0000000000ff";

for (const [path, key] of [
  ["/plan", "line"],
  ["/activity", "tx"],
  ["/subscriptions", "open"],
])
  test(`${path}: a record that isn't there leaves the address`, async ({
    page,
  }) => {
    await page.goto(`${path}#${key}=${NOBODY}`);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator("[data-skeleton]:visible")).toHaveCount(0);
  });

// ---- signing in again ----

const searchbox = (page: Page) =>
  page.getByRole("searchbox").filter({ visible: true });
const inTab = (page: Page) =>
  page.evaluate(() => JSON.stringify({ ...sessionStorage }));

/** Google's button and the server's answer, for `next`'s sign-in. */
async function signsInAs(
  context: BrowserContext,
  baseURL: string,
  account: () => E2eAccount,
) {
  await context.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `window.google = { accounts: { id: {
        initialize(config) { window.__gsi = config; },
        renderButton(parent) {
          const button = document.createElement("button");
          button.textContent = "Continuer avec Google";
          button.onclick = () => window.__gsi.callback({ credential: "stub.id.token" });
          parent.append(button);
        },
      } } };`,
    }),
  );
  await context.route("**/api/auth/google/token", async (route) => {
    const { token, userId, email } = account();
    await context.addCookies(sessionState(baseURL, token).cookies);
    await route.fulfill({
      json: {
        client: "web",
        expiresAt: new Date(Date.now() + 864e5).toISOString(),
        user: { id: userId, name: "Camille", email, pictureUrl: null },
        deletionCancelled: false,
      },
    });
  });
}

/** Another account, its budget open in this browser. */
async function another(page: Page): Promise<E2eAccount> {
  const account = await createE2eAccount({ name: "Lou" });
  await seedEncrypted(account.pocketId, E2E_DATA_KEY, exampleWorld);
  await unlockStore(page, account.pocketId);
  return account;
}

/** Activité on an operation found by _resto_; returns its address. */
async function searchAndOpen(page: Page): Promise<string> {
  await page.goto("/activity");
  await searchbox(page).fill("resto");
  await expectSearched(page, "resto");
  await page.getByRole("option").filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/#tx=/);
  return page.url();
}

async function sessionEnds(page: Page) {
  await page.context().clearCookies();
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page).toHaveURL(/\/connexion\?/);
}

const signIn = (page: Page) =>
  page.getByRole("button", { name: "Continuer avec Google" }).click();

test("a session that ends: the same account comes back to the operation and the search", async ({
  page,
  context,
  account,
  baseURL,
}) => {
  await signsInAs(context, baseURL ?? "", () => account);
  const { all } = await sentBy(page);
  const place = await searchAndOpen(page);
  await sessionEnds(page);
  expect(page.url()).not.toMatch(/resto|tx/);
  await signIn(page);
  await expect(page).toHaveURL(place);
  await expect(page.getByRole("article")).toBeVisible();
  await expect(searchbox(page)).toHaveValue("resto");
  expect(await inTab(page)).not.toContain("resto");
  expect(budgetIn(await all())).toEqual([]);
});

test("a session that ends: another account starts on the page alone", async ({
  page,
  context,
  baseURL,
}) => {
  const lou = await another(page);
  await signsInAs(context, baseURL ?? "", () => lou);
  await searchAndOpen(page);
  await sessionEnds(page);
  // Every address and search the tab has from the sign-in on.
  await context.addInitScript(() => {
    const seen = JSON.parse(sessionStorage.getItem("seen") ?? "[]");
    seen.push(
      `${location.pathname}${location.hash} ${history.state?.pocketSearch ?? ""}`,
    );
    sessionStorage.setItem("seen", JSON.stringify(seen));
  });
  await signIn(page);
  await expect(page).toHaveURL(/\/activity$/);
  await expect(searchbox(page)).toHaveValue("");
  await expect(
    page.getByRole("option").filter({ visible: true }).first(),
  ).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("seen"))).toBe(
    JSON.stringify(["/activity "]),
  );
  expect(await inTab(page)).not.toContain("resto");
});

for (const same of [true, false])
  test(`a reload once the session is over: the line opens again ${same ? "for the same account" : "for no other account"}`, async ({
    page,
    context,
    account,
    baseURL,
  }) => {
    const next = same ? account : await another(page);
    await signsInAs(context, baseURL ?? "", () => next);
    await page.goto(`/plan#line=${X.lines.courses}`);
    const detail = page.getByRole("region", { name: "Détail" });
    await expect(detail).toContainText("Courses");
    await context.clearCookies();
    await page.reload();
    await expect(page).toHaveURL(/\/connexion\?/);
    await signIn(page);
    await expect(page).toHaveURL(
      same ? `/plan#line=${X.lines.courses}` : /\/plan$/,
    );
    await expect(
      page.getByRole("option").filter({ visible: true }).first(),
    ).toBeVisible();
    if (same) await expect(detail).toContainText("Courses");
  });

/** Goes Back to the first page of Activité; what each address and entry says. */
async function stepsBack(page: Page, steps: number) {
  const seen: string[] = [];
  for (let n = 0; n < steps; n++) {
    await browserBack(page);
    await page.waitForLoadState("load");
    await page.waitForTimeout(800);
    seen.push(
      await page.evaluate(
        () =>
          `${location.pathname}${location.hash} ${history.state?.pocketSearch ?? ""}`,
      ),
    );
  }
  return seen;
}

for (const how of ["the session ends", "signing out from Réglages"] as const)
  test(`${how}, another account signs in: Back shows the pages alone`, async ({
    page,
    context,
    baseURL,
  }) => {
    const lou = await another(page);
    await signsInAs(context, baseURL ?? "", () => lou);
    await searchAndOpen(page);
    if (how === "the session ends") await sessionEnds(page);
    else {
      await openSettings(page);
      await page
        .getByRole("button", { name: "Se déconnecter", exact: true })
        .click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Se déconnecter" })
        .click();
      await expect(page).toHaveURL(/\/connexion$/);
      const tab = await context.newPage();
      await unlockStore(tab, lou.pocketId);
      await tab.close();
    }
    await signIn(page);
    await expect(page).toHaveURL(
      how === "the session ends" ? /\/activity$/ : `${baseURL}/`,
    );
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("pocket.return.of")))
      .toBe(lou.pocketId);
    const seen = await stepsBack(page, how === "the session ends" ? 2 : 3);
    expect(seen.filter((at) => at.startsWith("/activity"))).toEqual([
      "/activity ",
      "/activity ",
    ]);
    await expect(searchbox(page)).toHaveValue("");
    await expect(page.getByRole("article")).toHaveCount(0);
    await expect(
      page.getByRole("option").filter({ visible: true }).first(),
    ).toBeVisible();
  });

test("the session ends, the same account signs in: Back shows its operation and its search", async ({
  page,
  context,
  account,
  baseURL,
}) => {
  await signsInAs(context, baseURL ?? "", () => account);
  const place = new URL(await searchAndOpen(page));
  await sessionEnds(page);
  await signIn(page);
  await expect(page).toHaveURL(place.href);
  await expect(page.getByRole("article")).toBeVisible();
  expect(await stepsBack(page, 2)).toEqual([
    `/activity${place.hash} resto`,
    "/activity resto",
  ]);
  await expect(searchbox(page)).toHaveValue("resto");
});

test("the part of a page an address names is there after a reload once the session is over", async ({
  page,
  context,
  baseURL,
}) => {
  const lou = await another(page);
  await signsInAs(context, baseURL ?? "", () => lou);
  await page.goto("/");
  for (const [href, after] of [
    ["/settings#appareils", "/settings#appareils"],
    ["/accounts#virements", "/accounts#virements"],
    [`/ahead#pot-${X.pots.voyage}`, "/ahead"],
  ] as const) {
    await page.goto(href);
    await page.waitForLoadState("networkidle");
    // The page before was this account's: a record named since is another's.
    await page.evaluate(() =>
      localStorage.setItem("pocket.return.of", "someone else"),
    );
    await context.clearCookies();
    await page.reload();
    await expect(page).toHaveURL(/\/connexion\?/);
    await signIn(page);
    await expect(page).toHaveURL(`${baseURL}${after}`);
  }
});

test("the sign-in page opened while signed in: its fragment is for the Pocket that was here", async ({
  page,
}) => {
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("pocket.return.of")))
    .not.toBeNull();
  const link = `/connexion?next=%2Fplan#line=${X.lines.courses}`;
  await page.goto(link);
  await expect(page).toHaveURL(`/plan#line=${X.lines.courses}`);
  await expect(page.getByRole("region", { name: "Détail" })).toContainText(
    "Courses",
  );
  await page.evaluate(() =>
    localStorage.setItem("pocket.return.of", "someone else"),
  );
  await page.goto("about:blank");
  await page.goto(link);
  await expect(page).toHaveURL(/\/plan$/);
});

test("the account can't be read: the sign-in opens the page alone in a few seconds", async ({
  page,
  context,
  account,
  baseURL,
}) => {
  await signsInAs(context, baseURL ?? "", () => account);
  await searchAndOpen(page);
  await sessionEnds(page);
  await page.route("**/api/me", () => {});
  await signIn(page);
  await expect(page).toHaveURL(/\/activity$/, { timeout: 8000 });
});

for (const [answers, wait] of [
  ["fails", 0],
  ["takes 5 s", 5000],
] as const)
  test(`the account's answer ${answers}: another account finds no search, after a reload either`, async ({
    page,
    context,
    baseURL,
  }) => {
    const lou = await another(page);
    await signsInAs(context, baseURL ?? "", () => lou);
    await page.goto("/activity");
    await searchbox(page).fill("resto");
    await expectSearched(page, "resto");
    await sessionEnds(page);
    let asked = 0;
    await page.route("**/api/me", async (route) => {
      if (!page.url().includes("/connexion")) return route.continue();
      asked++;
      if (!wait) return route.fulfill({ status: 500, body: "" });
      await new Promise((done) => setTimeout(done, wait));
      await route.continue().catch(() => {});
    });
    await signIn(page);
    await expect(page).toHaveURL(/\/activity$/, { timeout: 8000 });
    expect(asked).toBeGreaterThan(0);
    const alone = async () => {
      await expect(
        page.getByRole("option").filter({ visible: true }).first(),
      ).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(() => localStorage.getItem("pocket.return.of")),
        )
        .toBe(lou.pocketId);
      await expect(searchbox(page)).toHaveValue("");
      expect(
        await page.evaluate(() => JSON.stringify(history.state)),
      ).not.toContain("resto");
      expect(await inTab(page)).not.toContain("resto");
    };
    await alone();
    await page.reload();
    await alone();
  });

/** Opened with no session: the page alone in `next`, what it names in the fragment. */
const SIGNED_OUT_LINKS: [link: string, asks: string, opens: string][] = [
  [
    `/accounts/pots/${X.pots.voyage}`,
    `/connexion?next=%2Faccounts#pot=${X.pots.voyage}`,
    `/accounts#pot=${X.pots.voyage}`,
  ],
  [
    `/accounts/loans/${X.accounts.pretAuto}`,
    `/connexion?next=%2Faccounts#loan=${X.accounts.pretAuto}`,
    `/accounts#loan=${X.accounts.pretAuto}`,
  ],
  [
    `/subscriptions?open=${X.lines.netflix}`,
    `/connexion?next=%2Fsubscriptions#open=${X.lines.netflix}`,
    `/subscriptions#open=${X.lines.netflix}`,
  ],
  [
    `/activity?q=${WORDS}`,
    `/connexion?next=%2Factivity#q=${WORDS}`,
    "/activity",
  ],
];

/** This browser opened its budget, was left, and its session has ended since. */
async function sessionOver(page: Page) {
  await page.goto("/");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("pocket.return.of")))
    .not.toBeNull();
  await page.goto("about:blank");
  await page.context().clearCookies();
}

for (const [link, asks, opens] of SIGNED_OUT_LINKS) {
  const name = link.replace(/[0-9a-f]{8}-[0-9a-f-]+/, "<id>");
  test(`${name}, opened once the session is over, opens after the same account signs in`, async ({
    page,
    context,
    account,
    baseURL,
  }) => {
    await signsInAs(context, baseURL ?? "", () => account);
    await sessionOver(page);
    const { all } = await sentBy(page);
    await page.goto(link);
    await expect(page).toHaveURL(asks);
    // The link's own request, then none that names what it does.
    await signIn(page);
    await expect(page).toHaveURL(opens);
    if (link.includes("?q=")) await expect(searchbox(page)).toHaveValue(WORDS);
    const sent = await all();
    const own = `GET ${baseURL}${link} `;
    expect(sent.filter((r) => r.startsWith(own))).toHaveLength(1);
    expect(budgetIn(sent.filter((r) => !r.startsWith(own)))).toEqual([]);
  });

  test(`${name}, opened once the session is over, is the page alone for another account`, async ({
    page,
    context,
    baseURL,
  }) => {
    const lou = await another(page);
    await signsInAs(context, baseURL ?? "", () => lou);
    await sessionOver(page);
    await page.goto(link);
    await expect(page).toHaveURL(asks);
    await signIn(page);
    await expect(page).toHaveURL(opens.split("#")[0] as string);
    if (link.includes("?q=")) await expect(searchbox(page)).toHaveValue("");
  });
}

test("the sign-in leads to the app's own pages only", async ({
  page,
  context,
  account,
  baseURL,
}) => {
  await signsInAs(context, baseURL ?? "", () => account);
  for (const next of ["https://example.com/plan", "//example.com", "/api/me"]) {
    await context.clearCookies();
    await page.goto(`/connexion?next=${encodeURIComponent(next)}`);
    await signIn(page);
    await expect(page).toHaveURL(`${baseURL}/`);
    await page.waitForLoadState();
  }
});

test("signing out leaves nothing to come back to, in either tab", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await searchAndOpen(other);
  // A place kept there by a session that ended before, at another page.
  await other.evaluate(() => {
    const pocketId = localStorage.getItem("pocket.return.of");
    sessionStorage.setItem(
      "pocket.return",
      JSON.stringify({ href: "/activity#tx=a", q: "resto", of: pocketId }),
    );
  });
  await openSettings(page);
  await page
    .getByRole("button", { name: "Se déconnecter", exact: true })
    .click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Se déconnecter" })
    .click();
  await expect(page).toHaveURL(/\/connexion$/);
  await expect.poll(() => inTab(other)).toBe("{}");
  // Its next request finds the session over: nothing is kept then either.
  if (!other.url().includes("/connexion"))
    await other
      .evaluate(() => window.dispatchEvent(new Event("online")))
      .catch(() => {});
  await other.waitForTimeout(1500);
  expect(await inTab(other)).toBe("{}");
  expect(await inTab(page)).toBe("{}");
});

// ---- what a screen reader hears ----

/** Everything the page's live regions say of where it is, in order. */
async function hear(page: Page) {
  await page.addInitScript(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    const attach = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (options) {
      const root = attach.call(this, options);
      if (this.localName === "next-route-announcer")
        new MutationObserver(() => said.push(root.textContent ?? "")).observe(
          root,
          { childList: true, subtree: true, characterData: true },
        );
      return root;
    };
    let last: Element | null = null;
    new MutationObserver(() => {
      const text = document.querySelector("[data-line-said] > *");
      if (text && text !== last && text.textContent)
        said.push(text.textContent);
      last = text;
    }).observe(document, { childList: true, subtree: true });
  });
  return async (move: () => Promise<unknown>, expected: string[]) => {
    await page.evaluate(() => {
      (window as unknown as { said: string[] }).said.length = 0;
    });
    await move();
    const said = () =>
      page.evaluate(() => (window as unknown as { said: string[] }).said);
    if (expected.length) await expect.poll(said).toEqual(expected);
    // Once, and nothing after.
    await page.waitForTimeout(600);
    expect(await said()).toEqual(expected);
  };
}

for (const width of [1280, 390])
  test(`each page is said once, by its own name (${width})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    const says = await hear(page);
    const back = () => browserBack(page);
    const option = (n: number) => () =>
      page.getByRole("option").filter({ visible: true }).nth(n).click();
    await page.goto("/");
    await expect(visible(page, "Comptes")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await says(() => visible(page, "Comptes").click(), ["Comptes – Pocket"]);
    await says(
      () => visible(page, /^Compte courant,/).click(),
      ["Compte courant – Pocket"],
    );
    if (width === 1280) {
      await says(() => visible(page, /Voyage/).click(), ["Voyage – Pocket"]);
      await says(back, ["Compte courant – Pocket"]);
    }
    await says(back, ["Comptes – Pocket"]);
    await says(() => visible(page, "Plan").click(), ["Plan – Pocket"]);
    await says(option(0), ["Plan"]);
    if (width === 1280) await says(option(2), ["Plan"]);
    if (width === 1280) await says(back, ["Plan"]);
    await says(back, ["Plan – Pocket"]);
    await says(() => visible(page, "Activité").click(), ["Activité – Pocket"]);
    // Neither has a name of its own to say.
    await says(option(0), []);
    await says(back, []);
    await says(() => visible(page, /^Ajouter une dépense/).click(), ["Pocket"]);
    await says(back, ["Activité – Pocket"]);
  });

/** A page's first press, twice: what is said of the page it opens, then of Back. */
const TWICE: [
  path: string,
  press: RegExp | null,
  opens: string[],
  back: string[],
][] = [
  [
    "/accounts",
    /^Compte courant,/,
    ["Compte courant – Pocket"],
    ["Comptes – Pocket"],
  ],
  ["/plan", null, ["Plan"], ["Plan – Pocket"]],
  ["/activity", null, [], []],
  ["/subscriptions", /^Netflix/, [], []],
];
for (const width of [1280, 390])
  for (const [path, press, opens, back] of TWICE)
    test(`${path}: a double press as the first move is said once, and Back too (${width})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      const says = await hear(page);
      await page.goto("/confidentialite");
      await page.goto(path);
      const target = press
        ? page
            .getByRole(path === "/accounts" ? "link" : "button", {
              name: press,
            })
            .filter({ visible: true })
        : page.getByRole("option").filter({ visible: true });
      await expect(target.first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      await says(() => target.first().dblclick(), opens);
      // Netflix opens and closes in its place: no step to go back through.
      if (path !== "/subscriptions") {
        await says(() => browserBack(page), back);
        await expect(page).toHaveURL(new RegExp(`${path}$`));
      }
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
    test("asks for the one emoji image once the page is idle", async ({
      page,
    }) => {
      const { all, emoji } = await sentBy(page);
      for (const href of ["/", "/accounts", "/plan", "/activity", "/ahead"]) {
        await page.goto(href);
        await expect(page.locator("[data-skeleton]:visible")).toHaveCount(0);
        await expect(page.locator("html[data-emoji-ready]")).toBeAttached();
        await all();
      }
      expect([...emoji]).toEqual([
        expect.stringMatching(/^\/_next\/static\/media\/sprite\.[\w-]+\.webp$/),
      ]);
    });
  });

test("an emoji image that didn't come is asked for again on the next page", async ({
  page,
}) => {
  let asked = 0;
  await page.route(/\/sprite\.[\w-]+\.webp$/, (route) =>
    ++asked === 1 ? route.abort() : route.continue(),
  );
  await page.goto("/");
  await expect.poll(() => asked).toBe(1);
  await page.waitForTimeout(1500);
  expect(asked).toBe(1);
  await expect(page.locator("html[data-emoji-ready]")).toHaveCount(0);
  await visible(page, "Plan").click();
  await expect(page.locator("html[data-emoji-ready]")).toBeAttached();
  await visible(page, "Activité").click();
  await expect(page).toHaveURL(/\/activity$/);
  expect(asked).toBe(2);
});

test("the emoji image comes though another file of the page hangs", async ({
  page,
}) => {
  await page.route("**/hangs.png", () => {});
  await page.addInitScript(() =>
    document.addEventListener("DOMContentLoaded", () => {
      const image = new Image();
      image.src = "/hangs.png";
      document.body.append(image);
    }),
  );
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html[data-emoji-ready]")).toBeAttached({
    timeout: 20_000,
  });
  expect(await page.evaluate(() => document.readyState)).not.toBe("complete");
});

test("an emoji image that never comes is asked for three times, then when the tab is shown", async ({
  page,
}) => {
  let asked = 0;
  await page.route(/\/sprite\.[\w-]+\.webp$/, (route) => {
    asked++;
    return route.abort();
  });
  await page.goto("/");
  await expect.poll(() => asked).toBe(1);
  for (const [name, times] of [
    ["Plan", 2],
    ["Activité", 3],
    ["Comptes", 3],
    ["Plan", 3],
  ] as const) {
    await visible(page, name).click();
    await expect.poll(() => asked).toBe(times);
    await page.waitForTimeout(800);
    expect(asked).toBe(times);
  }
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect.poll(() => asked).toBe(4);
});
