import { describe, expect, it } from "vitest";
import { HOME_READY_CAP_MS, opensOnHome, splashGate } from "./home-ready";

// Rebrand plan Task O7 Step 5, Phase 3: Home's hero is the splash's exit
// target, and Home's first figures gate `ready`.
describe("splashGate", () => {
  const base = {
    mode: "animate" as const,
    homeFirst: true,
    homeReady: false,
    held: false,
    timedOut: false,
  };

  it("waits for Home's first figures and flies into the hero", () => {
    expect(splashGate(base)).toEqual({ ready: false, awaitTarget: true });
    expect(splashGate({ ...base, homeReady: true })).toEqual({
      ready: true,
      awaitTarget: true,
    });
  });

  it("never holds startup back past the cap", () => {
    expect(splashGate({ ...base, timedOut: true }).ready).toBe(true);
    expect(HOME_READY_CAP_MS).toBeLessThanOrEqual(10_000);
  });

  it("keeps the dev hold", () => {
    expect(splashGate({ ...base, homeReady: true, held: true }).ready).toBe(
      false,
    );
  });

  it("cross-fades, ready at once, when the first screen isn't Home", () => {
    expect(splashGate({ ...base, homeFirst: false })).toEqual({
      ready: true,
      awaitTarget: false,
    });
  });

  it("the still mark has no flight: it cross-fades once Home is ready", () => {
    expect(splashGate({ ...base, mode: "still", homeReady: true })).toEqual({
      ready: true,
      awaitTarget: false,
    });
  });
});

describe("opensOnHome", () => {
  it("is Home with no link or an empty path", () => {
    expect(opensOnHome(null)).toBe(true);
    expect(opensOnHome("pocket://")).toBe(true);
    expect(opensOnHome("pocket:///?x=1")).toBe(true);
  });

  it("is Home for a pairing code, which asks over it", () => {
    const code = "v1:0193a5b2-7c00-7000-8000-f00000000401:a:b";
    expect(opensOnHome(`https://pocket-app.fr/appareil#${code}`)).toBe(true);
    expect(opensOnHome(`pocket://appareil#${code}`)).toBe(true);
    expect(opensOnHome(`pocket:pair:${code}`)).toBe(true);
  });

  it("isn't Home for a link to a screen", () => {
    expect(opensOnHome("pocket://ajouter")).toBe(false);
    expect(opensOnHome("pocket:///transaction/abc")).toBe(false);
  });
});
