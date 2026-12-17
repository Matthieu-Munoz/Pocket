import { expect, it } from "vitest";
import { ComptesReturns } from "./comptes-return";

it("restores the nested account row before returning focus to the list", () => {
  const history = new ComptesReturns();
  const list = {
    from: "/accounts?pending=p#virements",
    to: "/accounts/s",
    scroll: 236,
    inside: 0,
    inDetail: false,
  };
  const pot = {
    from: list.to,
    to: "/accounts/pots/p",
    scroll: 82,
    inside: 14,
    inDetail: true,
  };
  history.leave(list);
  expect(history.enter(list.to, false)).toEqual({
    kind: "forward",
    entry: list,
  });
  history.leave(pot);
  expect(history.enter(pot.to, false)).toEqual({ kind: "forward", entry: pot });
  expect(history.enter(pot.from, true)).toEqual({ kind: "return", entry: pot });
  expect(history.enter(list.from, true)).toEqual({
    kind: "return",
    entry: list,
  });
  expect(history.enter(list.from, true)).toBeNull();
});
it("restores an activity source only on traversal and clears stale list focus on a new visit", () => {
  const history = new ComptesReturns();
  const tx = {
    from: "/accounts/s",
    to: "/activity?tx=x",
    scroll: 124,
    inside: 90,
    inDetail: true,
  };
  history.leave(tx);
  expect(history.enter(tx.from, true)).toEqual({ kind: "return", entry: tx });
  history.leave(tx);
  expect(history.enter(tx.from, false)).toBeNull();
  expect(history.enter(tx.from, true)).toBeNull();
});
