// The web's security headers on the production build (Phase 7 plan, Task S2;
// local-first design §10, _Web mitigations_): HSTS, nosniff, the referrer
// policy, the Content Security Policy with its nonce, no inline script the
// policy doesn't name, no third-party origin beyond the ones it names, and
// no violation while the pages run. On the `on-plan` world: the signed-in
// pages open the Pocket plan.spec.ts left.
import { createHash } from "node:crypto";
import { readdir } from "node:fs/promises";
import type { APIRequestContext, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { SIGNED_OUT } from "./session";

/** React's `$RT` line, the one inline script a prerendered shell may hold (proxy.ts). */
const REACT_SHELL_SCRIPT_HASH =
  "sha256-7mu4H06fwDCjmnxxr/xNHyuQC6pLTHr4M2E4jXw5WZs=";

/**
 * Origins a page may reach besides its own (proxy.ts's policy): Google's
 * profile picture. The fonts are this site's own (ledger S6).
 */
const THIRD_PARTY = new Set(["https://lh3.googleusercontent.com"]);
const GSI = "https://accounts.google.com";

function expectBaseHeaders(headers: Record<string, string>, what: string) {
  expect(headers["strict-transport-security"], what).toBe(
    "max-age=63072000; includeSubDomains",
  );
  expect(headers["x-content-type-options"], what).toBe("nosniff");
  expect(headers["referrer-policy"], what).toBe("strict-origin");
  expect(headers["x-frame-options"], what).toBe("DENY");
  expect(headers["x-powered-by"], what).toBeUndefined();
  expect(headers["access-control-allow-origin"], what).toBeUndefined();
}

/** Every inline script carries the answer's nonce or is React's hashed line; every src is this site's. */
function expectScriptsAllowed(html: string, policy: string, origin: string) {
  const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
  expect(nonce).toBeTruthy();
  let inline = 0;
  for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    const attrs = m[1] ?? "";
    const body = m[2] ?? "";
    const src = /\ssrc="([^"]+)"/.exec(attrs)?.[1];
    if (src) {
      expect(new URL(src, origin).origin, src).toBe(origin);
      continue;
    }
    inline++;
    if (attrs.includes(`nonce="${nonce}"`)) continue;
    const hash = `sha256-${createHash("sha256").update(body).digest("base64")}`;
    expect(hash, `inline script without the nonce: ${body.slice(0, 80)}`).toBe(
      REACT_SHELL_SCRIPT_HASH,
    );
  }
  expect(inline).toBeGreaterThan(0);
}

/** Opens `path` and collects CSP violations and the origins the page reached. */
async function visit(page: Page, path: string, origin: string) {
  const violations: string[] = [];
  const origins = new Set<string>();
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http")) origins.add(url.origin);
  });
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  origins.delete(origin);
  return { violations, origins };
}

/** The public page's headers, scripts, origins and violations. */
async function checkPublicPage(
  page: Page,
  request: APIRequestContext,
  origin: string,
  path: string,
) {
  // Google's script is a stand-in here: Google is never reached in E2E.
  await page.route(`${GSI}/gsi/client`, (route) =>
    route.fulfill({ contentType: "text/javascript", body: "" }),
  );
  const res = await request.get(path);
  expect(res.status(), path).toBe(200);
  const headers = res.headers();
  expectBaseHeaders(headers, path);
  const policy = headers["content-security-policy"] ?? "";
  expect(policy, path).toContain("frame-ancestors 'none'");
  expect(policy.includes(GSI), path).toBe(path === "/connexion");
  // The icon font is self-hosted: no Google Fonts host in the policy (S6).
  expect(policy, path).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
  expectScriptsAllowed(await res.text(), policy, origin);

  const { violations, origins } = await visit(page, path, origin);
  expect(violations, path).toEqual([]);
  for (const o of origins) {
    expect(
      THIRD_PARTY.has(o) || (path === "/connexion" && o === GSI),
      `${path} reached ${o}`,
    ).toBe(true);
  }
}

test.describe("signed out", () => {
  test.use({ storageState: SIGNED_OUT });

  // /compte/supprimer was fully static (ledger S5): it has its own
  // request-time hole now (`RequestTimeHole`), as the not-found page (S18).
  for (const path of ["/connexion", "/confidentialite", "/compte/supprimer"]) {
    test(`${path}: headers, scripts, origins, no violation`, async ({
      page,
      request,
      baseURL,
    }) => {
      await checkPublicPage(page, request, new URL(baseURL ?? "").origin, path);
    });
  }

  // Google refuses its button to a page whose origin it can't see, and the
  // address (here a search) is nobody else's.
  test("/connexion: Google is told the site's origin, never the address", async ({
    page,
    baseURL,
  }) => {
    const sent: (string | null)[] = [];
    await page.route(`${GSI}/gsi/client`, async (route) => {
      sent.push(await route.request().headerValue("referer"));
      await route.fulfill({ contentType: "text/javascript", body: "" });
    });
    await page.goto(
      `/connexion?next=${encodeURIComponent("/activity?q=loyer")}`,
    );
    await expect.poll(() => sent.length).toBeGreaterThan(0);
    expect(new Set(sent)).toEqual(
      new Set([`${new URL(baseURL ?? "").origin}/`]),
    );
  });

  test("a path with a dot that isn't a file goes to the sign-in, as any page", async ({
    request,
  }) => {
    const res = await request.get("/nimporte.quoi", { maxRedirects: 0 });
    expect(res.status()).toBe(307);
    expect(res.headers().location).toMatch(/\/connexion\?next=%2F$/);
    for (const file of [
      "/robots.txt",
      "/icon-192.png",
      "/favicon.ico",
      "/icon.svg",
      "/apple-icon.png",
      "/manifest.webmanifest",
      "/emoji/LICENSE.txt",
      "/.well-known/assetlinks.json",
    ]) {
      const served = await request.get(file, { maxRedirects: 0 });
      expect(served.status(), file).toBe(200);
    }
    // No such file: a page's address, as any other.
    const other = await request.get("/emoji/1f17f.webp", { maxRedirects: 0 });
    expect(other.headers().location).toMatch(/\/connexion\?next=%2F$/);
  });

  test("the emoji image is served to anyone, as the build names it", async ({
    request,
  }) => {
    const media = await readdir(".next/static/media");
    const sprites = media.filter((name) => /^sprite\..+\.webp$/.test(name));
    expect(sprites).toHaveLength(1);
    const served = await request.get(`/_next/static/media/${sprites[0]}`, {
      maxRedirects: 0,
    });
    expect(served.status()).toBe(200);
    expect(served.headers()["content-type"]).toBe("image/webp");
  });

  test("/_next/image: the image optimizer is off", async ({ request }) => {
    for (const url of ["/icon-192.png", "/pocket.apk"]) {
      const res = await request.get(
        `/_next/image?url=${encodeURIComponent(url)}&w=384&q=75`,
      );
      expect(res.status(), url).toBe(404);
    }
  });

  test("the API: headers, a closed CORS, a policy that runs nothing", async ({
    request,
  }) => {
    const health = await request.get("/api/health");
    expect(health.status()).toBe(200);
    expectBaseHeaders(health.headers(), "/api/health");
    expect(health.headers()["content-security-policy"]).toBe(
      "default-src 'none'; frame-ancestors 'none'",
    );
    const preflight = await request.fetch("/api/me", {
      method: "OPTIONS",
      headers: {
        Origin: "https://evil.example",
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "authorization",
      },
    });
    expect(preflight.headers()["access-control-allow-origin"]).toBeUndefined();
    const me = await request.get("/api/me", {
      headers: { Origin: "https://evil.example" },
    });
    expect(me.status()).toBe(401);
    expect(me.headers()["access-control-allow-origin"]).toBeUndefined();
  });
});

test("signed in: the app's pages run under the policy", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? "").origin;
  for (const path of ["/", "/plan", "/activity", "/settings", "/accounts"]) {
    const { violations, origins } = await visit(page, path, origin);
    expect(violations, path).toEqual([]);
    for (const o of origins) {
      expect(THIRD_PARTY.has(o), `${path} reached ${o}`).toBe(true);
    }
  }
});

// The app's not-found page: every unknown signed-in URL, and Add's edit of
// something that isn't an id (proxy.ts rewrites it to /add/introuvable).
// Next prerenders `_not-found` at build time, so its scripts must still run
// under the policy (ledger S18).
for (const path of [
  "/nimporte-quoi",
  "/nimporte.quoi",
  "/add?edit=not-an-id",
]) {
  test(`signed in, ${path}: the not-found page runs under the policy`, async ({
    page,
    baseURL,
  }) => {
    const origin = new URL(baseURL ?? "").origin;
    const res = await page.request.get(path);
    expect(res.status(), path).toBe(404);
    const headers = res.headers();
    expectBaseHeaders(headers, path);
    expectScriptsAllowed(
      await res.text(),
      headers["content-security-policy"] ?? "",
      origin,
    );
    const { violations, origins } = await visit(page, path, origin);
    expect(violations, path).toEqual([]);
    await expect(page.getByText("Cette page n’existe pas.")).toBeVisible();
    for (const o of origins) {
      expect(THIRD_PARTY.has(o), `${path} reached ${o}`).toBe(true);
    }
  });
}
