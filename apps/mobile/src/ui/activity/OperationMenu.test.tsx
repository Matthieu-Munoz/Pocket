// An operation's menu on Android (LG-66, LG-71, LG-79), over the example
// world's store: the shared items, each write with its snackbar and
// _Annuler_, the line and split sheets, and _Supprimer_ left to the row.
import type { Id, LocalState, Transaction } from "@pocket/shared";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { ids } from "@/data/test-fixtures";
import { live, mount } from "@/test/live-render";
import { type WorldStore, worldStore } from "../home/test-store";

type Item = { label: string; danger?: boolean; onPress: () => void };
type Snack = {
  message: string;
  action?: { label: string; onPress: () => void };
};
const seen = vi.hoisted(() => ({
  world: null as WorldStore | null,
  items: [] as Item[],
  menuClose: () => {},
  snacks: [] as Snack[],
  sheet: null as { title: string; dirty?: boolean; cross?: boolean } | null,
  picks: [] as { id: string; name: string }[],
  pick: (_: { id: string; name: string }) => {},
  key: (_: string) => {},
  target: vi.fn(),
  refund: vi.fn(),
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => {
    if (!seen.world) throw new Error("no store");
    return seen.world.controller;
  },
  setLocalSession: () => {},
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: (s: Snack) => seen.snacks.push(s) }),
}));
vi.mock("../system/OverflowMenu", () => ({
  OverflowMenu: (p: { groups: Item[][]; onClose: () => void }) => {
    seen.items = p.groups.flat();
    seen.menuClose = p.onClose;
    return null;
  },
}));
vi.mock("../system/InfoSheet", () => ({
  InfoSheet: (p: {
    title: string;
    cross?: boolean;
    children: (close: (then?: () => void) => void) => ReactNode;
  }) => {
    seen.sheet = p;
    return p.children((then) => then?.());
  },
}));
vi.mock("../system/FormSheet", () => ({
  FormSheet: (p: {
    title: string;
    dirty: boolean;
    onClose: () => void;
    action: (close: () => void) => ReactNode;
    keypad: (inset: number) => ReactNode;
    children: ReactNode;
  }) => {
    seen.sheet = p;
    p.action(p.onClose);
    return (
      <>
        {p.children}
        {p.keypad(0)}
      </>
    );
  },
}));
vi.mock("../objects/AmountEntry", () => ({ AmountEntry: () => null }));
vi.mock("../objects/SheetKeypad", async () => {
  const { useState } = await import("react");
  return {
    useKeypadAmount: () => {
      const [text, press] = useState("");
      return { text, cents: Number(text) * 100, helper: null, press };
    },
    SheetKeypad: (p: { onKey: (k: string) => void }) => {
      seen.key = p.onKey;
      return null;
    },
  };
});
vi.mock("./ActivityChoices", async () => ({
  choicesOf: (lines: { id: string; name: string }[]) =>
    lines.map(({ id, name }) => ({ id, name })),
  Choices: (p: { items: typeof seen.picks; onPick: typeof seen.pick }) => {
    seen.picks = p.items;
    seen.pick = p.onPick;
    return null;
  },
}));
vi.mock("./routes", () => ({
  openTarget: seen.target,
  openRefund: seen.refund,
}));

const { OperationMenu } = await import("./OperationMenu");

const state = () => (seen.world as WorldStore).store.state as LocalState;
const live_ = () =>
  state()
    .all("transaction")
    .filter((t) => !t.deletedAt);
const courses = () =>
  live_().find(
    (t) =>
      t.type === "expense" && t.lineId === ids.lines.courses && t.amount > 200,
  ) as Transaction;
const item = (start: string) => {
  const found = seen.items.find((i) => i.label.startsWith(start));
  if (!found) throw new Error(`no ${start}: ${seen.items.map((i) => i.label)}`);
  return found;
};
/** As the native menu does: it closes, then the item is pressed. */
const press = (start: string) =>
  live(() => {
    const { onPress } = item(start);
    seen.menuClose();
    onPress();
  });
const landed = () => live(() => new Promise((r) => setTimeout(r, 50)));
const open = async (id: Id, hide?: Id) => {
  const onDelete = vi.fn();
  const onClose = vi.fn();
  const root = await mount(
    <OperationMenu
      id={id}
      hide={hide}
      anchor={{}}
      onDelete={onDelete}
      onClose={onClose}
    />,
  );
  return { root, onDelete, onClose };
};

beforeEach(async () => {
  seen.world = await worldStore("2026-12-10" as never);
  seen.items = [];
  seen.snacks = [];
  seen.sheet = null;
  seen.target.mockClear();
  seen.refund.mockClear();
});

it("lists the shared items in order, Supprimer last and left to the row", async () => {
  const { root, onDelete, onClose } = await open(courses().id);
  expect(seen.items.map((i) => i.label)).toEqual([
    "Refaire aujourd’hui",
    "Rembourser",
    "Changer de ligne",
    "Séparer une partie",
    "Voir Courses",
    "Voir Carte titres-restaurant",
    "Supprimer",
  ]);
  expect(seen.items.at(-1)?.danger).toBe(true);
  await press("Supprimer");
  expect(onDelete).toHaveBeenCalledOnce();
  expect(onClose).toHaveBeenCalled();
  await root.unmount();
});

it("on the line's own page, no way back to it", async () => {
  const { root } = await open(courses().id, ids.lines.courses as Id);
  expect(seen.items.some((i) => i.label === "Voir Courses")).toBe(false);
  await root.unmount();
});

it("Refaire aujourd’hui writes a copy, and Annuler takes it back", async () => {
  const before = live_().length;
  const { root } = await open(courses().id);
  await press("Refaire");
  await landed();
  expect(live_()).toHaveLength(before + 1);
  expect(seen.snacks[0]?.message).toMatch(/aujourd’hui$/);
  await live(() => seen.snacks[0]?.action?.onPress());
  await landed();
  expect(live_()).toHaveLength(before);
  await root.unmount();
});

it("Changer de ligne files it, or takes it out of the plan", async () => {
  const tx = courses();
  const { root, onClose } = await open(tx.id);
  await press("Changer");
  expect(seen.sheet?.title).toBe("Changer de ligne");
  expect(onClose).not.toHaveBeenCalled();
  expect(seen.picks.at(-1)?.name).toBe("Hors plan");
  expect(seen.picks.some((p) => p.id === ids.lines.courses)).toBe(false);
  const other = seen.picks[0] as { id: string; name: string };
  await live(() => seen.pick(other));
  await landed();
  expect(state().get("transaction", tx.id)?.lineId).toBe(other.id);
  expect(seen.snacks[0]?.message).toBe(`Dépense rangée dans ${other.name}`);
  await live(() => seen.snacks[0]?.action?.onPress());
  await landed();
  expect(state().get("transaction", tx.id)?.lineId).toBe(ids.lines.courses);
  await root.unmount();
});

it("Séparer une partie asks before it drops a typed amount, then splits", async () => {
  const tx = courses();
  const { root } = await open(tx.id);
  await press("Séparer");
  expect(seen.sheet).toMatchObject({ dirty: false, cross: true });
  // No amount yet: a line does nothing.
  await live(() => seen.pick({ id: "unplanned", name: "Hors plan" }));
  expect(seen.snacks).toHaveLength(0);
  await live(() => seen.key("1"));
  expect(seen.sheet?.dirty).toBe(true);
  await live(() => seen.pick({ id: "unplanned", name: "Hors plan" }));
  await landed();
  expect(state().get("transaction", tx.id)?.amount).toBe(tx.amount - 100);
  expect(seen.snacks[0]?.message).toMatch(/hors plan$/);
  await root.unmount();
});

it("Rembourser and Voir lead away", async () => {
  const tx = courses();
  const first = await open(tx.id);
  await press("Rembourser");
  expect(seen.refund).toHaveBeenCalledWith(tx.id);
  await first.root.unmount();
  const second = await open(tx.id);
  await press("Voir Courses");
  expect(seen.target).toHaveBeenCalledWith({
    kind: "line",
    id: ids.lines.courses,
    month: "2026-12",
  });
  await second.root.unmount();
});

it("left alone, it closes", async () => {
  const { root, onClose } = await open(courses().id);
  await live(() => seen.menuClose());
  expect(onClose).toHaveBeenCalledOnce();
  await root.unmount();
});
