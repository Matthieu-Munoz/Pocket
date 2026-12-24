import type { Id, MonthKey } from "@pocket/shared";
import { expect, it } from "vitest";
import { lineEditHref, targetHref } from "./action-links";

const id = "01939a00-0000-7000-8000-000000000405" as Id;
const month = "2026-11" as MonthKey;

it("leads from an operation to its line's month, its account, pot or loan", () => {
  expect(targetHref({ kind: "line", id, month })).toBe(
    `/activity?month=2026-11&period=counted#focus=${id}`,
  );
  expect(targetHref({ kind: "account", id })).toBe(`/accounts#account=${id}`);
  expect(targetHref({ kind: "pot", id })).toBe(`/accounts#pot=${id}`);
  expect(targetHref({ kind: "loan", id })).toBe(`/accounts#loan=${id}`);
});

it("opens a line's editor in the month shown", () => {
  expect(lineEditHref(id, month)).toBe(`/plan?month=2026-11#line=${id}`);
});
