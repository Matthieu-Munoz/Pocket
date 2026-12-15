// A line's Activity reads its month's engine input from the store (the
// header, the move). Outside a read scope each helper derives again what
// another already did (ledger F2-8: `monthInputFor` in render, 55 ms with
// 10 000 records); the builder runs all its reads in one scope
// (`inReadScope`), giving the same input.
import { type MonthKey, monthInputFor } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it, vi } from "vitest";

const scope = vi.hoisted(() => ({ depth: 0, readsOutside: 0 }));
vi.mock("@pocket/shared", async (importOriginal) => {
  const real = await importOriginal<typeof import("@pocket/shared")>();
  return {
    ...real,
    inReadScope: <T,>(state: never, read: () => T): T =>
      real.inReadScope(state, () => {
        scope.depth++;
        try {
          return read();
        } finally {
          scope.depth--;
        }
      }),
    settingsResponseOf: (state: never) => {
      if (scope.depth === 0) scope.readsOutside++;
      return real.settingsResponseOf(state);
    },
    monthInputFor: (state: never, month: never) => {
      if (scope.depth === 0) scope.readsOutside++;
      return real.monthInputFor(state, month);
    },
  };
});

const { lineActivityInput } = await import("./line-activity-input");
const DEC = "2026-12" as MonthKey;

describe("lineActivityInput (F2-8)", () => {
  it("the month's input, as monthInputFor gives it", () => {
    const state = stateFromWorld(W);
    expect(lineActivityInput(state, DEC)).toEqual(monthInputFor(state, DEC));
  });

  it("reads the settings and the month's input inside one read scope", () => {
    const state = stateFromWorld(W);
    scope.readsOutside = 0;
    lineActivityInput(state, DEC);
    expect(scope.readsOutside).toBe(0);
  });
});
