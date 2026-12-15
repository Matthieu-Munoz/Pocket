// A sheet's primary button acts once per tap that lands (ledger R2: a move
// has no idempotency key, so a double tap must move once). React sets the
// caller's `saving` only on its next render: two taps before it both saw
// `saving` false and both saved. The guard holds from the first tap until
// the screen has rendered again (by then `loading` is up, or the tap was
// refused by validation and may come again).
import { describe, expect, it, vi } from "vitest";
import { pressOnce } from "./press-once";

describe("pressOnce (R2: a double tap moves once)", () => {
  it("a second tap before the next render does nothing", () => {
    const guard = pressOnce();
    const move = vi.fn();
    expect(guard.press(move)).toBe(true);
    expect(guard.press(move)).toBe(false);
    expect(move).toHaveBeenCalledOnce();
  });

  it("after the screen renders again, a tap acts again", () => {
    const guard = pressOnce();
    const save = vi.fn();
    guard.press(save);
    guard.rendered();
    guard.press(save);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("while loading, no tap acts, rendered or not", () => {
    const guard = pressOnce();
    const save = vi.fn();
    guard.press(save);
    guard.rendered();
    expect(guard.press(save, { loading: true })).toBe(false);
    expect(save).toHaveBeenCalledOnce();
  });

  it("an action that throws releases nothing until the next render", () => {
    const guard = pressOnce();
    expect(() =>
      guard.press(() => {
        throw new Error("x");
      }),
    ).toThrow("x");
    const again = vi.fn();
    guard.press(again);
    expect(again).not.toHaveBeenCalled();
    guard.rendered();
    guard.press(again);
    expect(again).toHaveBeenCalledOnce();
  });
});
