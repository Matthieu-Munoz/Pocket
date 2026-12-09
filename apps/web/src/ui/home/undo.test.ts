import type { Id, MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { restoreOverrides } from "./undo";

const A = "11111111-1111-4111-8111-111111111111" as Id;
const B = "22222222-2222-4222-8222-222222222222" as Id;
const MONTH = "2026-12" as MonthKey;

function fakeApi() {
  const calls: string[] = [];
  return {
    calls,
    client: {
      lineOverridesPut: async (req: {
        params: { id: string; month: string };
        body: { amount: number };
      }) => {
        calls.push(
          `PUT ${req.params.id} ${req.params.month} ${req.body.amount}`,
        );
        return {} as never;
      },
      lineOverridesDelete: async (req: {
        params: { id: string; month: string };
      }) => {
        calls.push(`DELETE ${req.params.id} ${req.params.month}`);
        return { ok: true } as never;
      },
    },
  };
}

describe("restoreOverrides: undo puts back exactly what was there (plan Decisions)", () => {
  it("deletes an override that didn't exist and puts back one that did", async () => {
    const api = fakeApi();
    await restoreOverrides(api.client, [
      { lineId: A, month: MONTH, amount: null },
      { lineId: B, month: MONTH, amount: 8000 },
    ]);
    expect(api.calls).toEqual([
      `DELETE ${A} ${MONTH}`,
      `PUT ${B} ${MONTH} 8000`,
    ]);
  });

  it("undoes a skip: no override before → delete; an override of 4000 → 4000", async () => {
    const api = fakeApi();
    await restoreOverrides(api.client, [
      { lineId: A, month: MONTH, amount: null },
    ]);
    await restoreOverrides(api.client, [
      { lineId: A, month: MONTH, amount: 4000 },
    ]);
    expect(api.calls).toEqual([
      `DELETE ${A} ${MONTH}`,
      `PUT ${A} ${MONTH} 4000`,
    ]);
  });

  it("puts back an override of 0 (a skip before the move), not a deletion", async () => {
    const api = fakeApi();
    await restoreOverrides(api.client, [
      { lineId: A, month: MONTH, amount: 0 },
    ]);
    expect(api.calls).toEqual([`PUT ${A} ${MONTH} 0`]);
  });
});
