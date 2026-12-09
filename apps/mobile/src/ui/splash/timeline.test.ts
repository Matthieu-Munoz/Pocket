// The splash loop's rules (rebrand spec § The animated splash), checked on
// every millisecond of the loop.
import { SPLASH_MARK as M } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  CLOSED,
  FIRST_DROP_MS,
  frameAt,
  LOOP_MS,
  mayLeave,
  OPEN,
  SETTLE_MAX_MS,
  type SplashFrame,
  settle,
} from "./timeline";

const [vx, vy, vs] = M.viewBox.split(" ").map(Number) as [
  number,
  number,
  number,
];
const every = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);
const leadingX = (f: SplashFrame) =>
  M.barFrom[0] + (M.barTo[0] - M.barFrom[0]) * f.bar.to;
const barShown = (f: SplashFrame) => f.bar.to > f.bar.from;

describe("splash timeline", () => {
  it("the coin is in before the bar reaches its path", () => {
    for (const t of every(0, LOOP_MS)) {
      const f = frameAt(t);
      if (!barShown(f) || leadingX(f) < M.coinX - M.coinR) continue;
      if (f.coin)
        expect(f.coin.cy - M.coinR, `t=${t}`).toBeGreaterThan(M.openingY);
    }
  });

  it("the bar starts drawing just before the coin's top passes the opening", () => {
    const firstBar = every(0, LOOP_MS).find((t) => barShown(frameAt(t)));
    const coinIn = every(0, LOOP_MS).find((t) => {
      const c = frameAt(t).coin;
      return c !== null && c.cy - M.coinR > M.openingY;
    });
    expect(firstBar).toBeDefined();
    expect(coinIn).toBeDefined();
    expect(firstBar as number).toBeLessThan(coinIn as number);
  });

  it("the pocket is never cut and the coin never leaves the drawing", () => {
    for (const t of every(0, LOOP_MS)) {
      const f = frameAt(t);
      expect(M.bottomY + f.dip, `t=${t}`).toBeLessThanOrEqual(vy + vs);
      if (f.coin) {
        expect(f.coin.cy - M.coinR, `t=${t}`).toBeGreaterThanOrEqual(vy);
        expect(M.coinX - M.coinR).toBeGreaterThanOrEqual(vx);
      }
    }
  });

  it("dips about 3 units with one small overshoot", () => {
    const dips = every(0, LOOP_MS).map((t) => frameAt(t).dip);
    expect(Math.max(...dips)).toBeCloseTo(3, 1);
    expect(Math.min(...dips)).toBeGreaterThanOrEqual(-1);
    expect(Math.min(...dips)).toBeLessThan(0);
  });

  it("the coin only vanishes once it is wholly inside the pocket", () => {
    for (const t of every(1, LOOP_MS)) {
      const before = frameAt(t - 1).coin;
      if (before && !frameAt(t).coin) {
        expect(before.cy - M.coinR, `t=${t}`).toBeGreaterThan(M.openingY);
        expect(before.cy + M.coinR, `t=${t}`).toBeLessThan(M.bottomY);
      }
    }
  });

  it("the loop is seamless", () => {
    expect(frameAt(LOOP_MS)).toEqual(frameAt(0));
    expect(frameAt(LOOP_MS + 700)).toEqual(frameAt(700));
    for (const t of every(1, LOOP_MS)) {
      const a = frameAt(t - 1);
      const b = frameAt(t);
      expect(Math.abs(b.dip - a.dip), `dip t=${t}`).toBeLessThanOrEqual(0.2);
      const len = (f: SplashFrame) => Math.max(0, f.bar.to - f.bar.from);
      expect(Math.abs(len(b) - len(a)), `bar t=${t}`).toBeLessThanOrEqual(0.05);
      if (barShown(a) && barShown(b)) {
        expect(
          Math.abs(b.bar.from - a.bar.from),
          `from t=${t}`,
        ).toBeLessThanOrEqual(0.05);
        expect(Math.abs(b.bar.to - a.bar.to), `to t=${t}`).toBeLessThanOrEqual(
          0.05,
        );
      }
      if (a.coin && b.coin) {
        expect(
          Math.abs(b.coin.cy - a.coin.cy),
          `coin t=${t}`,
        ).toBeLessThanOrEqual(2);
        expect(Math.abs(b.coin.opacity - a.coin.opacity)).toBeLessThanOrEqual(
          0.05,
        );
      }
    }
    // A loop starts on the open pocket with an invisible coin.
    expect(frameAt(0).coin?.opacity).toBe(0);
    expect(barShown(frameAt(0))).toBe(false);
    expect(barShown(frameAt(LOOP_MS - 1))).toBe(false);
  });

  it("shows the closed mark between 950 and 1600 ms", () => {
    for (const t of every(950, 1599))
      expect(frameAt(t), `t=${t}`).toEqual(CLOSED);
  });

  it("settles to the closed mark within 200 ms from anywhere", () => {
    for (const t of every(0, LOOP_MS - 1)) {
      const s = settle(t);
      expect(s.durationMs, `t=${t}`).toBeLessThanOrEqual(SETTLE_MAX_MS);
      expect(s.frame(0), `start t=${t}`).toEqual(frameAt(t));
      expect(s.frame(s.durationMs), `end t=${t}`).toEqual(CLOSED);
      expect(s.frame(s.durationMs + 50)).toEqual(CLOSED);
    }
  });

  it("starts on the static splash: the open pocket, no coin, no bar", () => {
    expect(OPEN).toEqual({ coin: null, bar: { from: 0, to: 0 }, dip: 0 });
    const first = frameAt(0);
    expect(first.coin?.opacity).toBe(0);
    expect(barShown(first)).toBe(false);
    expect(first.dip).toBe(0);
  });

  it("always plays the first drop, then leaves on the closed mark at once", () => {
    expect(FIRST_DROP_MS).toBe(950);
    for (const ms of every(0, FIRST_DROP_MS - 1))
      expect(mayLeave(ms), `ms=${ms}`).toBe(false);
    expect(mayLeave(FIRST_DROP_MS)).toBe(true);
    expect(mayLeave(5000)).toBe(true);
    // Ready from the start: the drop ends on the closed mark, nothing to settle.
    expect(frameAt(FIRST_DROP_MS)).toEqual(CLOSED);
    expect(settle(FIRST_DROP_MS).durationMs).toBe(0);
  });

  it("does not wait when the mark is already closed", () => {
    expect(settle(1200).durationMs).toBe(0);
  });

  it("settling keeps the coin-before-bar rule", () => {
    for (const t of every(0, 949)) {
      const s = settle(t);
      for (const ms of every(0, Math.ceil(s.durationMs))) {
        const f = s.frame(ms);
        if (!barShown(f) || leadingX(f) < M.coinX - M.coinR || !f.coin)
          continue;
        expect(f.coin.cy - M.coinR, `t=${t} ms=${ms}`).toBeGreaterThan(
          M.openingY,
        );
      }
    }
  });
});
