// Home's _Opérations_ (audit AT-02, home.md:211): "Activité filtered on it
// for the month, where _Modifier la ligne_ is". The line's page is the
// Activité board (its rows, `activityDay` headers, the pocket in the line's
// state) for the month, with _Modifier la ligne_ in the ⋮; no avatar
// header, no thin line bars, no old rows.
import { readFileSync } from "node:fs";
import { HOME_COPY, type IsoDate, type LocalState } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { bootstrapFixture, ids } from "@/data/test-fixtures";
import { render } from "@/test/native-host";

type BoardProps = { month: string; focus?: string | null; week?: unknown };
const seen = vi.hoisted(() => ({
  board: null as BoardProps | null,
  menu: [] as { label: string; onPress: () => void }[][],
  push: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-gesture-handler", async () => ({
  GestureHandlerRootView: (await import("@/test/native-host")).View,
}));
vi.mock("expo-router", () => ({
  router: { back() {}, push: seen.push, navigate: seen.navigate },
}));
vi.mock("@/data/local-store", () => ({ refreshLocal() {} }));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../home/store-data", () => ({
  useStoreData: () => ({
    data: { ...bootstrapFixture(), delivery: {} },
    error: null,
  }),
  useTodayBundle: (build: (s: LocalState, today: IsoDate) => unknown) =>
    build(stateFromWorld(exampleWorld), exampleWorld.today as IsoDate),
}));
vi.mock("../home/writes", () => ({ writes: {} }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../system/Screen", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Screen: (p: { titleContent?: ReactNode; children?: ReactNode }) => (
      <View>
        {p.titleContent}
        {p.children}
      </View>
    ),
  };
});
vi.mock("../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../system/OverflowMenu", () => ({
  OverflowMenu: (p: { groups: typeof seen.menu }) => {
    seen.menu = p.groups;
    return null;
  },
}));
vi.mock("../system/StoreGate", () => ({ StoreGate: () => null }));
vi.mock("../plan/OverrideSheet", () => ({ OverrideSheet: () => null }));
vi.mock("../pocket/MoveSheet", () => ({ MoveSheet: () => null }));
vi.mock("./ActivitySkeleton", () => ({ ActivitySkeleton: () => null }));
vi.mock("./ActivityScreen", () => ({
  MonthView: (p: BoardProps) => {
    seen.board = p;
    return null;
  },
}));

const { LineActivityScreen } = await import("./LineActivityScreen");

describe("a line's operations", () => {
  it("is Activité's board for the month, in the line's state", () => {
    render(
      <LineActivityScreen
        lineId={ids.lines.courses}
        month={"2026-12" as never}
      />,
    );
    expect(seen.board).toMatchObject({
      month: "2026-12",
      focus: ids.lines.courses,
    });
    expect(seen.menu[0]?.map((i) => i.label).slice(0, 2)).toEqual([
      "Ajouter une dépense",
      HOME_COPY.editLine,
    ]);
  });

  it("its ⋮ adds on the line, in the month shown (LG-42)", () => {
    render(
      <LineActivityScreen
        lineId={ids.lines.courses}
        month={"2026-11" as never}
      />,
    );
    // Courses' month runs to the 4th: its last day, not today.
    seen.menu[0]?.[0]?.onPress();
    expect(seen.navigate).toHaveBeenCalledWith({
      pathname: "/add",
      params: { line: ids.lines.courses, date: "2026-12-04" },
    });
  });

  it("is Activité's board for _Hors plan_ too", () => {
    render(<LineActivityScreen lineId="unplanned" month={null} />);
    expect(seen.board?.focus).toBe("unplanned");
  });

  it("keeps none of the old page: no avatar header, no thin bars, no old rows", () => {
    const source = readFileSync(
      new URL("./LineActivityScreen.tsx", import.meta.url),
      "utf8",
    );
    for (const gone of ["GroupAvatar", "LineBar", "Progress", "pushDays"])
      expect(source).not.toContain(gone);
    const list = readFileSync(
      new URL("./list-items.tsx", import.meta.url),
      "utf8",
    );
    expect(list).not.toMatch(/dayHeader\(|rowText\(/);
  });
});
