// _Ajouter au plan_, from _Tester un achat_: the snackbar names the month the
// line was saved for, not the one the form opened on.
import type { IsoDate, MonthKey } from "@pocket/shared";
import type { ReactNode } from "react";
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
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
vi.mock("expo-router", () => ({
  router: { push() {}, back() {}, canGoBack: () => true },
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
vi.mock("../add/sheets", () => ({ DiscardDialog: nothing }));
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
vi.mock("../system/RadioGroup", () => ({ RadioGroup: nothing }));
vi.mock("../system/Screen", () => {
  const Pass = (p: { children?: ReactNode }) => p.children;
  return { Screen: Pass, ScreenScrollView: Pass };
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
  FieldAnchors: (p: { children: ReactNode }) => p.children,
  useFieldAnchors: () => ({ reveal() {}, onScrollY() {} }),
}));
vi.mock("./FormError", () => ({ FormError: nothing }));
vi.mock("./InstalmentProgress", () => ({ InstalmentProgress: nothing }));
vi.mock("./LineFields", () => ({
  LineFields: (p: Props) => {
    at.fields = p;
    return null;
  },
}));
vi.mock("./OverflowMenu", () => ({
  BAR_MENU_ANCHOR: {},
  OverflowMenu: nothing,
}));
vi.mock("./OverrideSheet", () => ({ OverrideSheet: nothing }));
vi.mock("./PlanDialogs", () => ({
  ConfirmDialog: nothing,
  DeleteDialog: nothing,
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
  await live(() => (at.save.onPress as () => void)());
  await live(() => new Promise((r) => setTimeout(r, 40)));
  expect(at.said).toEqual(["Ajouté au plan de janvier"]);
  await root.unmount();
});
