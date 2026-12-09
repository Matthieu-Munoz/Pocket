// Phase 4 contract changes (Phase 4 plan, Task K1).
import { describe, expect, it } from "vitest";
import { accountSchema } from "../domain/accounts";
import { transactionUpsertSchema } from "../domain/transactions";
import { pendingTransferSchema } from "../domain/transfers";
import { exampleWorld as W } from "../fixtures/example-world";
import { apiRoutes } from "./routes";

const pending = W.pendingTransfers[0];
const account = W.accounts[0];
if (!pending || !account) throw new Error("example world");

describe("phase 4 contracts", () => {
  it("a pending transfer carries deletedAt, null when a stored row predates it", () => {
    const { deletedAt: _, ...old } = pending;
    expect(pendingTransferSchema.parse(old).deletedAt).toBeNull();
    const deleted = { ...pending, deletedAt: "2026-12-10T09:00:00.000Z" };
    expect(pendingTransferSchema.parse(deleted).deletedAt).toBe(
      "2026-12-10T09:00:00.000Z",
    );
  });

  it("an account carries checkedOn, null when a stored row predates it", () => {
    const { checkedOn: _, ...old } = account;
    expect(accountSchema.parse(old).checkedOn).toBeNull();
    expect(
      accountSchema.parse({ ...account, checkedOn: "2026-12-10" }).checkedOn,
    ).toBe("2026-12-10");
    expect(() =>
      accountSchema.parse({ ...account, checkedOn: "10/12/2026" }),
    ).toThrow();
  });

  it("an upsert may name the pending transfer it creates", () => {
    const body = {
      type: "expense",
      amount: 25000,
      date: "2026-12-10",
      accountId: account.id,
      paidFromPotId: pending.fromPotId,
      pendingTransferId: pending.id,
      beforePocket: false,
      source: "manual",
    };
    expect(transactionUpsertSchema.parse(body).pendingTransferId).toBe(
      pending.id,
    );
    expect(() =>
      transactionUpsertSchema.parse({ ...body, pendingTransferId: "nope" }),
    ).toThrow();
  });

  it("a pending transfer's amount is edited above 0 only", () => {
    const request = apiRoutes.transfersUpdate.request;
    expect(request.parse({ amount: 15000 })).toEqual({ amount: 15000 });
    expect(() => request.parse({ amount: 0 })).toThrow();
    expect(() => request.parse({ amount: 12.5 })).toThrow();
  });

  it("edit, delete and restore answer the row", () => {
    for (const key of [
      "transfersUpdate",
      "transfersDelete",
      "transfersRestore",
    ] as const) {
      const answer = { pendingTransfer: { ...pending, deletedAt: null } };
      expect(apiRoutes[key].response.parse(answer)).toEqual(answer);
      expect(() => apiRoutes[key].response.parse({})).toThrow();
    }
  });
});
