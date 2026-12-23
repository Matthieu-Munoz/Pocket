import type { Id, IsoDate, MonthKey } from "@pocket/shared";
import { expect, it } from "vitest";
import { addHref, lineEditHref, targetHref } from "./action-links";

const id = "01939a00-0000-7000-8000-000000000405" as Id;
const month = "2026-11" as MonthKey;

it("opens Add as it is asked: on a line, on a day, on a refund", () => {
  expect(addHref()).toBe("/add");
  expect(addHref({ line: id })).toBe(`/add?line=${id}`);
  expect(
    addHref({ type: "income", line: id, date: "2026-11-30" as IsoDate }),
  ).toBe(`/add?type=income&line=${id}&date=2026-11-30`);
  expect(addHref({ type: "expense", date: null })).toBe("/add");
  expect(addHref({ refund: id })).toBe(`/add?refund=${id}`);
});

it("leads from an operation to its line's month, its account, pot or loan", () => {
  expect(targetHref({ kind: "line", id, month })).toBe(
    `/activity?month=2026-11&focus=${id}&period=counted`,
  );
  expect(targetHref({ kind: "account", id })).toBe(`/accounts/${id}`);
  expect(targetHref({ kind: "pot", id })).toBe(`/accounts/pots/${id}`);
  expect(targetHref({ kind: "loan", id })).toBe(`/accounts/loans/${id}`);
});

it("opens a line's editor in the month shown", () => {
  expect(lineEditHref(id, month)).toBe(`/plan?month=2026-11&line=${id}`);
});
