// engine-close lane (Phase 5), close.ts part. "Proven by", roadmap §4 Phase 5;
// figures from docs/design/screens/month-close.md#the-example (novembre).
import { describe, expect, it } from "vitest";
import type { MonthKey } from "../domain/primitives";
import { exampleWorld as W } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { closePreview, closeSnapshot, lateChange } from "./close";
import { NotImplementedError } from "./types";

const input = buildMonthInput(W, "2026-12" as MonthKey);
const novembre = W.closes.find((c) => c.month === "2026-11")?.snapshot;
if (!novembre) throw new Error("no novembre");

describe("close (Phase 5)", () => {
  it.todo(
    "a closed month with a positive leftover sent to Voyage creates one leftoverToPot pending transfer of exactly that leftover (novembre: 126,40 €, 12640)",
  );
  it.todo(
    "a rollover line 30 € under plan carries +30 € (3000) into the next month and out of the leftover (novembre Cadeaux: planned 12000, actual 9000; leftToSpend 15640, leftover 12640)",
  );
  it.todo(
    "a 12 € expense dated 3 Dec added after close: lateChange is −12 € (−1200), carried into December",
  );

  it("is a stub until Phase 5", () => {
    const calls = [
      () => closePreview(input, []),
      () =>
        closeSnapshot({
          ...novembre,
          unresolved: [],
          closeFirst: null,
          alreadySent: null,
          lateChange: 0,
        }),
      () => lateChange(novembre, novembre),
    ];
    for (const call of calls) expect(call).toThrow(NotImplementedError);
  });
});
