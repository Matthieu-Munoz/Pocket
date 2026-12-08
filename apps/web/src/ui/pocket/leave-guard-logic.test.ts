import { describe, expect, it } from "vitest";
import { type LinkClick, leavingHref } from "./leave-guard-logic";

const here = "https://pocket.test/plan?line=3";
const click = (over: Partial<LinkClick> = {}): LinkClick => ({
  href: "/accounts",
  button: 0,
  modified: false,
  defaultPrevented: false,
  ...over,
});

describe("leavingHref (patterns § Leaving unsaved changes, Web)", () => {
  it("catches a plain click on a link to another page of the app", () => {
    expect(leavingHref(click(), here)).toBe("/accounts");
    expect(leavingHref(click({ href: "/plan?month=2027-01" }), here)).toBe(
      "/plan?month=2027-01",
    );
  });

  it("lets through what doesn't leave the screen in this tab", () => {
    expect(leavingHref(click({ href: "/plan?line=3" }), here)).toBeNull();
    expect(leavingHref(click({ href: "#contenu" }), here)).toBeNull();
    expect(leavingHref(click({ target: "_blank" }), here)).toBeNull();
    expect(leavingHref(click({ download: true }), here)).toBeNull();
    expect(leavingHref(click({ modified: true }), here)).toBeNull();
    expect(leavingHref(click({ button: 1 }), here)).toBeNull();
    expect(leavingHref(click({ defaultPrevented: true }), here)).toBeNull();
    expect(
      leavingHref(click({ href: "https://example.org/" }), here),
    ).toBeNull();
  });
});
