// A sync never interrupts (Review Focus 2, ledger Y11): Home's move sheet is
// open, an amount typed and a line picked; a pull lands and bumps the store's
// version, so Home rebuilds the sheet's month input (F2-8: `useBundle`, a new
// object on every change). The sheet stays open, the typed amount and the
// picked line stay, and the figures change in place. Two levels: the sheet
// given a new input, and its host on a real store whose version a pulled row
// bumps (`useBundle` as Home has it). And a move runs once (R2): every try of
// one opening sends the same id, the next opening another.
import {
  ApiError,
  type BootstrapResponse,
  type Id,
  type IsoDate,
  type LocalState,
  type MonthInput,
} from "@pocket/shared";
import type { ReactNode } from "react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBundle } from "@/data/local-store";
import { monthInputFor } from "@/data/month-input";
import { enqueueUpsert, type QueueContext } from "@/data/queue";
import { emptyQueue } from "@/data/storage";
import {
  bootstrapFixture,
  date,
  ids,
  month,
  tid,
  upsertBody,
} from "@/data/test-fixtures";
import { applyQueue, type LocalData } from "@/data/view";
import { live, mount } from "@/test/live-render";
import { homeContext } from "../home/home-model";
import { localDataOf } from "../home/local-data";
import { type WorldStore, worldStore } from "../home/test-store";
import type { SheetMove } from "./MoveSheet";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  amount: null as Props | null,
  radios: [] as Props[],
  button: null as Props | null,
  sheets: 0,
  closed: 0,
  world: null as WorldStore | null,
}));

// `useBundle` as the app runs it, on a real store holding the example world.
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("@/data/local-store/device", () => ({
  localController: () => {
    if (!seen.world) throw new Error("no store");
    return seen.world.controller;
  },
  setLocalSession: () => {},
}));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("@expo/ui/jetpack-compose", () => {
  const Pass = ({ children }: { children?: ReactNode }) => children ?? null;
  return {
    AlertDialog: Pass,
    ModalBottomSheet: Pass,
    RNHostView: Pass,
    Text: Pass,
    TextButton: Pass,
  };
});
// The sheet: one instance per opening (a remount would be a new one).
vi.mock("../plan/FormSheet", () => ({
  FormSheet: ({
    children,
    action,
  }: {
    children: ReactNode;
    action?: (close: () => void) => ReactNode;
  }) => {
    useState(() => {
      seen.sheets += 1;
      return null;
    });
    return [children, action?.(() => {})];
  },
  SheetButton: (p: Props) => {
    seen.button = p;
    return null;
  },
}));
vi.mock("../system/AmountField", () => ({
  AmountField: (p: Props) => {
    seen.amount = p;
    return null;
  },
}));
vi.mock("../system/RadioGroup", () => ({
  RadioGroup: (p: Props) => {
    seen.radios.push(p);
    return null;
  },
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "" }));
const nothing = () => null;
vi.mock("../add/PotAvatar", () => ({ PotAvatar: nothing }));
vi.mock("../plan/GroupAvatar", () => ({ GroupAvatar: nothing }));
vi.mock("../plan/FormError", () => ({ FormError: nothing }));
vi.mock("../system/DateField", () => ({ DateField: nothing }));
vi.mock("../system/SelectField", () => ({ SelectField: nothing }));
vi.mock("../system/Icon", () => ({ Icon: nothing }));
vi.mock("../system/PocketHost", () => ({
  PocketHost: ({ children }: { children: ReactNode }) => children,
}));

const { MoveSheet, MoveSheetHost } = await import("./MoveSheet");

const DEC = month("2026-12");
const TODAY = date("2026-12-10");

function context(b: BootstrapResponse): QueueContext {
  let n = 0;
  return {
    serverIds: new Set(b.transactions.map((t) => t.id)),
    newId: () => tid(`a${++n}`),
    now: "2026-12-10T09:00:00.000Z",
  };
}

/** The cache before the pull, and after it (Cadeaux spent 30 € elsewhere). */
function stores(): { before: LocalData; after: LocalData } {
  const b = bootstrapFixture();
  return {
    before: applyQueue(b, emptyQueue()),
    after: applyQueue(
      b,
      enqueueUpsert(
        emptyQueue(),
        tid(1),
        upsertBody({ amount: 3000, lineId: ids.lines.cadeaux }),
        context(b),
      ),
    ),
  };
}

function Sheet({
  data,
  onMove = async () => {},
}: {
  data: LocalData;
  onMove?: (move: SheetMove) => Promise<void>;
}) {
  return (
    <MoveSheet
      input={monthInputFor(data, DEC, TODAY) as MonthInput}
      ctx={homeContext(data, TODAY)}
      target={{ lineId: ids.lines.sorties, amount: 2000 }}
      onClose={() => {
        seen.closed += 1;
      }}
      onMove={onMove}
      onUncertain={() => {}}
    />
  );
}

/** The spending group as last rendered (its rows hold Cadeaux). */
const spending = () => {
  const r = seen.radios.findLast((p) =>
    (p.options as { value: string }[]).some(
      (o) => o.value === ids.lines.cadeaux,
    ),
  );
  if (!r) throw new Error("no spending group");
  return r;
};
/** Types an amount in the sheet's field. */
function typeAmount(cents: number) {
  const onChange = seen.amount?.onChange as
    | ((c: number, e: null) => void)
    | undefined;
  if (!onChange) throw new Error("no amount field");
  onChange(cents, null);
}
const rowOf = (lineId: string) =>
  (spending().options as { value: string; trailing: string }[]).find(
    (o) => o.value === lineId,
  );

beforeEach(() => {
  seen.amount = null;
  seen.radios = [];
  seen.button = null;
  seen.sheets = 0;
  seen.closed = 0;
});

describe("Home's move sheet under a sync (Y11)", () => {
  it("keeps the sheet, the typed amount and the picked line; the figures change in place", async () => {
    const { before, after } = stores();
    const root = await mount(<Sheet data={before} />);
    expect(seen.sheets).toBe(1);
    expect(seen.amount?.value).toBe(2000);

    // 15 € typed, Cadeaux picked.
    await live(() => typeAmount(1500));
    await live(() =>
      (spending().onChange as (id: string) => void)(ids.lines.cadeaux),
    );
    const cadeauxBefore = rowOf(ids.lines.cadeaux)?.trailing;
    expect(cadeauxBefore).toBeDefined();

    // The pull lands: a new input, a new context, same sheet.
    await root.rerender(<Sheet data={after} />);

    expect(seen.sheets).toBe(1);
    expect(seen.closed).toBe(0);
    expect(seen.amount?.value).toBe(1500);
    expect(spending().value).toBe(ids.lines.cadeaux);
    expect(rowOf(ids.lines.cadeaux)?.trailing).not.toBe(cadeauxBefore);
    await root.unmount();
  });
});

/** Home with the move sheet open: its context and the sheet follow the store. */
const buildCtx = (state: LocalState) =>
  homeContext(
    localDataOf(state, TODAY as IsoDate, "2026-12-10T09:00:00.000Z"),
    TODAY as IsoDate,
  );

function Home() {
  const ctx = useBundle(buildCtx);
  return ctx ? (
    <MoveSheetHost
      month={DEC}
      ctx={ctx}
      target={{ lineId: ids.lines.sorties, amount: 2000 }}
      onClose={() => {
        seen.closed += 1;
      }}
      onMove={async () => {}}
      onUncertain={() => {}}
    />
  ) : null;
}

describe("Home's move sheet host under a pull (Y11, F2-8)", () => {
  it("rebuilds the input from the new state and keeps the sheet and what's typed", async () => {
    seen.world = await worldStore(TODAY as IsoDate);
    const { store } = seen.world;
    const root = await mount(<Home />);
    expect(seen.sheets).toBe(1);
    expect(seen.amount?.value).toBe(2000);

    await live(() => typeAmount(1500));
    await live(() =>
      (spending().onChange as (id: string) => void)(ids.lines.cadeaux),
    );
    const cadeauxBefore = rowOf(ids.lines.cadeaux)?.trailing;
    expect(cadeauxBefore).toBeDefined();

    // A row the pull brings: Cadeaux spent 30 € on the other device.
    await live(() =>
      store.run({
        type: "transaction.upsert",
        id: "01939a00-0000-7000-8000-0000000c0201" as Id,
        body: upsertBody({
          date: TODAY,
          lineId: ids.lines.cadeaux,
          amount: 3000,
        }),
      }),
    );

    expect(rowOf(ids.lines.cadeaux)?.trailing).not.toBe(cadeauxBefore);
    expect(seen.sheets).toBe(1);
    expect(seen.closed).toBe(0);
    expect(seen.amount?.value).toBe(1500);
    expect(spending().value).toBe(ids.lines.cadeaux);
    await root.unmount();
  });
});

describe("a move runs once per opened sheet (R2)", () => {
  it("every try of one opening sends the same id, the next opening another", async () => {
    const { before } = stores();
    const sent: SheetMove[] = [];
    let refuse = true;
    const onMove = async (move: SheetMove) => {
      sent.push(move);
      if (refuse) throw new ApiError(400, "invalid", "");
    };
    const press = () => {
      const onPress = seen.button?.onPress as (() => void) | undefined;
      if (!onPress) throw new Error("no button");
      return live(onPress);
    };

    const first = await mount(<Sheet data={before} onMove={onMove} />);
    await live(() =>
      (spending().onChange as (id: string) => void)(ids.lines.cadeaux),
    );
    await press();
    refuse = false;
    await press();
    await first.unmount();
    const second = await mount(<Sheet data={before} onMove={onMove} />);
    await press();
    await second.unmount();

    expect(sent).toHaveLength(3);
    expect(sent[0]).toEqual({
      id: expect.any(String),
      fromLineId: ids.lines.cadeaux,
      amount: 2000,
    });
    expect(sent[1]).toEqual(sent[0]);
    expect(sent[2]?.id).not.toBe(sent[0]?.id);
  });
});
