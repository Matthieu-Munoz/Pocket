// Where each row of _Découvrir Pocket_ leads on Android: the real screen.
import {
  FEATURE_KEYS,
  FEATURES,
  type IsoDate,
  TOUR_LINES,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { expect, it, vi } from "vitest";

vi.mock("expo-router", () => ({ router: {} }));

const { SYMBOL_POINTS } = await import("../system/symbol-points");
const { featurePlace } = await import("./places");

const today = "2026-12-10" as IsoDate;
const state = stateFromWorld(exampleWorld);
const here = { state, today, words: true };
const view = (name: string) => ({ pathname: "/plan", params: { view: name } });

it("opens the real screen of each", () => {
  expect(
    Object.fromEntries(FEATURE_KEYS.map((k) => [k, featurePlace(k, here)])),
  ).toEqual({
    lines: { down: view("lines") },
    month: { down: view("lines") },
    subscriptions: { down: view("subscriptions") },
    yearly: { line: "2026-12" },
    project: { down: view("ahead") },
    expense: { over: "/add" },
    test: { sheet: "test" },
    tags: { down: "/activity" },
    search: { down: "/activity" },
    day: { down: "/accounts" },
    upcoming: { down: view("ahead") },
    reports: { down: view("reports") },
    checkIn: { over: "/check-in" },
    close: { over: "/close/2026-11" },
    words: { over: "/phrase" },
    devices: { over: "/devices" },
    export: { down: "/settings" },
  });
});

it("the close of a first month still running is that month's own page", () => {
  const first = stateFromWorld({
    ...exampleWorld,
    rules: [{ fromMonth: "2026-12", startDay: 5 }],
  } as typeof exampleWorld);
  expect(featurePlace("close", { ...here, state: first })).toEqual({
    over: "/close/2026-12",
  });
});

it("before setup, what needs a month opens Accueil, which offers setup", () => {
  const none = {
    ...here,
    state: stateFromWorld({ ...exampleWorld, rules: [] }),
  };
  for (const key of ["close", "test", "yearly"] as const)
    expect(featurePlace(key, none), key).toEqual({ down: "/" });
});

it("with no words kept here, Réglages is where they are changed", () => {
  expect(featurePlace("words", { ...here, words: false })).toEqual({
    down: "/settings",
  });
});

it("every icon a row or the tour names is in the app's font", () => {
  const names = [
    ...FEATURES.flatMap(({ features }) => features.map(({ icon }) => icon)),
    ...TOUR_LINES.map(({ icon }) => icon),
    "payments",
    "replay",
    "shopping_bag",
  ];
  expect(names.filter((name) => !(name in SYMBOL_POINTS))).toEqual([]);
});
