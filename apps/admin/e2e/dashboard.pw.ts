import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createTestDb } from "@pocket/db/testing";
import postgres from "postgres";
import type { Config } from "../src/server/access";
import { dispatch, failure } from "../src/server/handler";

test("production build refuses incomplete settings", async ({ request }) => {
  const r = await request.get("/api/admin/auth/state");
  expect([403, 503]).toContain(r.status());
  expect(r.headers()["cache-control"]).toContain("no-store");
});
test("enrollment, sign-in, navigation, step-up, account management and mobile layout", async ({
  page,
}) => {
  const t = await createTestDb();
  const sql = t.db.$client;
  const role = `admin_browser_${randomBytes(8).toString("hex")}`;
  const url = new URL(t.url);
  url.username = role;
  url.password = randomBytes(20).toString("hex");
  const runtime = postgres(url.href);
  try {
    await sql.unsafe(`create role ${role} login password '${url.password}'`);
    await sql.unsafe(
      readFileSync("../../deploy/admin/grants.sql", "utf8").replaceAll(
        ':"role"',
        role,
      ),
    );
    const code = randomBytes(32).toString("hex");
    await sql`insert into admin.enrollment(digest,expires_at) values(${createHash("sha256").update(code).digest("hex")},now()+interval '10 minutes')`;
    await sql`insert into admin.policy(mode,capacity) values('invite',50)`;
    await sql`insert into users(name,email,created_at) select 'Utilisateur '||i,'user'||i||'@example.org',now()-i*interval '1 day' from generate_series(1,24) as i`;
    await sql`insert into admin.daily(day,accounts,active7,active30,devices,cloud,bytes) select (now() at time zone 'Europe/Paris')::date-i,24-i,0,0,0,0,0 from generate_series(1,23) i`;
    await sql`select admin.snapshot()`;
    const cfg: Config = {
      ADMIN_OWNER_EMAIL: "owner@example.org",
      ADMIN_SESSION_SECRET: randomBytes(32).toString("hex"),
      ADMIN_DATABASE_URL: url.href,
      ADMIN_ORIGIN: "https://admin.pocket-app.fr",
      WEBAUTHN_RP_ID: "admin.pocket-app.fr",
      CF_ACCESS_TEAM_DOMAIN: "example.cloudflareaccess.com",
      CF_ACCESS_AUD: "a".repeat(64),
    };
    const session = await page.context().newCDPSession(page);
    await session.send("WebAuthn.enable");
    await session.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    // Isolated browser test transport only. Production Next routes never accept a local origin.
    let secret = "";
    const local = Object.assign({}, cfg, {
      ADMIN_ORIGIN: "http://localhost:3561",
      WEBAUTHN_RP_ID: "localhost",
    }) as Config;
    await page.route("**/api/admin/**", async (route) => {
      const r = route.request(),
        u = new URL(r.url()),
        path = u.pathname.slice("/api/admin/".length);
      if (path === "system")
        return route.fulfill({
          json: {
            history: [],
            release: null,
            health: null,
            size: 1000,
            latency: 12,
            publicStatus: "challenge",
          },
        });
      const response = await dispatch(
        new Request(r.url(), {
          method: r.method(),
          headers: r.headers(),
          body: r.postData(),
        }),
        path,
        runtime,
        local,
        "test-owner",
        secret,
      ).catch((e) => {
        console.warn(path, e.name, e.status);
        return failure(e);
      });
      const h = response.headers.get("set-cookie");
      if (h) secret = h.split(";")[0].split("=")[1];
      await route.fulfill({
        status: response.status,
        contentType: "application/json",
        body: await response.text(),
      });
    });
    const scan = async () => {
      const result = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(
        result.violations.map((v) => [
          v.id,
          v.nodes.map((n) => [n.target, n.failureSummary]),
        ]),
      ).toEqual([]);
    };
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.goto("/");
    await page.getByLabel("Code d’activation").waitFor();
    await scan();
    await page.getByLabel("Code d’activation").fill(code);
    await page.getByRole("button", { name: "Créer ma clé" }).click();
    const overview = page.getByRole("heading", { name: "Vue d’ensemble" });
    await expect(overview).toBeVisible();
    await expect(page.getByText("Dernières inscriptions")).toBeVisible();
    await page.mouse.move(1, 1);
    await scan();
    await page.screenshot({
      path: "test-results/overview.png",
      fullPage: true,
    });
    secret = "";
    await page.reload();
    await page.getByRole("button", { name: "Déverrouiller" }).click();
    await expect(overview).toBeVisible();
    for (const name of [
      "Inscriptions",
      "Utilisation",
      "Synchronisation",
      "Versions",
      "Système",
      "Journal",
      "Paramètres",
      "Utilisateurs",
    ]) {
      await page
        .locator("nav")
        .getByRole("button", { name, exact: true })
        .click();
      await expect(
        page.getByRole("heading", { name, exact: true, level: 1 }),
      ).toBeVisible();
    }
    await page.getByLabel("Rechercher").fill("user24@");
    await page.getByRole("button", { name: /Utilisateur 24/ }).click();
    await page.getByRole("button", { name: "Suspendre" }).click();
    await page.getByRole("button", { name: "Confirmer" }).click();
    await expect(
      page.getByRole("button", { name: "Rétablir l’accès" }),
    ).toBeVisible();
    await scan();
    await page.getByRole("button", { name: "Rétablir l’accès" }).click();
    await page.getByRole("button", { name: "Confirmer" }).click();
    await expect(page.getByRole("button", { name: "Suspendre" })).toBeVisible();
    await page.locator("nav").getByRole("button", { name: "Journal" }).click();
    for (const entry of [
      "Suspendre",
      "Recherche d’utilisateurs",
      "Consultation de la vue d’ensemble",
    ])
      await expect(page.getByText(entry).first()).toBeVisible();
    await page.screenshot({ path: "test-results/journal.png", fullPage: true });
    await page
      .locator("nav")
      .getByRole("button", { name: "Inscriptions" })
      .click();
    await page.getByLabel("Adresse e-mail").fill("invitation@example.org");
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await page.getByRole("button", { name: "Confirmer" }).click();
    await expect(page.getByText("invitation@example.org")).toBeVisible();
    await scan();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByLabel("Navigation").click();
    await page.getByRole("button", { name: "Vue d’ensemble" }).click();
    await expect(overview).toBeVisible();
    expect(
      await page.evaluate(() => document.body.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await scan();
    await page.locator(".toast").waitFor({ state: "hidden" });
    await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  } finally {
    await runtime.end();
    try {
      await sql.unsafe(`drop owned by ${role}`);
      await sql.unsafe(`drop role ${role}`);
    } finally {
      await t.drop();
    }
  }
});
