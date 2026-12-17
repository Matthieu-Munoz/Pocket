import { expect, it, vi } from "vitest";
import { slipPassage } from "./slip-logic";

it("does not mistake a new read of a pending slip for Undo", () => {
  const slip = slipPassage("sent");
  const stop = vi.fn();
  slip.observe([{ id: "sent" }, { id: "other" }], stop);
  slip.observe([{ id: "other" }], stop);
  expect(stop).not.toHaveBeenCalled();
  expect(slip.restored).toBe(false);
});

it("cancels the departure once when a successful change is undone during the save or playback", () => {
  const slip = slipPassage("sent");
  const stop = vi.fn();
  slip.observe([], stop);
  slip.observe([{ id: "other" }], stop);
  slip.observe([{ id: "sent" }], stop);
  slip.observe([{ id: "sent" }], stop);
  expect(stop).toHaveBeenCalledTimes(1);
  expect(slip.restored).toBe(true);
});
