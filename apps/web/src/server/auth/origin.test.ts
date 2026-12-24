// withViewer refuses cookie-authenticated writes from another origin (phase
// 2 plan, Task T7 and Decisions: Origin check; restored from 8b5fddf for the
// accounts plan's Task O3). The cookie is SameSite=Lax; this closes what Lax
// leaves open (same-site subdomains, top-level POSTs).
import type { Db } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { withViewer } from "./request";
import { createSession } from "./sessions";
import { createTestAccount } from "./testing";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

const APP = "https://pocket.example.fr";
const URL_ = `${APP}/api/devices/42`;
let t: TestDb;
let cookie: string;
let bearer: string;

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  const account = await createTestAccount(t.db);
  cookie = account.cookie.Cookie;
  bearer = `Bearer ${(await createSession(t.db, account.userId, "mobile")).token}`;
});
afterAll(async () => {
  await t?.drop();
});

const handler = withViewer(() => Response.json({ ok: true }));
const send = (method: string, headers: Record<string, string>) =>
  handler(new Request(URL_, { method, headers }));

describe("the Origin check", () => {
  it("refuses a cookie write from another origin with 403 forbidden", async () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const res = await send(method, {
        Cookie: cookie,
        Origin: "https://evil.example",
      });
      expect(res.status, method).toBe(403);
      const body = await res.json();
      expect(body.error.code).toBe("forbidden");
    }
  });

  it("lets the app's own origin through", async () => {
    const res = await send("POST", { Cookie: cookie, Origin: APP });
    expect(res.status).toBe(200);
  });

  it("without Origin, reads the Referer's origin", async () => {
    expect(
      (
        await send("POST", {
          Cookie: cookie,
          Referer: "https://evil.example/page",
        })
      ).status,
    ).toBe(403);
    expect(
      (await send("POST", { Cookie: cookie, Referer: `${APP}/activity?q=1` }))
        .status,
    ).toBe(200);
  });

  it("lets a write with neither Origin nor Referer through (old browsers, curl)", async () => {
    expect((await send("DELETE", { Cookie: cookie })).status).toBe(200);
  });

  it("an opaque origin (`null`) is another origin", async () => {
    expect(
      (await send("POST", { Cookie: cookie, Origin: "null" })).status,
    ).toBe(403);
  });

  it("never checks GET", async () => {
    const res = await send("GET", {
      Cookie: cookie,
      Origin: "https://evil.example",
    });
    expect(res.status).toBe(200);
  });

  it("never checks Bearer requests (the phone)", async () => {
    const res = await send("POST", {
      Authorization: bearer,
      Origin: "https://evil.example",
    });
    expect(res.status).toBe(200);
  });

  // Next 16 builds request.url from its bind address (HOSTNAME=0.0.0.0,
  // PORT=3000 in the Dockerfile), not from Host: behind the tunnel the public
  // origin is only in Host / X-Forwarded-Host and X-Forwarded-Proto.
  describe("behind the tunnel (request.url is the bind address)", () => {
    const behind = withViewer(() => Response.json({ ok: true }));
    const at = (headers: Record<string, string>) =>
      behind(
        new Request("http://0.0.0.0:3000/api/devices", {
          method: "POST",
          headers: { Cookie: cookie, ...headers },
        }),
      );

    it("lets the public origin through, from Host and X-Forwarded-Proto", async () => {
      const res = await at({
        Host: "pocket.example.fr",
        "X-Forwarded-Proto": "https",
        Origin: APP,
      });
      expect(res.status).toBe(200);
    });

    it("prefers X-Forwarded-Host to Host", async () => {
      const res = await at({
        Host: "127.0.0.1:3500",
        "X-Forwarded-Host": "pocket.example.fr",
        "X-Forwarded-Proto": "https",
        Origin: APP,
      });
      expect(res.status).toBe(200);
    });

    it("ignores case and the default port", async () => {
      const res = await at({
        Host: "Pocket.Example.FR:443",
        "X-Forwarded-Proto": "https",
        Origin: APP,
      });
      expect(res.status).toBe(200);
    });

    it("still refuses another origin, another scheme, and the bind address", async () => {
      const headers = {
        Host: "pocket.example.fr",
        "X-Forwarded-Proto": "https",
      };
      for (const origin of [
        "https://evil.example",
        "http://pocket.example.fr",
        "https://0.0.0.0:3000",
      ]) {
        expect((await at({ ...headers, Origin: origin })).status, origin).toBe(
          403,
        );
      }
    });
  });

  it("compares with the request's own origin, port included", async () => {
    const local = withViewer(() => Response.json({ ok: true }));
    const at = (origin: string) =>
      local(
        new Request("http://localhost:3000/api/x", {
          method: "POST",
          headers: { Cookie: cookie, Origin: origin },
        }),
      );
    expect((await at("http://localhost:3000")).status).toBe(200);
    expect((await at("http://localhost:3001")).status).toBe(403);
    expect((await at("https://localhost:3000")).status).toBe(403);
  });
});

describe("the site check", () => {
  it("refuses a cookie request another site started, whatever its method", async () => {
    for (const site of ["cross-site", "same-site"]) {
      for (const method of ["GET", "POST"]) {
        const res = await send(method, {
          Cookie: cookie,
          "Sec-Fetch-Site": site,
        });
        expect(res.status, `${method} ${site}`).toBe(403);
      }
    }
  });

  it("lets the app's own requests, typed addresses and the phone through", async () => {
    const passing: Record<string, string>[] = [
      { Cookie: cookie, "Sec-Fetch-Site": "same-origin" },
      { Cookie: cookie, "Sec-Fetch-Site": "none" },
      { Authorization: bearer, "Sec-Fetch-Site": "cross-site" },
    ];
    for (const headers of passing) {
      expect((await send("GET", headers)).status).toBe(200);
    }
  });
});
