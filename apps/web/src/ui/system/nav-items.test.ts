import { describe, expect, it } from "vitest";
import {
  APP_DOWNLOAD,
  activeNavHref,
  NAV_ITEMS,
  PRIMARY_NAV_HREFS,
} from "./nav-items";

describe("navigation items", () => {
  it("lists the web destinations in the sidebar's order, Réglages last", () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual([
      "Accueil",
      "Activité",
      "Plan",
      "À venir",
      "Comptes",
      "Rapports",
      "Abonnements",
      "Réglages",
    ]);
    expect(NAV_ITEMS.map((i) => i.href)).toEqual([
      "/",
      "/activity",
      "/plan",
      "/ahead",
      "/accounts",
      "/reports",
      "/subscriptions",
      "/settings",
    ]);
  });

  it("keeps the APK download out of the destinations", () => {
    expect(APP_DOWNLOAD).toMatchObject({
      href: "/pocket.apk",
      label: "App Android",
      icon: "android",
      download: true,
    });
    expect(NAV_ITEMS.some((i) => i.href === APP_DOWNLOAD.href)).toBe(false);
    expect(activeNavHref("/pocket.apk")).toBeNull();
  });

  it("keeps four destinations in the compact bottom bar", () => {
    expect(PRIMARY_NAV_HREFS).toEqual(["/", "/activity", "/plan", "/accounts"]);
  });

  it("follows the path, including sub-pages and query strings", () => {
    expect(activeNavHref("/plan")).toBe("/plan");
    expect(activeNavHref("/plan/lines/123")).toBe("/plan");
    expect(activeNavHref("/accounts/pots/1")).toBe("/accounts");
    expect(activeNavHref("/ahead/year")).toBe("/ahead");
    expect(activeNavHref("/")).toBe("/");
    expect(activeNavHref("/planning")).toBeNull();
    expect(activeNavHref("/kit")).toBeNull();
  });
});
