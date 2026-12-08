import {
  getRedirectUrl,
  unstable_doesMiddlewareMatch,
} from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "./proxy";

const ORIGIN = "http://localhost:3000";

describe("proxy matcher", () => {
  it("runs on pages, not on the API, Next assets or public files", () => {
    const matches = (url: string) =>
      unstable_doesMiddlewareMatch({ config, url });
    expect(matches("/")).toBe(true);
    expect(matches("/plan")).toBe(true);
    expect(matches("/months/2026-12")).toBe(true);
    expect(matches("/api/auth/login")).toBe(false);
    expect(matches("/api/health")).toBe(false);
    expect(matches("/_next/static/chunks/app.js")).toBe(false);
    expect(matches("/_next/image")).toBe(false);
    expect(matches("/favicon.ico")).toBe(false);
    expect(matches("/icon.svg")).toBe(false);
    expect(matches("/robots.txt")).toBe(false);
    expect(matches("/pocket.apk")).toBe(false); // public: the Android download
  });
});

describe("proxy", () => {
  it("sends a page request without a session cookie to /login?next=<path>", () => {
    const res = proxy(new NextRequest(`${ORIGIN}/plan?month=2026-12`));
    expect(res.status).toBe(307);
    expect(getRedirectUrl(res)).toBe(
      `${ORIGIN}/login?next=%2Fplan%3Fmonth%3D2026-12`,
    );
    expect(getRedirectUrl(proxy(new NextRequest(`${ORIGIN}/`)))).toBe(
      `${ORIGIN}/login?next=%2F`,
    );
  });

  it("lets a request with the cookie through (the page checks it is valid)", () => {
    const res = proxy(
      new NextRequest(`${ORIGIN}/plan`, {
        headers: { Cookie: "pocket_session=abc" },
      }),
    );
    expect(getRedirectUrl(res)).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("leaves /login alone", () => {
    const res = proxy(new NextRequest(`${ORIGIN}/login?next=%2Fplan`));
    expect(getRedirectUrl(res)).toBeNull();
  });
});
