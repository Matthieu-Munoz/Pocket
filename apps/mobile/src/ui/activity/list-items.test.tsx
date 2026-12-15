// A save with Activity open under Add (G-34): every row of the month, with
// its swipe, was rendered again for each change of the store and of the
// snackbar, longer with each row. Only what changed is drawn again.
import type { Transaction } from "@pocket/shared";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapFixture } from "@/data/test-fixtures";
import { mount } from "@/test/live-render";
import type { TransactionRowProps } from "./TransactionRow";

const seen = vi.hoisted(() => ({
  rows: [] as unknown[],
  opened: [] as string[],
}));
type Row = Omit<TransactionRowProps, "onDelete"> & { onDelete: () => void };
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("./SwipeRow", () => ({
  SwipeRow: (p: Row) => {
    seen.rows.push(p);
    return null;
  },
}));
vi.mock("./DayHeader", () => ({
  DayHeader: () => null,
  MonthHeader: () => null,
}));
vi.mock("./routes", () => ({
  openTransaction: (id: string) => seen.opened.push(id),
}));

const { pushDays } = await import("./list-items");
const { groupByDay, rowContext } = await import("./days");

const fixture = bootstrapFixture();
const ctx = () => rowContext(structuredClone(fixture));
const today = "2026-12-10" as Parameters<typeof groupByDay>[1];
const txs = fixture.transactions
  .filter((t) => t.deletedAt === null)
  .slice(0, 6);

function List(p: {
  transactions: Transaction[];
  onDelete: (tx: Transaction) => void;
  query?: string;
}) {
  const items: ReactElement[] = [];
  // As after a change of the store: every object is a new one.
  pushDays(items, [], groupByDay(structuredClone(p.transactions), today), {
    ctx: ctx(),
    delivery: {},
    onDelete: p.onDelete,
    query: p.query,
  });
  return <>{items}</>;
}
const rows = () => seen.rows as Row[];

describe("a month's rows when the store changes", () => {
  beforeEach(() => {
    seen.rows = [];
    seen.opened = [];
  });
  const onDelete = vi.fn();

  it("draws the new row and the changed one, not the others", async () => {
    const [last, ...before] = txs as [Transaction, ...Transaction[]];
    const root = await mount(
      <List transactions={before} onDelete={onDelete} />,
    );
    expect(rows()).toHaveLength(before.length);
    seen.rows = [];
    await root.rerender(<List transactions={txs} onDelete={onDelete} />);
    expect(rows()).toHaveLength(1);
    seen.rows = [];
    const changed = { ...last, amount: 12345 } as Transaction;
    await root.rerender(
      <List transactions={[changed, ...before]} onDelete={onDelete} />,
    );
    expect(rows().map((r) => r.text.amount.cents)).toEqual([
      expect.toSatisfy((c: number) => Math.abs(c) === 12345),
    ]);
    // It deletes and opens the operation as it is now.
    rows()[0]?.onDelete();
    expect(onDelete).toHaveBeenLastCalledWith(changed);
    rows()[0]?.onPress?.();
    expect(seen.opened).toEqual([last.id]);
    await root.unmount();
  });

  it("draws the rows of a search again: their marks change with it", async () => {
    const root = await mount(<List transactions={txs} onDelete={onDelete} />);
    seen.rows = [];
    await root.rerender(
      <List transactions={txs} onDelete={onDelete} query="cou" />,
    );
    expect(rows()).toHaveLength(txs.length);
    expect(rows()[0]?.highlight).toBeDefined();
    await root.unmount();
  });
});
