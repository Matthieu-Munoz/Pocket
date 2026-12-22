import {
  type IsoDate,
  type MonthKey,
  monthInputFor,
  plannedAmount,
} from "@pocket/shared";
import {
  exampleWorld,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { type CommandRunner, localApi, runOrThrow } from "@/local/run";
import { homeData } from "./home-data";
import { useHomeWrites } from "./use-home-writes";

const ui = vi.hoisted(() => ({
  store: null as TestStore | null,
  show: vi.fn(),
}));
const runner: CommandRunner = {
  run: async (command) => {
    if (!ui.store) throw new Error("Missing test store");
    return ui.store.run(command);
  },
};
vi.mock("@/ui/pocket/own-change", () => ({
  useOwnApi: () => localApi(runner),
}));
vi.mock("@/ui/plan/local-data", () => ({
  useStoreWriter: () => ({
    run: runOrThrow.bind(null, runner),
    state: () => ui.store?.state,
  }),
}));
vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({ show: ui.show }),
}));

const today = "2027-02-11" as IsoDate;
const feb = "2027-02" as MonthKey;
const mar = "2027-03" as MonthKey;
let actions: ReturnType<typeof useHomeWrites>;
function Harness({ data }: { data: Parameters<typeof useHomeWrites>[0] }) {
  actions = useHomeWrites(data, { onChanged: vi.fn(), onUnchanged: vi.fn() });
  return null;
}

async function skip(month: MonthKey) {
  const store = new TestStore(exampleWorld, today);
  ui.store = store;
  const accountId = X.accounts.compteCourant;
  const { line } = store.ok({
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
  store.put("account", {
    ...store.get("account", accountId),
    monthStart: [{ fromMonth: feb, startDay: 1 }],
  });
  const data = homeData(store.state, { today });
  if (data.kind !== "month") throw new Error("Expected Home");
  renderToStaticMarkup(<Harness data={data} />);
  ui.show.mockClear();
  const amount = () =>
    plannedAmount(line, month, monthInputFor(store.state, month));
  expect(amount()).toBe(month === mar ? 30000 : 10000);
  await actions.skip({ lineId: line.id, month });
  expect(amount()).toBe(0);
  const undo = ui.show.mock.calls[0]?.[1].onAction;
  if (!undo) throw new Error("Missing Undo");
  return { store, line, amount, undo };
}
it.each([feb, mar])("Home Undo keeps a newer amount for %s", async (month) => {
  const { store, line, amount, undo } = await skip(month);
  store.ok({
    type: "lineOverride.put",
    month,
    lineId: line.id,
    body: { amount: 14236 },
  });
  expect(amount()).toBe(14236);
  const before = store.state.records("lineOverride");
  undo();
  expect(amount()).toBe(14236);
  await vi.waitFor(() => expect(ui.show).toHaveBeenCalledTimes(2));
  expect(store.state.records("lineOverride")).toEqual(before);
});
it.each([feb, mar])(
  "Home Undo restores the original payment for %s",
  async (month) => {
    const { store, line, amount, undo } = await skip(month);
    undo();
    expect(amount()).toBe(month === mar ? 30000 : 10000);
    const row = store
      .all("lineOverride")
      .find((o) => o.lineId === line.id && o.month === month);
    if (month === mar) expect(row?.instalmentIndex).toBe(1);
    else expect(row).toBeUndefined();
  },
);
it("denies Undo after the month closes", async () => {
  const { store, amount, undo } = await skip(mar);
  store.at("2027-04-15" as IsoDate);
  for (const month of ["2026-12", "2027-01", feb, mar])
    store.ok({
      type: "month.close",
      month: month as MonthKey,
      body: { leftoverChoice: { kind: "carry" } },
    });
  const before = store.state.records("lineOverride");
  undo();
  expect(amount()).toBe(0);
  await vi.waitFor(() => expect(ui.show).toHaveBeenCalledTimes(2));
  expect(store.state.records("lineOverride")).toEqual(before);
});
