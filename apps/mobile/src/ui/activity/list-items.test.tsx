// Activity's list is the scroll view's children, every row of the month: a
// save gives the screen new data, and all of them rendered again on the JS
// thread before Add could close (G-34: over a second with 800 rows on the
// emulator). Only a row whose words changed renders again.

import type { IsoDate, Transaction } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { createElement, Fragment, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";

const rows = vi.hoisted(() => ({
  drawn: [] as string[],
  onDelete: new Map<string, (restore: () => void) => void>(),
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../system/Arrive", () => ({
  Arrive: (p: { children: unknown }) => p.children,
}));
vi.mock("./SwipeRow", () => ({
  SwipeRow: (p: {
    text: { primary: string };
    onDelete: (restore: () => void) => void;
  }) => {
    rows.drawn.push(p.text.primary);
    rows.onDelete.set(p.text.primary, p.onDelete);
    return null;
  },
}));
vi.mock("./DayHeader", () => ({
  DayHeader: () => null,
  MonthHeader: () => null,
  YearHeader: () => null,
}));
vi.mock("./routes", () => ({ openTransaction: () => {} }));

const { pushDays, pushMonths } = await import("./list-items");
const { groupByDay, groupByMonth, rowContext } = await import("./days");

const TODAY = "2026-12-10" as IsoDate;
const spent = (n: number, name: string, amount = 1000): Transaction =>
  ({
    ...exampleWorld.transactions.find((t) => t.type === "expense"),
    id: `tx-${n}`,
    name,
    amount,
    date: TODAY,
    createdAt: `2026-12-10T10:00:0${n}.000Z`,
    beforePocket: false,
    deletedAt: null,
  }) as Transaction;

/** The list for `txs`, over data read anew from the store, as after a save. */
function List({
  txs,
  onDelete,
  query,
}: {
  txs: Transaction[];
  onDelete: (tx: Transaction) => void;
  query?: string;
}) {
  const data = structuredClone({
    ...exampleWorld,
    today: TODAY,
    pendingTransfers: [],
  });
  const items: ReactElement[] = [];
  pushDays(items, [], groupByDay(structuredClone(txs), TODAY), {
    ctx: rowContext(data as never, TODAY),
    delivery: {},
    onDelete,
    query,
  });
  return createElement(Fragment, null, items);
}

it("a search over two years heads each by its total, unpinned", () => {
  const txs = [spent(1, "Café"), { ...spent(2, "Pain"), date: "2025-11-03" }];
  const data = { ...exampleWorld, today: TODAY, pendingTransfers: [] };
  const ctx = rowContext(data as never, TODAY);
  const keys = (years: { year: number; total: number }[]) => {
    const items: ReactElement[] = [];
    pushMonths(
      items,
      [],
      groupByMonth(txs as Transaction[], TODAY, {
        rules: exampleWorld.rules,
        accounts: exampleWorld.accounts,
      } as never),
      { ctx, delivery: {}, onDelete: () => {}, closes: [], years } as never,
    );
    return items.map((i) => String(i.key));
  };
  expect(
    keys([
      { year: 2026, total: 1000 },
      { year: 2025, total: 1000 },
    ]).filter((k) => /^[my]-/.test(k)),
  ).toEqual(["y-2026", "m-2026-12-", "y-2025", "m-2025-10-"]);
  expect(keys([]).some((k) => k.startsWith("y-"))).toBe(false);
});

describe("the list after a save", () => {
  const onDelete = vi.fn();
  const three = [spent(1, "Café"), spent(2, "Pain"), spent(3, "Livre")];
  beforeEach(() => {
    rows.drawn = [];
    onDelete.mockClear();
  });

  it("renders the new row alone", async () => {
    const root = await mount(<List txs={three} onDelete={onDelete} />);
    expect(rows.drawn).toHaveLength(3);
    rows.drawn = [];
    await root.rerender(
      <List txs={[...three, spent(4, "Métro")]} onDelete={onDelete} />,
    );
    expect(rows.drawn).toEqual(["Métro"]);
    await root.unmount();
  });

  it("renders an edited row again, and deletes it as it is now", async () => {
    const root = await mount(<List txs={three} onDelete={onDelete} />);
    rows.drawn = [];
    await root.rerender(
      <List
        txs={[spent(1, "Café", 450), ...three.slice(1)]}
        onDelete={onDelete}
      />,
    );
    expect(rows.drawn).toEqual(["Café"]);
    const restore = vi.fn();
    rows.onDelete.get("Café")?.(restore);
    expect(onDelete).toHaveBeenCalledWith(
      expect.objectContaining({ id: "tx-1", amount: 450 }),
      restore,
    );
    await root.unmount();
  });

  it("renders every row again for another search", async () => {
    const root = await mount(
      <List txs={three} onDelete={onDelete} query="ca" />,
    );
    rows.drawn = [];
    await root.rerender(<List txs={three} onDelete={onDelete} query="caf" />);
    expect(rows.drawn).toHaveLength(3);
    await root.unmount();
  });
});
