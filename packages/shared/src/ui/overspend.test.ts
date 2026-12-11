import { describe, expect, it } from "vitest";
import type { Cents } from "../money";
import {
  OVER_HATCH,
  OVER_HERO_HATCH,
  overChoice,
  overTag,
} from "./overspend";

/** U+00A0, before `€`. */
const NB = " ";
/** U+202F, thousands. */
const NN = " ";
const c = (n: number) => n as Cents;

describe("overTag (Line row, the overspend tag before _sur 60 €_)", () => {
  it("says the overspend with a plus, whole euros without ,00", () => {
    expect(overTag(c(2000))).toBe(`+20${NB}€`);
  });

  it("a weekly line over its week, a zero plan", () => {
    expect(overTag(c(800))).toBe(`+8${NB}€`);
    expect(overTag(c(3800))).toBe(`+38${NB}€`);
  });

  it("keeps cents, and groups thousands with a narrow no-break space", () => {
    expect(overTag(c(50))).toBe(`+0,50${NB}€`);
    expect(overTag(c(123456))).toBe(`+1${NN}234,56${NB}€`);
  });

  it("nothing over: no tag", () => {
    expect(overTag(c(0))).toBeNull();
    expect(overTag(c(-500))).toBeNull();
  });
});

describe("overChoice (Add's line choice, a line over its plan)", () => {
  it("shows _20 € de plus_ and says _20 euros de dépassement_", () => {
    expect(overChoice(c(2000))).toEqual({
      text: `20${NB}€ de plus`,
      spoken: "20 euros de dépassement",
    });
  });

  it("keeps cents, and groups thousands with a narrow no-break space", () => {
    expect(overChoice(c(50))).toEqual({
      text: `0,50${NB}€ de plus`,
      spoken: "50 centimes de dépassement",
    });
    expect(overChoice(c(123456))).toEqual({
      text: `1${NN}234,56${NB}€ de plus`,
      spoken: "1234 euros 56 de dépassement",
    });
  });

  it("nothing over: none", () => {
    expect(overChoice(c(0))).toBeNull();
    expect(overChoice(c(-500))).toBeNull();
  });
});

describe("the hatch geometry (round 2, item 7)", () => {
  it("line bar: 2dp lines every 5dp at 135°", () => {
    expect(OVER_HATCH).toMatchObject({ angle: 135, line: 2, period: 5 });
  });

  it("hero: 2.5dp lines every 7dp at 38 %, a 2dp outline at 55 %", () => {
    expect(OVER_HERO_HATCH).toMatchObject({
      angle: 135,
      line: 2.5,
      period: 7,
      alpha: 0.38,
      outline: 2,
      outlineAlpha: 0.55,
    });
  });
});
