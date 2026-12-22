// _Ajouter au plan_, from _Tester un achat_: the snackbar names the month the
// line was saved for, not the one the form opened on.
import {
  type Cents,
  type IsoDate,
  type MonthKey,
  monthInputFor,
  planPocket,
} from "@pocket/shared";
import type { ReactElement, ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { type WorldStore, worldStore } from "../home/test-store";
import type { LineForm } from "./line-form";

type Props = Record<string, unknown>;
const at = vi.hoisted(() => ({
  world: null as WorldStore | null,
  fields: {} as Props,
  save: {} as Props,
  said: [] as string[],
  back: vi.fn(),
  onBack: () => {},
  prompt: vi.fn(),
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
vi.mock("expo-router", () => ({
  router: { push() {}, back: at.back, canGoBack: () => true },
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
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/IconButton", () => ({ IconButton: nothing }));
vi.mock("../system/FieldFrame", () => ({
  InlineFields: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../system/SegmentedButtons", () => ({ SegmentedButtons: nothing }));
vi.mock("./PlanEditorParts", () => ({
  EditorAmount: nothing,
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
    Screen: (p: { onBack: () => void; children: ReactNode }) => {
      at.onBack = p.onBack;
      return p.children;
    },
    ScreenScrollView: Pass,
  };
});
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({
    show: (s: { message: string }) => at.said.push(s.message),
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
    return null;
  },
}));
vi.mock("../system/OverflowMenu", () => ({
  BAR_MENU_ANCHOR: {},
  OverflowMenu: nothing,
}));
vi.mock("./OverrideSheet", () => ({ OverrideSheet: nothing }));
vi.mock("../system/ConfirmDialog", () => ({
  ConfirmDialog: nothing,
  DiscardDialog: (p: { onDiscard: () => void }) => {
    at.prompt(p.onDiscard);
    return null;
  },
}));
vi.mock("./useOnline", () => ({ writeErrorMessage: String }));

const { LineEditorScreen } = await import("./LineEditorScreen");
const { openPrefilled } = await import("./purchase-prefill");

it("names the month chosen in the form", async () => {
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
  await root.unmount();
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
