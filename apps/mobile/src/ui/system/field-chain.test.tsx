import { expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";
import { type ChainedField, useFieldChain } from "./field-chain";

let at: Record<string, ChainedField> = {};
function Form({ loan }: { loan: boolean }) {
  const field = useFieldChain(["name", "balance", loan && "monthly"]);
  at = {
    name: field("name"),
    balance: field("balance"),
    monthly: field("monthly"),
  };
  return null;
}

it("each field goes on to the next one shown, the last ends (SY-82)", async () => {
  const root = await mount(<Form loan />);
  const balance = { focus: vi.fn() };
  const monthly = { focus: vi.fn() };
  at.balance?.ref(balance as never);
  at.monthly?.ref(monthly as never);
  at.name?.onNext?.();
  expect(balance.focus).toHaveBeenCalledTimes(1);
  at.balance?.onNext?.();
  expect(monthly.focus).toHaveBeenCalledTimes(1);
  expect(at.monthly?.onNext).toBeUndefined();
  await root.rerender(<Form loan={false} />);
  expect(at.balance?.onNext).toBeUndefined();
  await root.unmount();
});
