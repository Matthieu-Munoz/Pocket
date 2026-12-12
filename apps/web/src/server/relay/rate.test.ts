import { newId } from "@pocket/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { RELAY_RATE, resetRelayRate, takeRelayRequest } from "./rate";

beforeEach(() => resetRelayRate());

describe("takeRelayRequest", () => {
  it(`allows ${RELAY_RATE.max} relay requests a minute per device, then says when to retry`, () => {
    const device = newId();
    const other = newId();
    const t0 = 1_800_000_000_000;
    for (let i = 0; i < RELAY_RATE.max; i++) {
      expect(takeRelayRequest(device, t0 + i)).toEqual({ ok: true });
    }
    expect(takeRelayRequest(device, t0 + 1_000)).toEqual({
      ok: false,
      retryAfterSeconds: 59,
    });
    // Another device has its own window.
    expect(takeRelayRequest(other, t0 + 1_000)).toEqual({ ok: true });
    // Once the first request leaves the window, one more goes through.
    expect(takeRelayRequest(device, t0 + RELAY_RATE.windowMs)).toEqual({
      ok: true,
    });
    expect(takeRelayRequest(device, t0 + RELAY_RATE.windowMs)).toMatchObject({
      ok: false,
    });
  });

  it("never asks to wait less than a second", () => {
    const device = newId();
    const t0 = 1_800_000_000_000;
    for (let i = 0; i < RELAY_RATE.max; i++) takeRelayRequest(device, t0);
    expect(takeRelayRequest(device, t0 + RELAY_RATE.windowMs - 10)).toEqual({
      ok: false,
      retryAfterSeconds: 1,
    });
  });
});
