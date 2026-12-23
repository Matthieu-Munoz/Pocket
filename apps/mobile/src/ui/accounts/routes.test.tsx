import type { Id, MonthKey } from "@pocket/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ids } from "@/data/test-fixtures";
import { live, mount } from "@/test/live-render";
import { openPendingTransfers as pendingFromActivity } from "../activity/routes";
import { sharedMonth } from "../shared-month";
import {
  loanRoute,
  openActivityHistory,
  openAddOn,
  openLineEditor,
  openPendingTransfers,
  openTransaction,
  showPendingRequest,
} from "./routes";
import { useComptesRequest, useLoanBack } from "./useComptesRequest";

const nav = vi.hoisted(() => ({
  params: {} as Record<string, string | string[] | undefined>,
  focused: true,
  navigate: vi.fn(),
  setParams: vi.fn(),
  push: vi.fn(),
  listeners: new Set<() => boolean>(),
}));
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  return {
    router: nav,
    useIsFocused: () => nav.focused,
    useLocalSearchParams: () => nav.params,
    useFocusEffect: (fn: () => (() => void) | undefined) => {
      const focused = nav.focused;
      useEffect(() => (focused ? fn() : undefined), [fn, focused]);
    },
  };
});
vi.mock("react-native", () => ({
  BackHandler: {
    addEventListener: (_: string, handler: () => boolean) => {
      nav.listeners.add(handler);
      return { remove: () => nav.listeners.delete(handler) };
    },
  },
}));

const loan = ids.accounts.pretAuto;
const transfer = ids.pendingTransfers.voyageBilletsDeTrain;
const request = vi.fn();
const close = vi.fn();

function Host({
  ready = true,
  open = false,
  loans = [loan],
}: {
  ready?: boolean;
  open?: boolean;
  loans?: Id[];
}) {
  useComptesRequest(ready ? loans : null, (r) => request(r));
  useLoanBack(open, close);
  return null;
}

afterEach(() => {
  nav.focused = true;
  nav.params = {};
  showPendingRequest.set(0);
  sharedMonth.set(null);
  vi.clearAllMocks();
});

describe("Comptes links", () => {
  it.each([
    { kind: "account" as const, id: ids.accounts.compteCourant },
    { kind: "pot" as const, id: ids.pots.voyage },
    { kind: "line" as const, id: ids.lines.pretAuto },
  ])(
    "opens a separate history for $kind, leaving the detail underneath",
    (subject) => {
      openActivityHistory(subject);
      expect(nav.push).toHaveBeenCalledWith({
        pathname: "/activity/history",
        params: { [subject.kind]: subject.id },
      });
      expect(nav.navigate).not.toHaveBeenCalled();
    },
  );

  it.each([["2026-12" as MonthKey], [undefined]])(
    "opens a line's editor on %s, whatever month Plan or Activité was left on",
    (month) => {
      sharedMonth.set("2027-02" as MonthKey);
      const id = ids.lines.pretAuto;
      openLineEditor(id, month);
      expect(sharedMonth.get()).toBe(month ?? null);
      expect(nav.push).toHaveBeenCalledWith({
        pathname: "/plan/line/[id]",
        params: { id },
      });
    },
  );

  it.each(["expense", "income"] as const)(
    "names the account to Add (%s)",
    (type) => {
      const from = ids.accounts.compteCourant;
      openAddOn(from, type);
      expect(nav.push).toHaveBeenCalledWith({
        pathname: "/add",
        params: { type, from },
      });
    },
  );

  it("pushes a past transaction and keeps the address back to its specific pending transfer", () => {
    const id = ids.transactions.billetsDeTrain;
    openTransaction(id);
    expect(nav.push).toHaveBeenCalledWith({
      pathname: "/transaction/[id]",
      params: { id },
    });
    pendingFromActivity(transfer);
    expect(nav.navigate).toHaveBeenCalledWith({
      pathname: "/accounts",
      params: { section: "virements", pending: transfer },
    });
  });

  it("waits for focus and the loan list, consumes a loan once, and accepts a repeat after clearing it", async () => {
    expect(loanRoute(loan)).toEqual({
      pathname: "/accounts",
      params: { loan },
    });
    nav.params = { loan };
    nav.focused = false;
    const screen = await mount(<Host />);
    try {
      nav.focused = true;
      await screen.rerender(<Host ready={false} />);
      expect(request).not.toHaveBeenCalled();
      expect(nav.setParams).not.toHaveBeenCalled();
      await screen.rerender(<Host />);
      expect(request).toHaveBeenCalledWith({ kind: "loan", id: loan });
      expect(nav.setParams).toHaveBeenCalledWith({ loan: undefined });
      await screen.rerender(<Host />);
      nav.focused = false;
      await screen.rerender(<Host />);
      nav.focused = true;
      await screen.rerender(<Host />);
      expect(request).toHaveBeenCalledOnce();
      nav.params = {};
      await screen.rerender(<Host />);
      nav.params = { loan };
      await screen.rerender(<Host />);
      expect(request).toHaveBeenCalledTimes(2);
      expect(nav.push).not.toHaveBeenCalled();
    } finally {
      await screen.unmount();
    }
  });

  it("a named transfer goes before the generic section and clears both params, leaving unrelated ones alone", async () => {
    nav.params = { pending: [transfer], section: "virements", other: "kept" };
    const screen = await mount(<Host />);
    try {
      expect(request).toHaveBeenCalledWith({ kind: "pending", id: transfer });
      expect(nav.setParams.mock.calls[0]?.[0]).toStrictEqual({
        pending: undefined,
        section: undefined,
      });
      await screen.rerender(<Host />);
      expect(request).toHaveBeenCalledOnce();
    } finally {
      await screen.unmount();
    }
  });

  it.each([
    { loan },
    { loan: "invalid" },
    { section: "virements" },
    { pending: "invalid" },
  ])(
    "a missing or invalid target, or the pending section alone, lands at the top (%o)",
    async (params) => {
      nav.params = params;
      const screen = await mount(<Host loans={[]} />);
      try {
        expect(request).toHaveBeenCalledWith({ kind: "top" });
        expect(nav.setParams).toHaveBeenCalledOnce();
      } finally {
        await screen.unmount();
      }
    },
  );

  it("a session request waits for the tab, clears on use, and never replays on remount", async () => {
    nav.focused = false;
    const screen = await mount(<Host />);
    await live(openPendingTransfers);
    expect(nav.navigate).toHaveBeenCalledWith("/accounts");
    expect(request).not.toHaveBeenCalled();
    nav.focused = true;
    await screen.rerender(<Host />);
    expect(request).toHaveBeenCalledWith({ kind: "top" });
    expect(showPendingRequest.get()).toBe(0);
    expect(nav.setParams).not.toHaveBeenCalled();
    await screen.unmount();
    const next = await mount(<Host />);
    try {
      expect(request).toHaveBeenCalledOnce();
      await live(openPendingTransfers);
      expect(request).toHaveBeenCalledTimes(2);
    } finally {
      await next.unmount();
    }
  });

  it("Back closes an expanded loan only while Comptes has focus", async () => {
    const screen = await mount(<Host />);
    const back = () => [...nav.listeners].some((handler) => handler());
    expect(back()).toBe(false);
    await screen.rerender(<Host open />);
    expect(back()).toBe(true);
    expect(close).toHaveBeenCalledOnce();
    nav.focused = false;
    await screen.rerender(<Host open />);
    expect(back()).toBe(false);
    nav.focused = true;
    await screen.rerender(<Host open />);
    expect(back()).toBe(true);
    await screen.unmount();
    expect(nav.listeners.size).toBe(0);
  });
});
