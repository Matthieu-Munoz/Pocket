import {
  type CommandInput,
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
import { OverridesSection } from "./overrides-section";

const ui = vi.hoisted(() => ({
  store: null as TestStore | null,
  remove: [] as (() => void)[],
  show: vi.fn(),
}));
vi.mock("./local-data", async (real) => {
  const { commandResult } = await real<typeof import("./local-data")>();
  return {
    useLoadedState: () => ui.store?.state,
    useRun: () => async (command: CommandInput) => {
      if (!ui.store) throw new Error("Missing test store");
      return commandResult(ui.store.run(command));
    },
  };
});
vi.mock("@/ui/system/icon-button", () => ({
  IconButton: (p: { icon: string; onClick: () => void }) => {
    if (p.icon === "delete") ui.remove.push(p.onClick);
    return null;
  },
}));
vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({ show: ui.show }),
}));

const mar = "2027-03" as MonthKey;
const apr = "2027-04" as MonthKey;
function open(displaced: boolean) {
  const store = new TestStore(exampleWorld);
  const accountId = X.accounts.compteCourant;
  const { line } = store.ok({
    type: "instalment.create",
    body: {
      name: "Canapé",
      groupId: X.groups.logement,
      accountId,
      firstMonth: (displaced ? "2027-01" : "2027-02") as MonthKey,
      dueDay: 3,
      total: 60000,
      payments: [10000, 30000, 10000, 10000],
    },
  });
  if (displaced)
    store.put("account", {
      ...store.get("account", accountId),
      monthStart: [{ fromMonth: "2027-02", startDay: 1 }],
    });
  ui.store = store;
  ui.remove = [];
  ui.show.mockClear();
  const input = monthInputFor(store.state, mar);
  const html = renderToStaticMarkup(
    <OverridesSection
      line={line}
      overrides={input.overrides}
      month={mar}
      current={mar}
      rules={input.rules}
    />,
  );
  expect(html).toContain("Mars");
  const [remove] = ui.remove;
  if (!remove) throw new Error("Missing March");
  return {
    remove,
    amount: (month = mar) =>
      plannedAmount(line, month, monthInputFor(store.state, month)),
    change: (month = mar) =>
      store.ok({
        type: "lineOverride.put",
        month,
        lineId: line.id,
        body: { amount: 14236 },
      }),
  };
}

it.each([true, false])(
  "undo preserves newer edits to the same payment (displaced %s)",
  async (displaced) => {
    const editor = open(displaced);
    expect(editor.amount()).toBe(30000);
    editor.remove();
    await vi.waitFor(() => expect(ui.show).toHaveBeenCalledOnce());
    expect(editor.amount()).toBe(10000);
    editor.change();
    expect(editor.amount()).toBe(14236);
    ui.show.mock.calls[0]?.[1].onAction();
    await vi.waitFor(() => expect(ui.show).toHaveBeenCalledTimes(2));
    expect(editor.amount()).toBe(14236);
  },
);

it.each([true, false])(
  "undo restores the payment after another month changes (displaced %s)",
  async (displaced) => {
    const editor = open(displaced);
    editor.remove();
    await vi.waitFor(() => expect(ui.show).toHaveBeenCalledOnce());
    expect(editor.amount()).toBe(10000);
    editor.change(apr);
    ui.show.mock.calls[0]?.[1].onAction();
    await vi.waitFor(() => expect(editor.amount()).toBe(30000));
    expect(editor.amount(apr)).toBe(14236);
  },
);

it("refuses a stale removal without offering Undo", async () => {
  const editor = open(false);
  editor.change();
  editor.remove();
  await vi.waitFor(() => expect(ui.show).toHaveBeenCalledOnce());
  expect(editor.amount()).toBe(14236);
  expect(ui.show.mock.calls[0]?.[1]).toBeUndefined();
});

it("cannot restore a removed payment once that month has closed", async () => {
  const editor = open(true);
  editor.remove();
  await vi.waitFor(() => expect(ui.show).toHaveBeenCalledOnce());
  const store = ui.store;
  if (!store) throw new Error("Missing test store");
  store.at("2027-04-15" as IsoDate);
  for (const month of ["2026-12", "2027-01", "2027-02", mar])
    store.ok({
      type: "month.close",
      month: month as MonthKey,
      body: { leftoverChoice: { kind: "carry" } },
    });
  const before = store.state.records("lineOverride");
  ui.show.mock.calls[0]?.[1].onAction();
  await vi.waitFor(() => expect(ui.show).toHaveBeenCalledTimes(2));
  expect(store.state.records("lineOverride")).toEqual(before);
});
