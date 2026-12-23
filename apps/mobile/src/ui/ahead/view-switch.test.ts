// _Lignes ↔ À venir_ is a shared axis X (ahead.md § Motion): the segment
// records which way the switch went, and the view it opens takes it once,
// when its content mounts. Lignes → À venir comes in from the right (+1),
// back from the left (−1); a view opened any other way doesn't slide.
import { describe, expect, it } from "vitest";
import { noteViewSwitch, takeViewSwitch } from "./view-switch";

describe("the view switch's direction", () => {
  it("Lignes to À venir slides forward, back slides backward, taken once", () => {
    noteViewSwitch("lines", "ahead");
    expect(takeViewSwitch()).toBe(1);
    expect(takeViewSwitch()).toBe(0);
    noteViewSwitch("ahead", "lines");
    expect(takeViewSwitch()).toBe(-1);
  });

  it("the same view again: nothing slides", () => {
    noteViewSwitch("ahead", "ahead");
    expect(takeViewSwitch()).toBe(0);
  });
});
