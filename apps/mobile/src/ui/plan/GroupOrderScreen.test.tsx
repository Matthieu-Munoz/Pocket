// _Réorganiser les groupes_ (plan.md § Groups; 10-accessibility § Touch and
// pointer: a drag always has _Monter_ and _Descendre_ too).
import type { Group, Line } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld as W,
} from "@pocket/shared/fixtures/example-world";
import { motion, size } from "@pocket/tokens";
import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { moves, phone, reset } from "@/test/motion-host";
import { render, type Tree } from "@/test/native-host";

type Pan = {
  onActivate(): void;
  onUpdate(e: { translationY: number }): void;
  onDeactivate(): void;
};
/** Each row's drag, in the order the rows are drawn. */
const pans = vi.hoisted(() => [] as Pan[]);
type MenuRow = { label: string; onPress: () => void };
/** Each row's menu, in the order the rows are drawn. */
const menus = vi.hoisted(() => [] as MenuRow[][]);

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../system/ConfirmDialog", () => ({ ConfirmDialog: () => null }));
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("react-native-reanimated", async () => {
  const { reanimated } = await import("@/test/motion-host");
  return {
    ...reanimated,
    // The recorder's are numbers; a row's `lifted` and its heights aren't.
    useSharedValue: (value: unknown) => {
      const plain = useRef({ value, get: () => plain.current.value });
      const number = reanimated.useSharedValue(0);
      const [first] = useState(() => {
        if (typeof value === "number") number.value = value;
        return typeof value === "number";
      });
      if (!first) return plain.current;
      return Object.assign(number, { get: () => number.value });
    },
    withSpring: (
      value: number,
      config: Record<string, unknown>,
      landed?: () => void,
    ) => {
      landed?.();
      return reanimated.withSpring(value, config);
    },
  };
});
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../system/Arrive", () => ({
  Arrival: ({ children }: { children: unknown }) => children,
  Arrive: ({ children }: { children: unknown }) => children,
}));
vi.mock("react-native-gesture-handler", async () => {
  const { View } = await import("@/test/native-host");
  return {
    GestureDetector: ({ children }: { children: unknown }) => children,
    GestureHandlerRootView: View,
    usePanGesture: (pan: Pan) => {
      pans.push(pan);
      return {};
    },
  };
});
vi.mock("react-native-worklets", () => ({
  scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) =>
    fn(...args),
}));
vi.mock("./pocket-store", () => ({
  localApi: {},
  usePlanBundle: () => null,
  usePocketData: () => ({ data: null }),
}));
const plan = vi.hoisted(() => ({ state: {} as unknown }));
vi.mock("./usePlan", () => ({
  usePlan: () => ({ state: plan.state, retry() {} }),
}));
vi.mock("./useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../system/Screen", async () => {
  const { View } = await import("@/test/native-host");
  return { Screen: View, ScreenScrollView: View };
});
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
const haptic = vi.hoisted(() => vi.fn());
vi.mock("../system/haptics", () => ({ haptic }));
vi.mock("../system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return { Icon: (p: { name: string }) => <View testID={`icon-${p.name}`} /> };
});
vi.mock("../pocket/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../system/OverflowMenu", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    OverflowMenu: (p: { groups: MenuRow[][] }) => {
      menus.push(p.groups.flat());
      return (
        <View testID="menu">
          {p.groups.flat().map((i) => (
            <Text key={i.label}>{i.label}</Text>
          ))}
        </View>
      );
    },
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { GroupOrderList, GroupOrderScreen } = await import("./GroupOrderScreen");

const group = (id: string, name: string, sortOrder: number) =>
  ({
    id,
    name,
    icon: "home",
    color: "lilas",
    sortOrder,
    archivedAt: null,
  }) as unknown as Group;
const bands = [
  { kind: "income" as const, groups: [group("r", "Revenus", 0)] },
  {
    kind: "bill" as const,
    groups: [
      group("l", "Logement", 1),
      group("a", "Abonnements", 2),
      group("s", "Santé", 3),
    ],
  },
];
const rowOf = (tree: Tree, name: string) => {
  const found = tree.nodes.find((n) => n.props.accessibilityLabel === name);
  if (!found) throw new Error(`no row ${name}`);
  return found;
};
type Action = { name: string; label?: string };
const actions = (tree: Tree, name: string) =>
  ((rowOf(tree, name).props.accessibilityActions ?? []) as Action[]).map(
    (a) => a.label,
  );

describe("Réorganiser les groupes", () => {
  it("lists the groups under their band's name", () => {
    const tree = render(<GroupOrderList bands={bands} onOrder={() => {}} />);
    for (const words of [
      "Revenus",
      "Dépenses à date fixe",
      "Logement",
      "Abonnements",
    ])
      expect(
        tree.nodes.some((n) => n.text === words),
        words,
      ).toBe(true);
  });

  it("a handle only where there is an order to change", () => {
    const tree = render(<GroupOrderList bands={bands} onOrder={() => {}} />);
    expect(
      tree.nodes.filter((n) => n.props.testID === "icon-drag_handle"),
    ).toHaveLength(3);
  });

  it("TalkBack has Monter and Descendre, not past the band's edges", () => {
    const tree = render(<GroupOrderList bands={bands} onOrder={() => {}} />);
    expect(actions(tree, "Logement")).toEqual(["Descendre"]);
    expect(actions(tree, "Abonnements")).toEqual(["Monter", "Descendre"]);
    expect(actions(tree, "Santé")).toEqual(["Monter"]);
  });

  it("Monter sends the band's new order", () => {
    const onOrder = vi.fn();
    const tree = render(<GroupOrderList bands={bands} onOrder={onOrder} />);
    const act = rowOf(tree, "Santé").props.onAccessibilityAction as (e: {
      nativeEvent: { actionName: string };
    }) => void;
    act({ nativeEvent: { actionName: "up" } });
    expect(onOrder).toHaveBeenCalledWith(["l", "s", "a"], expect.anything());
  });

  it("a drop that couldn't be saved goes back, and the next drag works", () => {
    pans.length = 0;
    const onOrder = vi.fn();
    render(<GroupOrderList bands={bands} onOrder={onOrder} />);
    const logement = pans[1] as Pan;
    const drop = () => {
      logement.onActivate();
      logement.onUpdate({ translationY: 60 });
      logement.onDeactivate();
    };
    drop();
    expect(onOrder).toHaveBeenCalledTimes(1);
    expect(onOrder.mock.calls[0]?.[0]).toEqual(["a", "l", "s"]);
    // While it is being saved, no other drag.
    drop();
    expect(onOrder).toHaveBeenCalledTimes(1);
    onOrder.mock.calls[0]?.[1]();
    drop();
    expect(onOrder).toHaveBeenCalledTimes(2);
  });

  /** The bill band in this order of its groups, by their first letter. */
  const ordered = (ids: string) =>
    bands.map((b) => ({
      ...b,
      groups: b.groups.length === 1 ? b.groups : [...ids].map(inBill),
    }));
  const inBill = (id: string) => {
    const found = bands[1]?.groups.find((g) => g.id === id);
    if (!found) throw new Error(`no group ${id}`);
    return found;
  };
  const list = (ids: string) => (
    <GroupOrderList bands={ordered(ids)} onOrder={() => {}} />
  );
  const press = (row: number, label: string) =>
    live(() => menus[row]?.find((i) => i.label === label)?.onPress());
  /** How far each row starts from its place, before it springs there. */
  const starts = () =>
    moves.flatMap((m, i) =>
      m.how === "spring" && m.to === 0 ? [moves[i - 1]?.to] : [],
    );
  const ROW = size.listOneLine;

  it("Monter ticks, then both rows go from their old places to the new ones", async () => {
    menus.length = 0;
    reset();
    haptic.mockClear();
    const root = await mount(list("las"));
    await press(2, "Monter");
    expect(haptic.mock.calls).toEqual([["segmentTick"]]);
    moves.length = 0;
    await root.rerender(list("lsa"));
    expect(starts().sort()).toEqual([-ROW, ROW].sort());
    expect(moves.find((m) => m.how === "spring")?.config.stiffness).toBe(
      motion.expressive.spatialDefault.stiffness,
    );
    // The next order comes from a sync: it is just there.
    moves.length = 0;
    await root.rerender(list("asl"));
    expect(starts()).toEqual([]);
    await root.unmount();
  });

  it("an order the person didn't ask for doesn't move; reduced motion neither", async () => {
    menus.length = 0;
    reset();
    const root = await mount(list("las"));
    moves.length = 0;
    await root.rerender(list("als"));
    expect(starts()).toEqual([]);
    phone.reduced = true;
    menus.length = 0;
    await root.rerender(list("als"));
    await press(0, "Descendre");
    moves.length = 0;
    await root.rerender(list("las"));
    expect(starts()).toEqual([]);
    await root.unmount();
  });

  // _Déplacer_ opens it from any month: a group whose only line isn't due in
  // the current one (every three months from janvier, on 10 décembre) is
  // there too, under its line's band.
  it("lists a group with nothing this month under its line's band", () => {
    const group = {
      ...(W.groups.find((g) => g.id === exampleIds.groups.logement) as Group),
      id: "impots",
      name: "Impôts",
      sortOrder: 99,
    } as unknown as Group;
    const line = {
      ...(W.lines.find((l) => l.id === exampleIds.lines.loyer) as Line),
      id: "taxe",
      groupId: group.id,
      frequency: "every3",
      startMonth: "2026-10",
      anchorMonth: "2027-01",
      sortOrder: 99,
    } as unknown as Line;
    plan.state = {
      status: "ready",
      today: "2026-12-10",
      source: {
        rules: W.rules,
        groups: [...W.groups, group],
        lines: [...W.lines, line],
        overrides: W.overrides,
        setupDone: true,
      },
    };
    const tree = render(<GroupOrderScreen />);
    const at = (words: string) => tree.nodes.findIndex((n) => n.text === words);
    expect(at("Impôts")).toBeGreaterThan(at("Dépenses à date fixe"));
    expect(at("Impôts")).toBeLessThan(at("Dépenses au fil du mois"));
    expect(actions(tree, "Impôts")).toEqual(["Monter"]);
  });
});
