import { expect, it, vi } from "vitest";
import { onBudgetRemoved, runBudgetRemoved } from "./signed-out";

vi.mock("expo-router", () => ({ router: { push: () => {} } }));

it("every one runs, then the first failure is told", async () => {
  let ran = 0;
  onBudgetRemoved(() => {
    if (ran === 0) throw new Error("reminders");
  });
  onBudgetRemoved(async () => {
    ran++;
  });
  await expect(runBudgetRemoved()).rejects.toThrow("reminders");
  expect(ran).toBe(1);
});

it("what the session kept of the budget goes with it", async () => {
  const activity = await import("@/ui/activity/session");
  const plan = await import("@/ui/plan/purchase-prefill");
  const { pendingCode } = await import("@/keys/pending-code");
  activity.keptDuplicates.add("a~b");
  plan.openPrefilled({
    kind: "once",
    amount: 4_990 as never,
    month: "2026-12" as never,
    accountId: null,
  });
  pendingCode.put("pocket:pair:x");
  await runBudgetRemoved();
  expect(activity.keptDuplicates.get().size).toBe(0);
  expect(plan.purchasePrefill.get("once")).toBeNull();
  expect(pendingCode.take()).toBeNull();
});
