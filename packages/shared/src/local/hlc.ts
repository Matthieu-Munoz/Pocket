// The hybrid logical clock (design §7.1; `Hlc` in types.ts):
// `<millis:13>-<counter:4 hex>-<deviceId>`, fixed widths, so two clocks
// compare as strings. It never goes backwards, absorbs every clock it
// receives, and a counter that runs out rolls the millis over.
import type { Id } from "../domain/primitives";
import type { Hlc } from "./types";

const COUNTER_MAX = 0xffff;

type Parts = { millis: number; counter: number; deviceId: string };

/** A counter in no known form counts as the highest: what is stamped after it stays above it. */
function parse(hlc: Hlc): Parts {
  const counter = hlc.slice(14, 18);
  return {
    millis: Number(hlc.slice(0, 13)),
    counter: /^[0-9a-f]{4}$/i.test(counter)
      ? Number.parseInt(counter, 16)
      : COUNTER_MAX,
    deviceId: hlc.slice(19),
  };
}

function format(millis: number, counter: number, deviceId: string): Hlc {
  // A counter past 0xffff carries into the millis.
  const m = millis + Math.floor(counter / (COUNTER_MAX + 1));
  const c = counter % (COUNTER_MAX + 1);
  return `${String(m).padStart(13, "0")}-${c.toString(16).padStart(4, "0")}-${deviceId}`;
}

/** The next clock for a write: never below `last`, even when the wall clock goes back; the counter rolls the millis over. */
export function hlcNow(last: Hlc, wallMs: number, deviceId: Id): Hlc {
  const l = parse(last);
  const wall = Math.max(0, Math.floor(wallMs));
  if (wall > l.millis) return format(wall, 0, deviceId);
  return format(l.millis, l.counter + 1, deviceId);
}

/**
 * `last` after receiving `remote`: past both, and past the wall clock, kept
 * on this device's id (`last`'s). The next `hlcNow` is then above every clock
 * this device has seen.
 */
export function hlcReceive(last: Hlc, remote: Hlc, wallMs: number): Hlc {
  const l = parse(last);
  const r = parse(remote);
  const wall = Math.max(0, Math.floor(wallMs));
  const millis = Math.max(l.millis, r.millis, wall);
  let counter: number;
  if (millis === l.millis && millis === r.millis) {
    counter = Math.max(l.counter, r.counter) + 1;
  } else if (millis === l.millis) {
    counter = l.counter + 1;
  } else if (millis === r.millis) {
    counter = r.counter + 1;
  } else {
    counter = 0;
  }
  return format(millis, counter, l.deviceId);
}

/** `0000000000000-0000-<deviceId>`, below every real clock. */
export function hlcZero(deviceId: Id): Hlc {
  return `0000000000000-0000-${deviceId}`;
}

const HLC =
  /^\d{13}-[0-9a-f]{4}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * When the edit a record holds was made: its `origin` for one sent again
 * under a later clock (`repaired`), else its own clock. Never above that.
 */
export function originOf(r: { hlc: Hlc; origin?: unknown }): Hlc {
  const { hlc, origin } = r;
  return typeof origin === "string" && HLC.test(origin) && origin < hlc
    ? origin
    : hlc;
}

/** < 0, 0, > 0; equal millis and counters go to the higher device id. */
export function compareHlc(a: Hlc, b: Hlc): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
