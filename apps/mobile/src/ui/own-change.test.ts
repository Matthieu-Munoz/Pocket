import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { compiled } from "@/test/react-compiler";
import { noteOwnChange, ownChangeNow } from "./own-change";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("nothing is the person's own until a write says so", () => {
  expect(ownChangeNow()).toBe(false);
});

it("a write's change is own while the screens draw it, a later one isn't", () => {
  noteOwnChange();
  expect(ownChangeNow()).toBe(true);
  expect(ownChangeNow()).toBe(true);
  vi.advanceTimersByTime(99);
  expect(ownChangeNow()).toBe(true);
  vi.advanceTimersByTime(1);
  expect(ownChangeNow()).toBe(false);
});

it("a second write starts over", () => {
  noteOwnChange();
  vi.advanceTimersByTime(80);
  noteOwnChange();
  vi.advanceTimersByTime(80);
  expect(ownChangeNow()).toBe(true);
  vi.advanceTimersByTime(20);
  expect(ownChangeNow()).toBe(false);
});

// The React Compiler caches a call that reads no prop or state for the
// component's whole life: the first answer, false, would then stand for
// ever. Vitest doesn't run it, so its output is read.
it.each([
  ["system/RowMotion.tsx", "ownChangeNow)()"],
  ["system/CrossFade.tsx", "ownChangeNow)()"],
  ["system/Arrive.tsx", "back()"],
])("%s asks at every render once compiled", (file, call) => {
  const code = compiled(join(import.meta.dirname, file));
  const asks = code.split("\n").filter((line) => line.includes(call));
  expect(asks).toHaveLength(1);
  // A cached call is first put in one of the compiler's temporaries.
  expect(asks[0]).not.toMatch(/\bt\d+ =/);
});
