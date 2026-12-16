import { describe, expect, it } from "vitest";
import { isPublicPath, safeNextPath, signInHref } from "./next-path";

describe("safeNextPath", () => {
  it("keeps same-origin relative paths with their query", () => {
    expect(safeNextPath("/plan")).toBe("/plan");
    expect(safeNextPath("/plan?month=2026-12&line=abc")).toBe(
      "/plan?month=2026-12&line=abc",
    );
    expect(safeNextPath("/")).toBe("/");
  });

  it("sends anything else to / (accounts plan, Review Focus 5)", () => {
    expect(safeNextPath(undefined)).toBe("/");
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath("")).toBe("/");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("//evil.example/plan")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    expect(safeNextPath("plan")).toBe("/");
    expect(safeNextPath("javascript:alert(1)")).toBe("/");
    expect(safeNextPath("/\t/evil.example")).toBe("/");
    expect(safeNextPath("/%2F%2Fevil.example")).toBe("/%2F%2Fevil.example");
    expect(safeNextPath(["/plan", "/x"])).toBe("/plan");
  });

  it("sends to / a path whose dot segments resolve to another host", () => {
    expect(safeNextPath("/.//evil.example")).toBe("/");
    expect(safeNextPath("/..//evil.example/plan")).toBe("/");
    expect(safeNextPath("/x/..//evil.example")).toBe("/");
    expect(safeNextPath("/%2e//evil.example")).toBe("/");
    expect(safeNextPath("/./plan")).toBe("/plan");
  });

  it("never sends the user back to the sign-in page", () => {
    expect(safeNextPath("/connexion")).toBe("/");
    expect(safeNextPath("/connexion?next=/plan")).toBe("/");
  });
});

describe("signInHref", () => {
  it("carries the page to come back to, and the expired note when asked", () => {
    expect(signInHref("/plan")).toBe("/connexion?next=%2Fplan");
    expect(signInHref("/plan?month=2026-12", { expired: true })).toBe(
      "/connexion?next=%2Fplan%3Fmonth%3D2026-12&expired=1",
    );
    expect(signInHref("https://evil.example", { expired: true })).toBe(
      "/connexion?next=%2F&expired=1",
    );
  });
});

describe("isPublicPath", () => {
  it("is the sign-in, privacy, deletion and pairing code pages only", () => {
    expect(isPublicPath("/connexion")).toBe(true);
    expect(isPublicPath("/confidentialite")).toBe(true);
    expect(isPublicPath("/compte/supprimer")).toBe(true);
    expect(isPublicPath("/appareil")).toBe(true);
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/appareil/x")).toBe(false);
    expect(isPublicPath("/plan")).toBe(false);
    expect(isPublicPath("/connexion/x")).toBe(false);
    expect(isPublicPath("/compte")).toBe(false);
    expect(isPublicPath("/settings")).toBe(false);
  });
});
