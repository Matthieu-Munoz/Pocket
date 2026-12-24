import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { isPublicPath, SCREENS, safeNextPath, signInHref } from "./next-path";

const ID = "01939a00-0000-7000-8000-0000000000aa";

describe("safeNextPath", () => {
  it("keeps a screen with its month, its week and how its list is read", () => {
    for (const next of [
      "/",
      "/?month=2026-11",
      "/plan",
      "/plan?month=2026-12&all=1&archived=1",
      "/activity?month=2026-12&period=counted&unplanned=1&afterClose=1",
      "/accounts?archived=1",
      "/ahead?month=2027-03&read=2027-04",
      "/reports?month=2026-10",
      "/check-in?week=2026-12-07",
      "/close/2026-11",
      "/subscriptions",
      "/setup/start-day",
      "/unlock",
    ])
      expect(safeNextPath(next), next).toBe(next);
  });

  it("knows every page of the app that needs a session, and no other", () => {
    const app = fileURLToPath(new URL("..", import.meta.url));
    const pages = readdirSync(app, { recursive: true, encoding: "utf8" })
      .filter((file) => /(^|\/)page\.tsx$/.test(file) && !/@|\(\./.test(file))
      .map((file) => `/${file.replace(/\(app\)\/|\/?page\.tsx$/g, "")}`)
      .filter((path) => !isPublicPath(path) && path !== "/kit");
    // An account, a pot and a loan had pages of their own.
    const [old, now] = [
      pages.filter((path) => path.startsWith("/accounts/")),
      pages.filter((path) => !path.startsWith("/accounts/")),
    ];
    expect(
      [...SCREENS, "close/[month]"].map((path) => `/${path}`).sort(),
    ).toEqual(now.sort());
    for (const path of now) {
      const next = path.replace("[month]", "2026-11");
      expect(safeNextPath(next), path).toBe(next);
    }
    expect(old).toHaveLength(3);
    for (const path of old)
      expect(safeNextPath(path.replace("[id]", ID)), path).toBe("/accounts");
  });

  it("leaves out everything else a link says, whatever its form", () => {
    for (const [next, screen] of [
      [`/accounts/${ID}`, "/accounts"],
      [`/accounts/pots/${ID}`, "/accounts"],
      [`/accounts/loans/${ID}/`, "/accounts"],
      [`/accounts?pot=${ID}&archived=1`, "/accounts?archived=1"],
      [`/subscriptions?open=${ID}`, "/subscriptions"],
      [`/plan?panel=cover&line=${ID}&month=2026-12`, "/plan?month=2026-12"],
      [`/plan#line=${ID}`, "/plan"],
      ["/activity?q=loyer&from=2026-12-01&to=2026-12-02", "/activity"],
      ["/activity?Q=loyer&anything=loyer", "/activity"],
      // A value that isn't one the param takes.
      ["/plan?month=loyer&all=loyer&archived=2", "/plan"],
      ["/activity?period=loyer", "/activity"],
      [`/check-in?week=${ID}`, "/check-in"],
      [`/close/${ID}`, "/"],
      [`/plan/line/${ID}`, "/"],
      [`/transaction/${ID}`, "/"],
      ["/constructor", "/"],
      ["/close/[month]", "/"],
      ["/phrase/verify", "/"],
      ["/%70lan?line=a", "/"],
    ])
      expect(safeNextPath(next), next).toBe(screen);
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
    expect(safeNextPath("/%2F%2Fevil.example")).toBe("/");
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

describe("safeNextPath: the app's pages only", () => {
  it("sends the API, Next's assets and files to /", () => {
    for (const path of [
      "/api/export.zip",
      "/api/me",
      "/api",
      "/%61pi/export.zip",
      "/_next/static/chunks/app.js",
      "/_next/image?url=%2Ficon.svg",
      "/pocket.apk",
      "/pocket.apk/",
      "/pocket.apk//",
      "/pocket%2Eapk",
      "/pocket.apk?x=1#y",
      "/emoji/1f17f.webp",
      "/plan/%E0%A4%A",
    ]) {
      expect(safeNextPath(path), path).toBe("/");
    }
  });
});

describe("signInHref", () => {
  it("leaves the search and the records' ids out of the way back", () => {
    expect(signInHref("/activity?q=loyer&month=2026-12")).toBe(
      "/connexion?next=%2Factivity%3Fmonth%3D2026-12",
    );
    for (const key of [
      "q",
      "line",
      "tx",
      "focus",
      "account",
      "pot",
      "tag",
      "pending",
      "from",
      "refund",
      "edit",
      "open",
      "loan",
      "kind",
      "group",
    ]) {
      expect(signInHref(`/plan?${key}=a&${key}=b`), key).toBe(
        "/connexion?next=%2Fplan",
      );
    }
  });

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
