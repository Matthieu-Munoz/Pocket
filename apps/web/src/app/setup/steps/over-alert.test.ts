// Setup step 3's alert when pots are over a balance (setup.md § Step 3;
// ledger WF-1): it speaks after each Continuer, for the state Continuer
// was pressed on; a later edit doesn't speak until the next Continuer, and
// the step leaving clears the pending timer.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOverAlert, overKey } from "./over-alert";

const over = (text: string) => ({ over: true, text });
const fine = { over: false, text: "" };

describe("the over-balance alert", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is silent until Continuer, then says the state it was pressed on", () => {
    const changed = vi.fn();
    const alert = createOverAlert(changed);
    const key = overKey([over("A de 20 €.")]);
    expect(alert.told(key)).toBe(false);
    alert.press(key);
    // Emptied first, so a second press is announced again.
    expect(alert.told(key)).toBe(false);
    vi.advanceTimersByTime(100);
    expect(alert.told(key)).toBe(true);
    expect(changed).toHaveBeenCalled();
  });

  it("an edit after Continuer waits for the next Continuer", () => {
    const alert = createOverAlert(() => {});
    alert.press(overKey([over("A de 20 €.")]));
    vi.advanceTimersByTime(100);
    const edited = overKey([over("A de 35 €.")]);
    expect(alert.told(edited)).toBe(false);
    alert.press(edited);
    vi.advanceTimersByTime(100);
    expect(alert.told(edited)).toBe(true);
  });

  it("a second press restarts the wait; dispose clears the timer", () => {
    const changed = vi.fn();
    const alert = createOverAlert(changed);
    const key = overKey([over("A de 20 €."), fine]);
    alert.press(key);
    alert.press(key);
    alert.dispose();
    changed.mockClear();
    vi.advanceTimersByTime(1000);
    expect(changed).not.toHaveBeenCalled();
    expect(alert.told(key)).toBe(false);
  });
});
