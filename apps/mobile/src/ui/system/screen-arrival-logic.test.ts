import { describe, expect, it } from "vitest";
import { arrivalAfter, NOT_SHOWN } from "./screen-arrival-logic";

const shown = {
  ready: true,
  focused: true,
  chosen: true,
  back: false,
  hidden: false,
};
/** Another tab is chosen, then has taken this one's place. */
const leaving = { focused: false, chosen: false };
const hidden = { ...leaving, hidden: true };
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
    expect(steps({}, leaving, hidden, {}).run).toBe(2);
  });

  it("is held once hidden, and let go in the commit that brings it back", () => {
    expect(steps({}, leaving).held).toBe(false);
    expect(steps({}, leaving, hidden).held).toBe(true);
    for (const back of [
      {},
      { back: true },
      { focused: false },
      { ready: false },
    ])
      expect(steps({}, leaving, hidden, back).held).toBe(false);
  });

  it("not when it comes back in the middle of the tabs' fade", () => {
    expect(steps({}, leaving, {}, {}).run).toBe(1);
  });

  it("not when it comes back under another screen, nor once that one goes", () => {
    expect(steps({}, leaving, hidden, { focused: false }, {}).run).toBe(1);
  });

  it("not when it comes back to its skeleton, which gives way in place", () => {
    expect(steps({}, leaving, hidden, { ready: false }, {}).run).toBe(1);
  });

  it("a tab left on its first skeleton arrives with its content", () => {
    const first = { ready: false };
    expect(
      steps(first, { ...leaving, ...first }, { ...hidden, ...first }, first, {})
        .run,
    ).toBe(1);
    expect(steps(first, { ...leaving, ...first }, hidden, {}).run).toBe(1);
  });

  it("left by a tab while a screen above covered it: a change of tab too", () => {
    expect(steps({}, { focused: false }, leaving, hidden, {}).run).toBe(2);
  });

  it("not when Android's back changed the tab, nor afterwards", () => {
    const back = steps({}, leaving, hidden, { back: true });
    expect(back.run).toBe(1);
    expect(arrivalAfter(back, shown)).toBe(back);
  });
});
