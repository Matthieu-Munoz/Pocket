import { describe, expect, it } from "vitest";
import { arrivalAfter, NOT_SHOWN } from "./screen-arrival-logic";

const shown = { ready: true, focused: true, chosen: true, back: false };
const steps = (...inputs: Partial<typeof shown>[]) =>
  inputs.reduce(
    (state, input) => arrivalAfter(state, { ...shown, ...input }),
    NOT_SHOWN,
  );

describe("arrivalAfter", () => {
  it("arrives when the screen opens, once", () => {
    expect(steps({}).run).toBe(1);
    const once = steps({});
    expect(arrivalAfter(once, shown)).toBe(once);
  });

  it("waits for the content: a skeleton never arrives", () => {
    expect(steps({ ready: false }).run).toBe(0);
    expect(steps({ ready: false }, {}).run).toBe(1);
  });

  it("a refresh that shows the skeleton again doesn't arrive again", () => {
    expect(steps({}, { ready: false }, {}).run).toBe(1);
  });

  it("never on the way back from a screen above", () => {
    expect(steps({}, { focused: false }, {}).run).toBe(1);
  });

  it("arrives again on a change of tab", () => {
    expect(steps({}, { focused: false, chosen: false }, {}).run).toBe(2);
  });

  it("left by a tab while a screen above covered it: a change of tab too", () => {
    expect(
      steps({}, { focused: false }, { focused: false, chosen: false }, {}).run,
    ).toBe(2);
  });

  it("not when Android's back changed the tab, nor afterwards", () => {
    const back = steps({}, { focused: false, chosen: false }, { back: true });
    expect(back.run).toBe(1);
    expect(arrivalAfter(back, shown)).toBe(back);
  });
});
