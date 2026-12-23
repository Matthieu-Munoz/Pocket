// _Valider_'s sheet: the date and the account stay shown once they have been.
import {
  ApiError,
  accountsBundle,
  archiveChoice,
  CONFLICT_MESSAGES,
  exportDataFrom,
  homeObjects,
  type IsoDate,
  type MonthKey,
  SCHEMA_MESSAGES,
  slipsView,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { emptyStore, worldStore } from "../home/test-store";
import type { ValidateResult } from "./ValidateSheet";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  date: null as Props | null,
  folded: false,
  expand: () => {},
  confirmation: {} as Props,
  error: {} as Props,
  felt: [] as string[],
}));
vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return reactNative;
});
vi.mock("../add/PotAvatar", () => ({ PotAvatar: () => null }));
vi.mock("../system/haptics", () => ({
  haptic: (kind: string) => seen.felt.push(kind),
}));
vi.mock("../system/FormError", () => ({
  FormError: (p: Props) => {
    seen.error = p;
    return null;
  },
}));
vi.mock("../system/FormSheet", () => ({
  FormSheet: (p: {
    children: ReactNode;
    action: (close: () => void) => ReactNode;
  }) => (
    <>
      {p.children}
      {p.action(() => {})}
    </>
  ),
  SheetButton: (p: Props) => {
    seen.confirmation = p;
    return null;
  },
}));
vi.mock("../objects/SheetKeypad", () => ({
  SheetKeypad: () => null,
  useKeypadAmount: (cents: number) => ({ text: "", cents, helper: null }),
}));
vi.mock("../plan/useOnline", () => ({
  writeErrorMessage: (e: Error) => e.message,
}));
vi.mock("../objects/AmountEntry", () => ({ AmountEntry: () => null }));
vi.mock("../system/DateField", () => ({
  DateField: (p: Props) => {
    seen.date = p;
    return null;
  },
}));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/RingPressable", () => ({
  RingPressable: (p: { onPress: () => void }) => {
    seen.expand = p.onPress;
    seen.folded = true;
    return null;
  },
}));
vi.mock("../system/SelectField", () => ({ SelectField: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { ValidateSheet } = await import("./ValidateSheet");
const { homeContext, upcomingRowFor } = await import("../home/home-model");
const { localDataOf } = await import("../home/local-data");
const { homeBundle } = await import("@pocket/shared");

it("a date back in the bill's own month leaves the two fields shown", async () => {
  const today = "2026-12-10" as IsoDate;
  const { store } = await worldStore(today);
  const data = localDataOf(store.state, today, `${today}T10:00:00.000Z`);
  const ctx = homeContext(data, today);
  const home = homeBundle(store.state, { today });
  if (home.kind !== "month") throw new Error("no month");
  const item = home.summary.due.find((d) => d.dueDate === today);
  const row = item && upcomingRowFor(item, ctx);
  if (!row) throw new Error("nothing due today");
  const root = await mount(
    <ValidateSheet
      row={row}
      ctx={ctx}
      accounts={data.accounts}
      pots={new Map() as never}
      onClose={() => {}}
      onValidate={async () => {}}
    />,
  );
  expect(seen.folded).toBe(true);
  expect(seen.date).toBeNull();
  await root.unmount();

  // A bill of November's, dated today: the fields are there from the start.
  const root2 = await mount(
    <ValidateSheet
      row={{ ...row, item: { ...row.item, month: "2026-11" as never } }}
      ctx={ctx}
      accounts={data.accounts}
      pots={new Map() as never}
      onClose={() => {}}
      onValidate={async () => {}}
    />,
  );
  const shown = () => seen.date as Props;
  expect(shown().supportingText).toBe("Compte pour novembre");
  seen.folded = false;
  await live(() => (shown().onChange as (d: string) => void)("2026-11-20"));
  expect(shown()).toMatchObject({
    value: "2026-11-20",
    supportingText: undefined,
  });
  expect(seen.folded).toBe(false);
  await root2.unmount();
});

async function decemberDeposit() {
  const today = "2027-01-06" as IsoDate;
  const month = "2026-12" as MonthKey;
  const lineId = X.lines.epargneGenerale;
  const { store } = await emptyStore(today);
  const transactions = W.transactions.filter(
    (t) => t.id !== X.transactions.virementEpargneGenerale,
  );
  await store.run({
    type: "legacy.import",
    body: exportDataFrom(stateFromWorld({ ...W, transactions })),
  });
  const read = () =>
    homeContext(
      localDataOf(store.state, today, `${today}T10:00:00.000Z`),
      today,
    );
  const home = homeBundle(store.state, { today });
  if (home.kind !== "month") throw new Error("missing January");
  const item = home.summary.due.find(
    (d) => d.lineId === lineId && d.month === month,
  );
  expect(item).toMatchObject({
    month,
    status: "due",
    kind: "savings",
    planned: 10000,
  });
  const row = item && upcomingRowFor(item, read());
  if (!row) throw new Error("missing deposit");
  const sheet = (validate: (result: ValidateResult) => Promise<void>) => {
    const ctx = read();
    return (
      <ValidateSheet
        row={row}
        ctx={ctx}
        accounts={ctx.accounts}
        pots={new Map()}
        onClose={() => {}}
        onValidate={validate}
      />
    );
  };
  return { today, month, lineId, store, row, sheet };
}
it.each(["pot", "account"] as const)(
  "keeps December's savings pending when its %s is archived in January",
  async (kind) => {
    const { today, month, lineId, store, row, sheet } = await decemberDeposit();
    const archive = archiveChoice(
      accountsBundle(store.state, { today }),
      kind,
      kind === "pot" ? X.pots.epargneGenerale : X.accounts.livretA,
    );
    if (!archive) throw new Error("archive unavailable");
    const validate = vi.fn(async () => {});
    const root = await mount(sheet(validate));
    expect(seen.confirmation.disabled).toBeFalsy();
    await store.run(archive.save);
    const archived = homeBundle(store.state, { today });
    if (archived.kind !== "month") throw new Error("Missing January");
    const { slips } = homeObjects(
      store.state,
      archived,
      archived.summary.figures.forecast,
    );
    const slip = slipsView({
      ...slips,
      sync: null,
      mouse: false,
      tipsSeen: [],
      later: [],
    }).all.find((s) => s.id === `due:${lineId}:${month}`);
    expect(slip?.action).toEqual({
      kind: "validate",
      lineId,
      month,
      amount: 10000,
    });
    expect(slip?.more?.choices).toContainEqual({
      kind: "skip",
      label: "Pas ce mois-ci",
    });
    const body = {
      month,
      lineId,
      date: row.item.dueDate,
      amount: row.item.planned,
      accountId: X.accounts.compteCourant,
    };
    const before = store.state.all("transaction");
    await expect(
      store.run({ type: "due.validate", body }),
    ).resolves.toMatchObject({
      error: "invalid",
      message: SCHEMA_MESSAGES.archivedDestination,
    });
    expect(store.state.all("transaction")).toEqual(before);
    await root.rerender(sheet(validate));
    expect(seen.error.message).toBe(SCHEMA_MESSAGES.archivedDestination);
    expect(seen.error.onRetry).toBeUndefined();
    expect(seen.confirmation.disabled).toBe(true);
    await live(() => (seen.confirmation.onPress as () => void)());
    expect(validate).not.toHaveBeenCalled();
    await store.run(archive.undo);
    await root.rerender(sheet(validate));
    expect(seen.error.message).toBeNull();
    expect(seen.confirmation.disabled).toBeFalsy();
    await live(() => (seen.confirmation.onPress as () => void)());
    expect(validate).toHaveBeenCalledExactlyOnceWith({
      amount: 10000,
      date: "2026-12-05",
      accountId: X.accounts.compteCourant,
    });
    await root.unmount();

    // On the archived destination the other choice remains explicit.
    await store.run(archive.save);
    expect(store.state.all("transaction")).toEqual(before);
    await store.run({ type: "due.skip", body: { lineId, month } });
    expect(store.state.all("lineOverride")).toContainEqual(
      expect.objectContaining({ lineId, month, amount: 0 }),
    );
    expect(store.state.all("transaction")).toEqual(before);
  },
);

it.each(["paid", "skipped", "archive"] as const)(
  "rechecks the open December deposit after a concurrent change (%s)",
  async (change) => {
    const { today, month, lineId, store, row, sheet } = await decemberDeposit();
    const body = {
      month,
      lineId,
      amount: row.item.planned,
      date: row.item.dueDate,
      accountId: X.accounts.compteCourant,
    };
    const confirm = vi.fn(async (r: ValidateResult) => {
      const result = await store.run({
        type: "due.validate",
        body: { month, lineId, ...r },
      });
      if ("error" in result)
        throw new ApiError(400, result.error, result.message);
    });
    const root = await mount(sheet(confirm));
    const press = () =>
      live(async () => {
        (seen.confirmation.onPress as () => void)();
        await confirm.mock.results.at(-1)?.value.catch(() => {});
      });
    const transfers = () =>
      store.state
        .all("transaction")
        .filter((t) => t.lineId === lineId && t.countsFor === month);
    expect(seen.confirmation.disabled).toBeFalsy();
    if (change === "archive") {
      const archive = archiveChoice(
        accountsBundle(store.state, { today }),
        "pot",
        X.pots.epargneGenerale,
      );
      if (!archive) throw new Error("Missing pot");
      await store.run(archive.save);
      // The local command sees the archive before React receives the new snapshot.
      await press();
      await root.rerender(sheet(confirm));
      expect(seen.error.message).toBe(SCHEMA_MESSAGES.archivedDestination);
      expect(transfers()).toHaveLength(0);
      await store.run(archive.undo);
      await root.rerender(sheet(confirm));
      expect(seen.error.message).toBeNull();
      expect(seen.confirmation.disabled).toBeFalsy();
      await press();
      expect(transfers()).toHaveLength(1);
    } else {
      if (change === "paid") await store.run({ type: "due.validate", body });
      else await store.run({ type: "due.skip", body: { lineId, month } });
      await root.rerender(sheet(confirm));
      await press();
      expect(transfers()).toHaveLength(change === "paid" ? 1 : 0);
      expect(confirm).not.toHaveBeenCalled();
      expect(seen.confirmation.disabled).toBe(true);
      expect(seen.error.message).toBe(
        change === "paid"
          ? CONFLICT_MESSAGES.automaticEntryExists
          : CONFLICT_MESSAGES.changedDue,
      );
      expect(seen.error.onRetry).toBeUndefined();
    }
    await root.unmount();
  },
);

it("ignores a delayed archive refusal after restoration without losing the draft date", async () => {
  const { store, today, sheet } = await decemberDeposit();
  const archive = archiveChoice(
    accountsBundle(store.state, { today }),
    "pot",
    X.pots.epargneGenerale,
  );
  if (!archive) throw new Error("Missing pot");
  const reply = Promise.withResolvers<void>();
  const confirm = vi.fn(() => reply.promise);
  const root = await mount(sheet(confirm));
  await live(() => seen.expand());
  const changeDate = seen.date?.onChange;
  if (typeof changeDate !== "function") throw new Error("Missing date field");
  await live(() => changeDate("2026-12-10"));
  await live(() => (seen.confirmation.onPress as () => void)());
  await store.run(archive.save);
  await root.rerender(sheet(confirm));
  await store.run(archive.undo);
  await root.rerender(sheet(confirm));
  await live(() =>
    reply.reject(
      new ApiError(400, "invalid", SCHEMA_MESSAGES.archivedDestination),
    ),
  );
  expect(seen.error.message).toBeNull();
  expect(seen.date?.value).toBe("2026-12-10");
  expect(seen.confirmation.disabled).toBeFalsy();
  await root.unmount();
});

it("a refused save is felt as well as read; a saved one is its caller's", async () => {
  const { sheet } = await decemberDeposit();
  seen.felt = [];
  const refused = await mount(
    sheet(async () => {
      throw new Error("Hors ligne");
    }),
  );
  await live(() => (seen.confirmation.onPress as () => void)());
  expect(seen.error.message).toBe("Hors ligne");
  expect(seen.felt).toEqual(["reject"]);
  await refused.unmount();

  const saved = await mount(sheet(async () => {}));
  await live(() => (seen.confirmation.onPress as () => void)());
  expect(seen.felt).toEqual(["reject"]);
  await saved.unmount();
});
