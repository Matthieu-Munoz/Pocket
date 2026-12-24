// What a finger does on the line editor's parts: − and + held (PL-40), a past
// month's column (AN-43), a payment of the purchase's bar (PL-68), and
// _Terminé_ after a new group's name (AN-45).
import {
  type Cents,
  type InstalmentView,
  type IsoDate,
  type Line,
  type MonthKey,
  monthInputFor,
} from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { type ReactNode, useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Props = Record<string, unknown> & { children?: ReactNode };
const at = vi.hoisted(() => ({
  bases: new Map<string, Record<string, unknown>>(),
  rings: new Map<string, () => void>(),
  views: [] as Record<string, unknown>[],
  name: {} as Record<string, unknown>,
  felt: [] as string[],
  closed: 0,
}));
vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return {
    ...reactNative,
    View: (p: Props) => {
      at.views.push(p);
      return p.children ?? null;
    },
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
const nothing = () => null;
const pass = ({ children }: Props) => children;
vi.mock("../system/BottomBar", () => ({ BottomBar: pass }));
vi.mock("../system/Button", () => ({ Button: nothing }));
vi.mock("../system/haptics", () => ({
  haptic: (kind: string) => at.felt.push(kind),
}));
vi.mock("../system/Icon", () => ({ Icon: nothing }));
vi.mock("../system/PressBase", () => ({
  PressBase: (p: Props) => {
    at.bases.set(p.accessibilityLabel as string, p);
    return null;
  },
}));
vi.mock("../system/RingPressable", () => ({
  RingPressable: (p: Props) => {
    at.rings.set(p.accessibilityLabel as string, p.onPress as () => void);
    return p.children;
  },
}));
vi.mock("../system/EntryAmountField", () => ({
  EntryAmountField: (p: { beside: ReactNode }) => p.beside,
}));
vi.mock("../system/SelectField", () => ({ SelectField: nothing }));
vi.mock("../system/Chevron", () => ({ Chevron: nothing }));
vi.mock("./FieldAnchor", () => ({ FieldAnchor: pass }));
vi.mock("../pocket/GroupAvatar", () => ({ GroupAvatar: nothing }));
vi.mock("../system/CrossFade", () => ({ CrossFade: pass }));
vi.mock("../system/Reveal", () => ({ Reveal: nothing }));
vi.mock("../system/FormError", () => ({ FormError: nothing }));
vi.mock("../system/FocusRing", () => ({
  FocusRing: nothing,
  useKeyboardFocus: () => ({ focused: false, focusProps: {} }),
}));
vi.mock("../system/Pressable", () => ({ Pressable: nothing }));
vi.mock("./IconGrid", () => ({ IconGrid: nothing }));
vi.mock("./PickFill", () => ({ PickFill: nothing }));
vi.mock("./useOnline", () => ({ writeErrorMessage: String }));
vi.mock("../system/TextField", () => ({
  TextField: (p: Props) => {
    at.name = p;
    return null;
  },
}));
vi.mock("../system/FormSheet", () => ({
  SheetButton: nothing,
  FormSheet: (p: Props & { action: (close: () => void) => ReactNode }) => (
    <>
      {p.children}
      {p.action(() => {
        at.closed += 1;
      })}
    </>
  ),
}));
vi.mock("./board-data", async () => {
  const { formatMoney } = await import("@pocket/shared");
  return {
    euros: (cents: Cents) => formatMoney(cents),
    monthLabel: (m: string) => m,
    // As the real one from 100 to 500 €.
    stepAmount: (cents: number, dir: number) => cents + 500 * dir,
  };
});

const { EditorAmount, LineMeaning } = await import("./PlanEditorParts");
const { InstalmentProgress } = await import("./InstalmentProgress");
const { GroupEditorSheet } = await import("./GroupEditorSheet");
const { EDITOR_COPY } = await import("./copy");
const { STEP_EVERY_MS } = await import("./held-steps");

beforeEach(() => {
  at.bases.clear();
  at.rings.clear();
  at.views = [];
  at.felt = [];
  at.closed = 0;
});
afterEach(() => vi.useRealTimers());

let amount: Cents | null = null;
function Amount({ from }: { from: Cents }) {
  const [value, setValue] = useState<Cents | null>(from);
  amount = value;
  return (
    <EditorAmount steps value={value} onChange={setValue} disabled={false} />
  );
}
const hold = (label: string) =>
  live(() => {
    const press = at.bases.get(label)?.onLongPress as undefined | (() => void);
    if (!press) throw new Error(`nothing to hold on ${label}`);
    press();
  });
const beat = async (n: number) => {
  for (let i = 0; i < n; i++)
    await live(() => vi.advanceTimersByTime(STEP_EVERY_MS));
};

it("− and + held go on until the finger lifts, or is taken by a scroll", async () => {
  vi.useFakeTimers();
  for (const end of ["onTouchEnd", "onTouchCancel"]) {
    const root = await mount(<Amount from={20000 as Cents} />);
    await hold(EDITOR_COPY.more);
    expect(amount).toBe(20500);
    await beat(3);
    expect(amount).toBe(22000);
    expect(at.felt.slice(-4)).toEqual(Array(4).fill("segmentTick"));
    // Both buttons draw one: the last is +'s.
    const around = at.views.findLast((v) => typeof v[end] === "function");
    const lift = around?.[end] as undefined | (() => void);
    await live(() => lift?.());
    await beat(3);
    expect(amount).toBe(22000);
    await root.unmount();
  }
});

it("a hold stops at the last amount there is", async () => {
  vi.useFakeTimers();
  const root = await mount(<Amount from={1500 as Cents} />);
  await hold(EDITOR_COPY.less);
  await beat(6);
  expect(amount).toBe(500);
  await root.unmount();
});

it("a past month's column opens its operations; what is planned opens nothing", async () => {
  const input = monthInputFor(stateFromWorld(W), "2026-12" as MonthKey);
  const line = input.lines.find((l) => l.name === "Sorties") as Line;
  const opened: MonthKey[] = [];
  const meaning = (onMonth?: (m: MonthKey) => void) => (
    <LineMeaning
      input={input}
      line={line}
      today={"2026-12-10" as IsoDate}
      amount={line.amount}
      planned={line.amount}
      carried={0}
      only={false}
      onSet={() => {}}
      onMonth={onMonth}
      disabled={false}
    />
  );
  const root = await mount(meaning((m) => opened.push(m)));
  const labels = [...at.rings.keys()];
  expect(labels.length).toBeGreaterThan(0);
  expect(labels.some((l) => l.startsWith(EDITOR_COPY.planned))).toBe(false);
  await live(() => at.rings.get(labels.at(-1) as string)?.());
  expect(opened).toEqual(["2026-11"]);
  await root.unmount();
  // A new line has no operations: one figure for TalkBack, as before.
  at.rings.clear();
  const still = await mount(meaning());
  expect(at.rings.size).toBe(0);
  await still.unmount();
});

it("a payment of the bar opens its month", async () => {
  const view = {
    title: "Ordinateur : 1 paiement sur 2",
    bar: {
      kind: "segments",
      segments: [
        { month: "2026-11", amount: 30000, state: "paid", due: false },
        { month: "2026-12", amount: 30000, state: "toPay", due: true },
      ],
    },
    paid: "Déjà payé 300,00 €",
    toPay: "Reste à payer 300 €",
    last: "Dernier paiement en décembre",
    finished: false,
    spoken: "Ordinateur, 1 paiement sur 2.",
  } as unknown as InstalmentView;
  const opened: MonthKey[] = [];
  const root = await mount(
    <InstalmentProgress
      view={view}
      accent="accent"
      current={"2026-12" as MonthKey}
      onPayment={(m) => opened.push(m)}
    />,
  );
  expect([...at.rings.keys()]).toEqual([
    "Novembre, 300 euros",
    "Décembre, 300 euros prévus",
  ]);
  await live(() => at.rings.get("Décembre, 300 euros prévus")?.());
  expect(opened).toEqual(["2026-12"]);
  // The purchase is still said whole.
  expect(at.views.some((v) => v.accessibilityLabel === view.spoken)).toBe(true);
  await root.unmount();
});

it("_Terminé_ after a new group's name saves it; on a blank one it only closes the keyboard", async () => {
  const saved: string[] = [];
  const sheet = (isNew: boolean) => (
    <GroupEditorSheet
      isNew={isNew}
      initial={{ name: "", icon: "cottage", color: "ciel" }}
      others={[]}
      onClose={() => {}}
      onSave={({ name }) => void saved.push(name)}
    />
  );
  const submit = () => live(() => (at.name.onSubmit as () => void)?.());
  const root = await mount(sheet(true));
  await submit();
  expect(saved).toEqual([]);
  expect(at.felt).toEqual([]);
  await live(() => (at.name.onChangeText as (t: string) => void)("Vacances"));
  await submit();
  expect(saved).toEqual(["Vacances"]);
  expect(at.closed).toBe(1);
  await root.unmount();
  const other = await mount(sheet(false));
  expect(at.name.onSubmit).toBeUndefined();
  await other.unmount();
});
