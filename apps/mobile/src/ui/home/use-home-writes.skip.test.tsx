import {
  exportDataFrom,
  type IsoDate,
  type MonthKey,
  monthInputFor,
  plannedAmount,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { localDataOf } from "./local-data";
import { emptyStore, type WorldStore, worldStore } from "./test-store";
import { useHomeWrites } from "./use-home-writes";
import { writes } from "./writes";

const ui = vi.hoisted(() => ({
  world: null as WorldStore | null,
  show: vi.fn(),
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => ui.world?.controller,
}));
vi.mock("@/data/local-store", () => ({ refreshLocal: vi.fn() }));
vi.mock("@/data/today", () => ({ deviceToday: () => "2027-02-11" }));
vi.mock("../plan/pocket-store", () => ({ localApi: {} }));
vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: ui.show }),
}));

const today = "2027-02-11" as IsoDate;
const feb = "2027-02" as MonthKey;
const mar = "2027-03" as MonthKey;

let actions: ReturnType<typeof useHomeWrites>;
function Harness({ data }: { data: Parameters<typeof useHomeWrites>[0] }) {
  actions = useHomeWrites(data);
  return null;
}

// The first debit falls on 3 February. After the merged calendar starts
// on the 1st, the exceptional second payment moves from February to March.
async function skip(month: MonthKey) {
  const creator = await worldStore(today);
  ui.world = creator;
  const accountId = X.accounts.compteCourant;
  const {
    result: { line },
  } = await writes.run({
    type: "instalment.create",
    body: {
      name: "Canapé",
      groupId: X.groups.logement,
      accountId,
      firstMonth: "2027-01" as MonthKey,
      dueDay: 3,
      total: 60000,
      payments: [10000, 30000, 10000, 10000],
    },
  });
  const body = exportDataFrom(creator.store.state);
  const account = body.accounts.find((a) => a.id === accountId);
  if (!account) throw new Error("Missing account");
  account.monthStart = [{ fromMonth: feb, startDay: 1 }];
  const world = await emptyStore(today);
  ui.world = world;
  await world.store.run({ type: "legacy.import", body });
  const data = localDataOf(world.store.state, today, new Date().toISOString());
  renderToStaticMarkup(<Harness data={data} />);
  ui.show.mockClear();
  const amount = () =>
    plannedAmount(line, month, monthInputFor(world.store.state, month));
  expect(amount()).toBe(month === mar ? 30000 : 10000);
  await actions.skip(line.id, month);
  expect(amount()).toBe(0);
  const undo = ui.show.mock.calls[0]?.[0].action.onPress;
  if (!undo) throw new Error("Missing Undo");
  return { amount, undo, world, line };
}
it.each([feb, mar])("Home Undo keeps a newer amount for %s", async (month) => {
  const { world, line, amount, undo } = await skip(month);
  await writes.run({
    type: "lineOverride.put",
    month,
    lineId: line.id,
    body: { amount: 14236 },
  });
  expect(amount()).toBe(14236);
  await refused(world, undo);
  expect(amount()).toBe(14236);
});
it("denies Undo after the month closes", async () => {
  const { world, amount, undo } = await skip(mar);
  world.setToday("2027-04-15" as IsoDate);
  // The close arrives from another writer while the snackbar remains open.
  for (const month of ["2026-12", "2027-01", feb, mar]) {
    const outcome = await world.store.run({
      type: "month.close",
      month: month as MonthKey,
      body: { leftoverChoice: { kind: "carry" } },
    });
    expect(outcome).not.toHaveProperty("error");
  }
  await refused(world, undo);
  expect(amount()).toBe(0);
});

async function refused(world: WorldStore, undo: () => void) {
  const before = world.store.state.records("lineOverride");
  const spy = vi.spyOn(writes, "undoSkip");
  try {
    undo();
    await Promise.allSettled([spy.mock.results[0]?.value]);
    expect(spy).toHaveBeenCalledOnce();
    expect(world.store.state.records("lineOverride")).toEqual(before);
    expect(ui.show).toHaveBeenCalledTimes(2);
  } finally {
    spy.mockRestore();
  }
}
it.each([feb, mar])(
  "Home Undo restores the original payment for %s",
  async (month) => {
    const { world, line, amount, undo } = await skip(month);
    undo();
    await vi.waitFor(() =>
      expect(amount()).toBe(month === mar ? 30000 : 10000),
    );
    const row = world.store.state
      .all("lineOverride")
      .find((o) => o.lineId === line.id && o.month === month);
    if (month === mar) expect(row?.instalmentIndex).toBe(1);
    else expect(row).toBeUndefined();
  },
);
