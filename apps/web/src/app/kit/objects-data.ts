// What the kit's Pocket objects draw: the example world on 10 December,
// read as Home will read it, and the cases it doesn't have. Built on the
// server, so the fixtures stay out of the browser.
import {
  type Cents,
  figureView,
  homeBundle,
  homeObjects,
  type IsoDate,
  type MonthKey,
  slipsView,
  type Tip,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";

export const KIT_TODAY = "2026-12-10" as IsoDate;
const FORECAST = 50785 as Cents;

function read(month?: string) {
  const state = stateFromWorld(exampleWorld);
  const home = homeBundle(state, {
    today: KIT_TODAY,
    month: month as MonthKey | undefined,
  });
  if (home.kind !== "month") throw new Error("kit: the world has no month");
  const { slips, ...objects } = homeObjects(state, home, FORECAST);
  const stack = (tipsSeen: Tip[], more = {}) =>
    slipsView({
      ...slips,
      sync: null,
      mouse: false,
      later: [],
      tipsSeen,
      ...more,
    }).all;
  return { home, stack, objects };
}

const SEEN: Tip[] = ["figure", "colour", "purchase"];

export function objectsData() {
  const now = read();
  const next = read("2027-01");
  const past = read("2026-11");
  const { home, objects } = now;
  const figure = (forecast: number) =>
    figureView({
      ...home.summary,
      kind: "current",
      figures: {
        ...home.summary.figures,
        leftToSpend: forecast as Cents,
        forecast: forecast as Cents,
      },
      pots: home.pots,
      pace: forecast > 0 ? home.pace : null,
    });
  const path = objects.accounts?.path;
  return {
    month: home.info.month,
    monthEnd: home.info.range.end,
    breakdown: home.breakdown,
    ...objects,
    slips: now.stack(SEEN),
    // Every kind at once, for the count behind.
    manySlips: now.stack([], { forecast: -5215 }),
    tips: now.stack([]).filter((s) => s.id.startsWith("tip")),
    long: figure(1_234_567),
    small: figure(5215),
    thousand: figure(101_200),
    short: figure(-5215),
    zero: figure(0),
    future: next.objects,
    past: past.objects,
    below: path && {
      ...path,
      belowZero: "Sous zéro le 28 décembre",
      points: path.points.map((p) => ({
        ...p,
        balance: (p.balance - 135_000) as Cents,
      })),
    },
  };
}

export type ObjectsData = ReturnType<typeof objectsData>;
