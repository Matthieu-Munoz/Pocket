// _Ajouter au plan_, from _Tester un achat_: the snackbar names the month the
// line was saved for, not the one the form opened on.
import {
  type Cents,
  dueDate,
  exportDataFrom,
  type IsoDate,
  type MonthKey,
  monthInputFor,
  plannedAmount,
  planPocket,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import type { ReactElement, ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { changeDiscovery, readDiscovery } from "../discover/device-record";
import { emptyStore, type WorldStore, worldStore } from "../home/test-store";
import { sharedMonth } from "../shared-month";
import type { LineForm } from "./line-form";
import { localApi } from "./pocket-store";

type Props = Record<string, unknown>;
const at = vi.hoisted(() => ({
  world: null as WorldStore | null,
  fields: {} as Props,
  save: {} as Props,
  said: [] as string[],
  remove: [] as (() => void)[],
  undo: undefined as (() => void) | undefined,
  back: vi.fn(),
  onBack: () => {},
  prompt: vi.fn(),
  haptic: vi.fn(),
  went: [] as unknown[],
  menu: [] as { items: { label: string; onPress: () => void }[] }[],
  menus: null as null | (() => void),
  sheet: null as Props | null,
  rings: new Map<string, Props>(),
  amount: {} as Props,
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
vi.mock("expo-router", () => ({
  router: {
    push: (to: unknown) => at.went.push(to),
    replace: (to: unknown) => at.went.push(to),
    back: at.back,
    canGoBack: () => true,
  },
  useIsFocused: () => true,
  usePreventRemove: () => () => {},
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => at.world?.controller,
  setLocalSession: () => {},
}));
vi.mock("@/data/today", async (real) => ({
  ...(await real<typeof import("@/data/today")>()),
  deviceToday: () => "2026-12-10",
}));
const nothing = () => null;
// A refused save reveals the first field once the options are drawn.
vi.stubGlobal("requestAnimationFrame", (run: () => void) => setTimeout(run, 0));
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("../pocket/EmptyState", () => ({ EmptyState: nothing }));
vi.mock("../system/BottomBar", () => ({
  BottomBar: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../system/Button", () => ({
  Button: (p: Props) => {
    at.save = p;
    return null;
  },
}));
vi.mock("../system/haptics", () => ({ haptic: at.haptic }));
vi.mock("../system/IconButton", () => ({
  IconButton: (p: Props) => {
    if (p.icon === "delete" && !p.disabled)
      at.remove.push(p.onPress as () => void);
    if (p.icon === "more_vert") at.menus = p.onPress as () => void;
    return null;
  },
}));
vi.mock("../system/FieldFrame", () => ({
  InlineFields: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../system/SegmentedButtons", () => ({ SegmentedButtons: nothing }));
vi.mock("./PlanEditorParts", () => ({
  EditorAmount: (p: Props) => {
    at.amount = p;
    return null;
  },
  DayPicker: nothing,
  MoreOptions: nothing,
  LineMeaning: nothing,
  EditorTray: (p: Props) => {
    at.save = p;
    return null;
  },
}));
vi.mock("../system/Screen", () => {
  const Pass = (p: { children?: ReactNode }) => p.children;
  return {
    Screen: (p: {
      onBack: () => void;
      actions?: ReactNode;
      children: ReactNode;
    }) => {
      at.onBack = p.onBack;
      return (
        <>
          {p.actions}
          {p.children}
        </>
      );
    },
    ScreenScrollView: Pass,
  };
});
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({
    show: (s: { message: string; action?: { onPress: () => void } }) => {
      at.said.push(s.message);
      at.undo = s.action?.onPress;
    },
  }),
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./FieldAnchor", () => ({
  FieldAnchor: nothing,
  FieldAnchors: (p: { children: ReactNode }) => p.children,
  useFieldAnchors: () => ({ reveal() {}, onScrollY() {} }),
}));
vi.mock("../system/FormError", () => ({ FormError: nothing }));
vi.mock("./InstalmentProgress", () => ({ InstalmentProgress: nothing }));
vi.mock("./LineFields", () => ({
  LineFields: (p: Props) => {
    at.fields = p;
    at.remove = [];
    return null;
  },
}));
vi.mock("../system/OverflowMenu", () => ({
  BAR_MENU_ANCHOR: {},
  OverflowMenu: (p: { groups: typeof at.menu }) => {
    at.menu = p.groups;
    return null;
  },
}));
vi.mock("../system/RingPressable", () => ({
  RingPressable: (p: Props) => {
    at.rings.set(p.accessibilityLabel as string, p);
    return null;
  },
}));
vi.mock("./OverrideSheet", () => ({
  OverrideSheet: (p: Props) => {
    at.sheet = p;
    return null;
  },
}));
vi.mock("../system/ConfirmDialog", () => ({
  ConfirmDialog: nothing,
  DiscardDialog: (p: { onDiscard: () => void }) => {
    at.prompt(p.onDiscard);
    return null;
  },
}));
vi.mock("../pocket/MoveSheet", () => ({ MoveSheetHost: nothing }));
vi.mock("./useOnline", () => ({ writeErrorMessage: String }));

const { LineEditorScreen } = await import("./LineEditorScreen");
const { openPrefilled } = await import("./purchase-prefill");

it("names the month chosen in the form", async () => {
  at.haptic.mockClear();
  at.world = await worldStore("2026-12-10" as IsoDate);
  openPrefilled({
    kind: "once",
    amount: 55000,
    month: "2026-12" as MonthKey,
    accountId: null,
  });
  const root = await mount(<LineEditorScreen id="new" />);
  const groups = at.fields.groups as { id: string }[];
  await live(() =>
    (at.fields.update as (patch: Partial<LineForm>) => void)({
      name: "Vélo",
      groupId: groups[0]?.id,
      onceMonth: "2027-01" as MonthKey,
    }),
  );
  await live(() => (at.save.onSave as () => void)());
  // The save is async: wait for what it says, not a fixed time (a loaded
  // machine took longer than 40 ms).
  await live(() => vi.waitFor(() => expect(at.said).not.toEqual([])));
  expect(at.said).toEqual(["Ajouté au plan de janvier"]);
  expect(at.haptic.mock.calls).toEqual([["confirm"]]);
  await root.unmount();
});

it("both ways in make a purchase with no date, once, in its month", async () => {
  at.world = await worldStore("2026-12-10" as IsoDate);
  const month = "2027-01" as MonthKey;
  const formNow = () => at.fields.form as LineForm;
  openPrefilled({ kind: "once", amount: 55000, month, accountId: null });
  let root = await mount(<LineEditorScreen id="new" />);
  expect(formNow()).toMatchObject({ undated: true, groupId: "", name: "" });
  await root.unmount();

  sharedMonth.set(month);
  root = await mount(<LineEditorScreen id="new" kind="undated" />);
  expect(formNow()).toMatchObject({
    undated: true,
    frequency: "once",
    onceMonth: month,
  });
  await root.unmount();
  sharedMonth.set(null);
});

// Seen on the emulator, 23 December: a new expense without a name opened
// _Plus d’options_, though its name stands above them.
it("a refused save opens the options only for a field that is inside", async () => {
  const world = await worldStore("2026-12-10" as IsoDate);
  at.world = world;
  const opensFor = async (id: string, patch: Partial<LineForm>) => {
    const root = await mount(<LineEditorScreen id={id} />);
    await live(() =>
      (at.fields.update as (p: Partial<LineForm>) => void)(patch),
    );
    await live(() => (at.save.onSave as () => void)());
    const errors = Object.keys(at.fields.errors as object);
    const open = at.fields.moreOpen;
    await root.unmount();
    return { errors, open };
  };
  const line = world.store.state
    .all("line")
    .find((l) => l.name === "Carburant");
  if (!line) throw new Error("Missing Carburant");
  const amount = 5000 as Cents;
  const added = await opensFor("new", { amount, name: "", groupId: "" });
  expect(added.errors).toEqual(expect.arrayContaining(["name", "groupId"]));
  expect(added.open).toBe(false);
  // A line already there has its name inside.
  const renamed = await opensFor(line.id, { name: "" });
  expect(renamed).toEqual({ errors: ["name"], open: true });
  // A saving's group is inside, an expense's above.
  const saved = await opensFor("new", {
    amount,
    kind: "savings",
    name: "Vélo",
    groupId: "",
  });
  expect(saved.errors).toContain("groupId");
  expect(saved.open).toBe(true);
  // The end is inside on every form.
  const ended = await opensFor("new", {
    amount,
    name: "Vélo",
    groupId: line.groupId,
    endMonth: "2020-01" as MonthKey,
  });
  expect(ended.errors).toContain("endMonth");
  expect(ended.open).toBe(true);
});

it("previews a monthly change, cancels and then saves the selected month exactly once", async () => {
  const world = await worldStore("2026-12-10" as IsoDate);
  at.world = world;
  const line = world.store.state
    .all("line")
    .find((l) => l.name === "Carburant");
  if (!line) throw new Error("Missing Carburant");
  const dec = "2026-12" as MonthKey;
  const margin = () => planPocket(monthInputFor(world.store.state, dec)).margin;
  const before = margin();
  const root = await mount(<LineEditorScreen id={line.id} />);
  const change = () =>
    live(() =>
      (at.fields.update as (p: Partial<LineForm>) => void)({
        amount: (line.amount - 500) as Cents,
      }),
    );
  await change();
  expect(at.save.margin).toBe(before + 500);
  await live(() => (at.save.onCancel as () => void)());
  expect((at.fields.form as LineForm).amount).toBe(line.amount);
  await change();
  const scope = at.save.scope as ReactElement<{
    value: string;
    onChange: (v: string) => void;
  }>;
  expect(scope.props.value).toBe("all");
  await live(() => scope.props.onChange("month"));
  expect(margin()).toBe(before);
  const submit = at.save.onSave as () => void;
  await live(() => {
    submit();
    submit();
  });
  await live(() => vi.waitFor(() => expect(margin()).not.toBe(before)));
  await live(() => new Promise((r) => setTimeout(r, 40)));
  expect(margin()).toBe(before + 500);
  expect(
    world.store.state.all("line").find((l) => l.id === line.id)?.amount,
  ).toBe(line.amount);
  await root.unmount();
});

it("an accepted line update cannot be abandoned while it is being written", async () => {
  at.back.mockClear();
  at.prompt.mockClear();
  const { localApi } = await import("./pocket-store");
  const world = await worldStore("2026-12-10" as IsoDate);
  at.world = world;
  const line = world.store.state
    .all("line")
    .find((l) => l.name === "Carburant");
  if (!line) throw new Error("Missing Carburant");
  const root = await mount(<LineEditorScreen id={line.id} />);
  const patch = localApi.linesPatch;
  let release!: () => void;
  const wait = new Promise<void>((res) => {
    release = res;
  });
  const save = vi
    .spyOn(localApi, "linesPatch")
    .mockImplementationOnce(async (a) => {
      await wait;
      return patch(a);
    });
  try {
    await live(() =>
      (at.fields.update as (p: Partial<LineForm>) => void)({ name: "Essence" }),
    );
    await live(() => (at.save.onSave as () => void)());
    expect(save).toHaveBeenCalledOnce();
    await live(at.onBack);
    expect(at.prompt).not.toHaveBeenCalled();
    expect(at.back).not.toHaveBeenCalled();
    await live(async () => {
      release();
      await save.mock.results[0]?.value;
    });
    expect(at.back).toHaveBeenCalledOnce();
  } finally {
    save.mockRestore();
    await root.unmount();
  }
});

// A second device changed the account calendar without seeing the split.
// The 3 February debit used to belong to January. Now each debit belongs
// to its civil month, while the stored exceptions still have the old keys.
const feb = "2027-02" as MonthKey;
const mar = "2027-03" as MonthKey;
async function splitEditor(month: MonthKey) {
  const creator = await worldStore();
  at.world = creator;
  const accountId = X.accounts.compteCourant;
  const { line } = await localApi.linesInstalment({
    body: {
      accountId,
      groupId: X.groups.logement,
      name: "Canapé",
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
  const world = await emptyStore();
  at.world = world;
  await world.store.run({ type: "legacy.import", body });
  const state = () => world.store.state;
  const saved = () => state().get("line", line.id);
  const payments = () =>
    [feb, mar, "2027-04" as MonthKey, "2027-05" as MonthKey].map((m) => {
      const current = saved();
      if (!current) throw new Error("Missing purchase");
      const input = monthInputFor(state(), m);
      return [dueDate(current, m, input), plannedAmount(current, m, input)];
    });
  expect(payments()).toEqual([
    ["2027-02-03", 10000],
    ["2027-03-03", 30000],
    ["2027-04-03", 10000],
    ["2027-05-03", 10000],
  ]);
  sharedMonth.set(month);
  const root = await mount(<LineEditorScreen id={line.id} />);
  return {
    id: line.id,
    payments,
    saved,
    update: (patch: Partial<LineForm>) =>
      live(() =>
        (at.fields.update as (patch: Partial<LineForm>) => void)(patch),
      ),
    base: () => (at.fields.form as LineForm).amount,
    planned: () =>
      (
        at.fields.afterAmount as ReactElement<{
          children: ReactElement<{ planned: number }>[];
        }>
      ).props.children[0]?.props.planned,
    close: async () => {
      await root.unmount();
      sharedMonth.set(null);
    },
  };
}

it("edits the split base in February without moving the March payment", async () => {
  const editor = await splitEditor(feb);
  try {
    expect(editor.base()).toBe(10000);
    expect(editor.planned()).toBe(10000);
    await editor.update({ amount: 11000 });
    expect(editor.planned()).toBe(11000);
    expect(at.save.scope).toBeNull();
    await live(() => (at.save.onCancel as () => void)());
    expect(editor.base()).toBe(10000);
    expect(editor.saved()?.amount).toBe(10000);
    await editor.update({ amount: 12000 });
    await live(() => (at.save.onSave as () => void)());
    await live(() =>
      vi.waitFor(() => expect(editor.saved()?.amount).toBe(12000)),
    );
    expect(editor.payments()).toEqual([
      ["2027-02-03", 12000],
      ["2027-03-03", 30000],
      ["2027-04-03", 12000],
      ["2027-05-03", 10000],
    ]);
  } finally {
    await editor.close();
  }
});

it("keeps the March exception separate on rename and addresses it by effective month", async () => {
  const editor = await splitEditor(mar);
  const remove = vi
    .spyOn(localApi, "lineOverridesDelete")
    .mockRejectedValue(new Error("offline"));
  try {
    expect(editor.base()).toBe(10000);
    expect(editor.planned()).toBe(30000);
    const before = editor.payments();
    await editor.update({ name: "Fauteuil" });
    await live(() => (at.fields.onMoreOpen as (open: boolean) => void)(true));
    const [march, may] = at.remove.slice(-2);
    if (!march || !may) throw new Error("Missing overrides");
    await live(march);
    expect(remove).toHaveBeenCalledWith({
      params: { id: editor.id, month: "2027-03" },
      requireOpen: true,
      expected: expect.objectContaining({ month: mar, amount: 30000 }),
    });
    await live(may);
    expect(remove).toHaveBeenCalledWith({
      params: { id: editor.id, month: "2027-05" },
      requireOpen: true,
      expected: expect.objectContaining({ month: "2027-05", amount: 10000 }),
    });
    await live(() => (at.save.onSave as () => void)());
    await live(() =>
      vi.waitFor(() => expect(editor.saved()?.name).toBe("Fauteuil")),
    );
    expect(editor.payments()).toEqual(before);
  } finally {
    remove.mockRestore();
    await editor.close();
  }
});

it("keeps a manual month amount in the preview when editing the regular split rate", async () => {
  const editor = await splitEditor(mar);
  try {
    await live(() =>
      localApi.lineOverridesPut({
        params: { id: editor.id, month: mar },
        body: { amount: 27500 },
      }),
    );
    expect(editor.planned()).toBe(27500);
    expect(editor.base()).toBe(10000);
    await editor.update({ amount: 11500 });
    expect(editor.planned()).toBe(27500);
    await live(() => (at.save.onSave as () => void)());
    await live(() =>
      vi.waitFor(() => expect(editor.saved()?.amount).toBe(11500)),
    );
    expect(editor.payments()).toEqual([
      ["2027-02-03", 11500],
      ["2027-03-03", 27500],
      ["2027-04-03", 11500],
      ["2027-05-03", 10000],
    ]);
  } finally {
    await editor.close();
  }
});

async function expandOverrides() {
  at.remove = [];
  at.said = [];
  at.undo = undefined;
  await live(() => (at.fields.onMoreOpen as (open: boolean) => void)(true));
  return [...at.remove];
}
async function pressRemoval(press: () => void) {
  await live(press);
  await live(() => vi.waitFor(() => expect(at.said.length).toBeGreaterThan(0)));
  return at.undo;
}

it.each(["undo", "new amount", "stale delete"])(
  "protects the displaced payment on %s",
  async (scenario) => {
    const editor = await splitEditor(mar);
    try {
      const [remove] = await expandOverrides();
      if (!remove) throw new Error("Missing March");
      const replace = () =>
        live(() =>
          localApi.lineOverridesPut({
            params: { id: editor.id, month: mar },
            body: { amount: 14236 },
          }),
        );
      if (scenario === "stale delete") await replace();
      const undo = await pressRemoval(remove);
      if (scenario === "stale delete") {
        expect(editor.planned()).toBe(14236);
        expect(undo).toBeUndefined();
        return;
      }
      expect(editor.planned()).toBe(10000);
      if (!undo) throw new Error("Missing Undo");
      if (scenario === "new amount") {
        await replace();
        expect(editor.planned()).toBe(14236);
      }
      await live(undo);
      if (scenario === "new amount") {
        await live(() => vi.waitFor(() => expect(at.said).toHaveLength(2)));
        expect(editor.planned()).toBe(14236);
      } else {
        await live(() =>
          vi.waitFor(() => expect(editor.planned()).toBe(30000)),
        );
      }
      expect(editor.payments()[0]).toEqual(["2027-02-03", 10000]);
    } finally {
      await editor.close();
    }
  },
);

it("keeps a closed override read-only beside an open one", async () => {
  const world = await worldStore();
  at.world = world;
  const line = world.store.state.all("line").find((l) => l.name === "Loyer");
  if (!line) throw new Error("Missing Loyer");
  const nov = "2026-11" as MonthKey;
  expect(
    world.store.state
      .all("monthClose")
      .some((c) => c.month === nov && !c.reopenedAt),
  ).toBe(true);
  for (const month of [nov, mar])
    await localApi.lineOverridesPut({
      params: { id: line.id, month },
      body: { amount: 30000 },
    });
  const root = await mount(<LineEditorScreen id={line.id} />);
  try {
    const buttons = await expandOverrides();
    expect(buttons).toHaveLength(1);
    const remove = buttons[0];
    if (!remove) throw new Error("Missing open payment");
    const undo = await pressRemoval(remove);
    if (!undo) throw new Error("Missing Undo");
    const rows = () =>
      world.store.state
        .all("lineOverride")
        .filter((o) => o.lineId === line.id)
        .map((o) => [o.month, o.amount])
        .sort();
    expect(rows()).toEqual([[nov, 30000]]);
    await live(() =>
      localApi.lineOverridesPut({
        params: { id: line.id, month: mar },
        body: { amount: 14236 },
      }),
    );
    // A cached deletion must not hide a new value for this same month.
    expect(at.remove).toHaveLength(1);
    await live(undo);
    await live(() => vi.waitFor(() => expect(at.said).toHaveLength(2)));
    expect(rows()).toEqual([
      [nov, 30000],
      [mar, 14236],
    ]);
  } finally {
    await root.unmount();
  }
});

// The line's menu, and what a save says (PL-30, PL-49, PL-53, WB-66).
const lineOf = (world: WorldStore, name: string) => {
  const line = world.store.state.all("line").find((l) => l.name === name);
  if (!line) throw new Error(`Missing ${name}`);
  return line;
};
const open = async (
  name: string,
  props: Partial<Parameters<typeof LineEditorScreen>[0]> = {},
) => {
  const world = await worldStore("2026-12-10" as IsoDate);
  at.world = world;
  at.said = [];
  at.went = [];
  at.undo = undefined;
  at.back.mockClear();
  at.prompt.mockClear();
  at.rings.clear();
  const line = lineOf(world, name);
  const root = await mount(<LineEditorScreen id={line.id} {...props} />);
  const patch = (p: Partial<LineForm>) =>
    live(() => (at.fields.update as (p: Partial<LineForm>) => void)(p));
  return {
    world,
    line,
    root,
    patch,
    form: () => at.fields.form as LineForm,
    save: () => live(() => (at.save.onSave as () => void)()),
    /** Menu open, then this item. */
    choose: async (label: string) => {
      await live(() => at.menus?.());
      const item = at.menu
        .flatMap((g) => g.items)
        .find((i) => i.label === label);
      if (!item) throw new Error(`No ${label} in the menu`);
      await live(item.onPress);
    },
  };
};
const gone = () =>
  live(() => vi.waitFor(() => expect(at.back).toHaveBeenCalledOnce()));

it("says a change of several months with an Annuler, and a new name in silence", async () => {
  const e = await open("Carburant");
  const saved = () => lineOf(e.world, "Carburant").amount;
  await e.patch({ amount: (e.line.amount + 500) as Cents });
  await e.save();
  await gone();
  await live(() => vi.waitFor(() => expect(at.said).toEqual(["Plan modifié"])));
  expect(saved()).toBe(e.line.amount + 500);
  await e.root.unmount();
  await live(() => at.undo?.());
  await live(() => vi.waitFor(() => expect(saved()).toBe(e.line.amount)));

  const named = await open("Carburant");
  await named.patch({ name: "Essence" });
  await named.save();
  await gone();
  expect(at.said).toEqual([]);
  await named.root.unmount();
});

it("asked for a month alone, a changed amount starts and stays there (WB-66)", async () => {
  const e = await open("Carburant", { scope: "month" });
  const value = () =>
    (at.save.scope as ReactElement<{ value: string }>).props.value;
  await e.patch({ amount: (e.line.amount + 500) as Cents });
  expect(value()).toBe("month");
  await live(() => (at.save.onCancel as () => void)());
  await e.patch({ amount: (e.line.amount + 500) as Cents });
  expect(value()).toBe("month");
  await e.save();
  await gone();
  expect(lineOf(e.world, "Carburant").amount).toBe(e.line.amount);
  // One month is seen on its row, and edited again there.
  expect(at.said).toEqual([]);
  await e.root.unmount();
});

it("archives from the menu: the editor goes, and Annuler brings the line back", async () => {
  const e = await open("Carburant");
  await e.choose("Archiver la ligne");
  await gone();
  const archived = () => lineOf(e.world, "Carburant").archivedAt;
  await live(() => vi.waitFor(() => expect(archived()).not.toBeNull()));
  await live(() => vi.waitFor(() => expect(at.undo).toBeDefined()));
  await e.root.unmount();
  await live(() => at.undo?.());
  await live(() => vi.waitFor(() => expect(archived()).toBeNull()));
});

it("archives a changed line only once its draft is given up", async () => {
  const e = await open("Carburant");
  await e.patch({ name: "Essence" });
  await e.choose("Archiver la ligne");
  expect(at.prompt).toHaveBeenCalled();
  expect(at.back).not.toHaveBeenCalled();
  expect(lineOf(e.world, "Carburant").archivedAt).toBeNull();
  await live(() => at.prompt.mock.lastCall?.[0]());
  await gone();
  await live(() =>
    vi.waitFor(() =>
      expect(lineOf(e.world, "Carburant").archivedAt).not.toBeNull(),
    ),
  );
  await e.root.unmount();
});

it("a month skipped from the menu asks about a changed draft first, then shows in the form", async () => {
  sharedMonth.set("2027-01" as MonthKey);
  const e = await open("Loyer");
  const planned = () =>
    e.world.store.state
      .all("lineOverride")
      .filter((o) => o.lineId === e.line.id && o.month === "2027-01")
      .map((o) => o.amount as number);
  await e.patch({ name: "Toit" });
  await e.choose("Pas ce mois-ci");
  expect(planned()).toEqual([]);
  await live(() => at.prompt.mock.lastCall?.[0]());
  await live(() => vi.waitFor(() => expect(planned()).toEqual([0])));
  // The draft was given up; the editor stays, on the line as it is now.
  expect(at.back).not.toHaveBeenCalled();
  expect(e.form().name).toBe("Loyer");
  expect(at.said).toHaveLength(1);
  await live(() => at.undo?.());
  await live(() => vi.waitFor(() => expect(planned()).toEqual([])));
  await e.root.unmount();
  sharedMonth.set(null);
});

it("a month in its address is the one it edits, whichever Plan shows", async () => {
  const jan = "2027-01" as MonthKey;
  sharedMonth.set(jan);
  const e = await open("Carburant", { month: mar, scope: "month" });
  await e.patch({ amount: (e.line.amount + 500) as Cents });
  await e.save();
  await gone();
  expect(
    e.world.store.state
      .all("lineOverride")
      .filter((o) => o.lineId === e.line.id)
      .map((o) => [o.month, o.amount]),
  ).toEqual([[mar, e.line.amount + 500]]);
  expect(sharedMonth.get()).toBe(jan);
  await e.root.unmount();
  sharedMonth.set(null);
});

it("offers no single month to a line that starts later: its amount is the line's", async () => {
  const e = await open("Carburant");
  await live(() =>
    localApi.linesPatch({
      params: { id: e.line.id },
      body: { startMonth: mar },
    }),
  );
  await e.patch({ amount: (e.line.amount + 500) as Cents });
  expect(at.save.scope).toBeFalsy();
  await e.save();
  await gone();
  expect(lineOf(e.world, "Carburant")).toMatchObject({
    amount: e.line.amount + 500,
    startMonth: mar,
  });
  expect(
    e.world.store.state
      .all("lineOverride")
      .filter((o) => o.lineId === e.line.id),
  ).toEqual([]);
  await e.root.unmount();
});

it("a copy made from there starts in that month", async () => {
  const e = await open("Carburant", { month: mar });
  await e.choose("Dupliquer");
  expect(at.went).toEqual([
    {
      pathname: "/plan/line/[id]",
      params: { id: "new", from: e.line.id, group: e.line.groupId, month: mar },
    },
  ]);
  await e.root.unmount();
});

it("an untouched line follows the store; a changed one keeps the draft", async () => {
  const e = await open("Carburant");
  const put = (amount: number) =>
    live(() =>
      localApi.linesPatch({
        params: { id: e.line.id },
        body: { amount: amount as Cents },
      }),
    );
  await put(e.line.amount + 700);
  expect(e.form().amount).toBe(e.line.amount + 700);
  await e.patch({ amount: 12300 as Cents });
  await put(e.line.amount + 900);
  expect(e.form().amount).toBe(12300);
  await e.root.unmount();
});

it("_Renommer_ opens the options on the name, by its address or its menu", async () => {
  const byAddress = await open("Carburant", { rename: true });
  expect(at.fields).toMatchObject({ moreOpen: true, focusFirst: "name" });
  await byAddress.root.unmount();
  const byMenu = await open("Carburant");
  expect(at.fields).toMatchObject({ moreOpen: false, focusFirst: undefined });
  await byMenu.choose("Renommer");
  expect(at.fields).toMatchObject({ moreOpen: true, focusFirst: "name" });
  await byMenu.root.unmount();
});

it("a new line opens on its first empty field; one copied has none (SY-85)", async () => {
  const e = await open("Carburant", { id: "new" });
  expect(at.fields.focusFirst).toBe("amount");
  await e.root.unmount();
  const root = await mount(<LineEditorScreen id="new" from={e.line.id} />);
  expect(at.fields.focusFirst).toBeUndefined();
  expect(at.fields.form).toMatchObject({
    name: "Carburant",
    amount: e.line.amount,
    startMonth: "2026-12",
  });
  await root.unmount();
});

it("a month's own amount opens on its month, unless it is closed (PL-53)", async () => {
  const world = await worldStore();
  at.world = world;
  at.rings.clear();
  const line = lineOf(world, "Loyer");
  for (const month of ["2026-11", mar] as MonthKey[])
    await localApi.lineOverridesPut({
      params: { id: line.id, month },
      body: { amount: 30000 },
    });
  const root = await mount(<LineEditorScreen id={line.id} />);
  await expandOverrides();
  const rows = [...at.rings].filter(([label]) => label.includes("300 euros"));
  expect(rows.map(([label, p]) => [label, p.disabled])).toEqual([
    ["Novembre, 300 euros prévus", true],
    ["Mars 2027, 300 euros prévus", false],
  ]);
  const press = rows[1]?.[1].onPress as undefined | (() => void);
  await live(() => press?.());
  expect(at.sheet?.month).toBe(mar);
  await root.unmount();
});

it("a month alone is a month changed; the line for good isn't", async () => {
  const changed = () => readDiscovery().tried.includes("month");
  changeDiscovery((r) => ({ ...r, tried: [] }));
  const all = await open("Carburant");
  await all.patch({ amount: (all.line.amount + 500) as Cents });
  await all.save();
  await gone();
  expect(changed()).toBe(false);
  await all.root.unmount();
  const one = await open("Carburant", { scope: "month" });
  await one.patch({ amount: (one.line.amount + 500) as Cents });
  await one.save();
  await gone();
  expect(changed()).toBe(true);
  await one.root.unmount();
});
