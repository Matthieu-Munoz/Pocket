// Where each row of Découvrir Pocket leads, on the web.
import {
  FEATURE_KEYS,
  FEATURES,
  type IsoDate,
  type LocalState,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { ICON_NAMES } from "@/ui/system/icon-names";
import { featurePlace } from "./places";

const today = "2026-12-10" as IsoDate;
const state = stateFromWorld(exampleWorld);
const here = { state, today, words: "noted" } as const;

describe("a feature's place", () => {
  it("opens the real screen of each", () => {
    expect(
      Object.fromEntries(FEATURE_KEYS.map((k) => [k, featurePlace(k, here)])),
    ).toEqual({
      lines: "/plan",
      month: "/plan",
      subscriptions: "/subscriptions",
      yearly: "/plan#line=new",
      project: "/ahead",
      expense: "/add",
      test: "test",
      tags: "/activity",
      search: "/activity",
      day: "/accounts",
      upcoming: "/ahead",
      reports: "/reports",
      checkIn: "/check-in",
      close: "/close/2026-11",
      words: "/phrase",
      devices: "/settings#appareils",
      export: "/settings#donnees",
    });
  });

  it("the close of a first month still running is that month's own page", () => {
    const first = {
      ...exampleWorld,
      rules: [{ fromMonth: "2026-12", startDay: 5 }],
    } as typeof exampleWorld;
    expect(
      featurePlace("close", { ...here, state: stateFromWorld(first) }),
    ).toBe("/close/2026-12");
  });

  it("before setup, what needs a month opens Accueil, which offers setup", () => {
    const nothing = { ...state, all: () => [] } as unknown as LocalState;
    const empty = { ...here, state: nothing };
    expect(featurePlace("close", empty)).toBe("/");
    expect(featurePlace("test", empty)).toBe("/");
    expect(featurePlace("lines", empty)).toBe("/plan");
  });

  it("the 12 words open where this browser can show them", () => {
    expect(featurePlace("words", { ...here, words: "lost" })).toBe(
      "/phrase/new",
    );
    expect(featurePlace("words", { ...here, words: null })).toBe("/settings");
  });
});

it("every row's icon is in the served font", () => {
  for (const { features } of FEATURES)
    for (const { icon, key } of features)
      expect(ICON_NAMES, key).toContain(icon);
});
