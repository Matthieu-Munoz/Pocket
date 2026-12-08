import { describe, expect, it } from "vitest";
import { loginHref, safeNextPath } from "./next-path";

describe("safeNextPath", () => {
  it("keeps same-origin relative paths with their query", () => {
    expect(safeNextPath("/plan")).toBe("/plan");
    expect(safeNextPath("/plan?month=2026-12&line=abc")).toBe(
      "/plan?month=2026-12&line=abc",
    );
    expect(safeNextPath("/")).toBe("/");
  });

  it("sends anything else to /", () => {
    expect(safeNextPath(undefined)).toBe("/");
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath("")).toBe("/");
    expect(safeNextPath("https://example.com")).toBe("/");
    expect(safeNextPath("//example.com/plan")).toBe("/");
    expect(safeNextPath("/\\example.com")).toBe("/");
    expect(safeNextPath("plan")).toBe("/");
    expect(safeNextPath("javascript:alert(1)")).toBe("/");
    expect(safeNextPath("/\t/example.com")).toBe("/");
    expect(safeNextPath(["/plan", "/x"])).toBe("/plan");
  });

  it("never sends the user back to the login page", () => {
    expect(safeNextPath("/login")).toBe("/");
    expect(safeNextPath("/login?next=/plan")).toBe("/");
  });
});

describe("loginHref", () => {
  it("carries the page to come back to, and the expired note when asked", () => {
    expect(loginHref("/plan")).toBe("/login?next=%2Fplan");
    expect(loginHref("/plan?month=2026-12", { expired: true })).toBe(
      "/login?next=%2Fplan%3Fmonth%3D2026-12&expired=1",
    );
    expect(loginHref("https://evil.example", { expired: true })).toBe(
      "/login?next=%2F&expired=1",
    );
  });
});
