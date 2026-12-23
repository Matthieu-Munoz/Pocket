// _Prévoir_'s figure, pressed, is typed with Pocket's keys (HZ-42), live: the
// margin follows what is typed, − and + stay, and the next key replaces the
// amount they left.
import type { IsoDate } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn } from "../objects/testing";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  key: null as null | ((k: string) => void),
  sheet: null as Props | null,
  runs: [] as { body?: { amount?: number } }[],
}));

vi.mock("react-native", () =>
  import("../objects/testing").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () =>
  (await import("../objects/testing")).reanimated(),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("react-native-svg", () =>
  import("../objects/testing").then((m) => m.svg),
);
vi.mock("react-native-worklets", () => ({
  scheduleOnRN: (fn: (...a: unknown[]) => void, ...a: unknown[]) => fn(...a),
}));
vi.mock("./ReportsBars", () => ({}));
vi.mock("expo-router", () => ({ router: { push: vi.fn() } }));
vi.mock("../system/useReducedMotion", () => ({ useReducedMotion: () => true }));
vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/Reveal", () => ({
  Reveal: (p: { open: boolean; children: ReactNode }) =>
    p.open ? p.children : null,
}));
vi.mock("../objects/AmountEntry", async () => {
  const { reactNative: RN } = await import("../objects/testing");
  return {
    AmountEntry: (p: Props) => <RN.View testID="entry" {...p} />,
  };
});
vi.mock("../objects/SheetKeypad", async () => {
  const { useState } = await import("react");
  return {
    SheetKeypad: (p: { onKey: (k: string) => void }) => {
      seen.key = p.onKey;
      return null;
    },
    // The keys as cents typed whole: `type("43700")` is 437 €.
    useKeypadAmount: (filled: number | null) => {
      const [cents, setCents] = useState(filled);
      return {
        text: String(cents ?? ""),
        cents,
        helper: null,
        filled: cents === filled,
        press: (k: string) => setCents(k === "" ? null : Number(k)),
      };
    },
  };
});
vi.mock("../system/FormSheet", () => ({
  FormSheet: (
    p: Props & {
      children: ReactNode;
      action: (close: () => void) => ReactNode;
      keypad?: (inset: number) => ReactNode;
    },
  ) => {
    seen.sheet = p;
    return (
      <>
        {p.children}
        {p.action(() => {})}
        {p.keypad?.(0)}
      </>
    );
  },
}));
const pressable = async (name: string) => {
  const { reactNative: RN } = await import("../objects/testing");
  return {
    [name]: (p: Props) => (
      <RN.Pressable testID={(p.label as string) ?? name} {...p} />
    ),
  };
};
vi.mock("../system/Button", () => pressable("Button"));
vi.mock("../system/IconButton", () => pressable("IconButton"));
vi.mock("../system/RingPressable", () => pressable("RingPressable"));
vi.mock("../plan/local-api", () => ({
  runOn: async (_: unknown, command: { body?: { amount?: number } }) => {
    seen.runs.push(command);
    return {};
  },
}));
vi.mock("@/data/local-store/device", () => ({
  localController: () => ({ getPhase: () => ({ phase: "opening" }) }),
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: vi.fn() }),
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { PrevoirSheet } = await import("./ReportsUnplanned");
const { reportsRead } = await import("./reports-model");
const read = reportsRead(stateFromWorld(exampleWorld), "2026-12-10" as IsoDate);
if (!read) throw new Error("no read");
const habit = {
  kind: "oneOff" as const,
  name: null,
  months: 5,
  count: 15,
  total: 219000,
  perMonth: 43800,
  step: 1000,
  suggested: 44000,
  purchases: [],
};

beforeEach(() => {
  seen.key = null;
  seen.runs.length = 0;
});

it("types 437 €, steps from it, and plans what is shown", async () => {
  // Anew each time: the same element would not draw again.
  const el = () => (
    <PrevoirSheet habit={habit} read={read} onClose={() => {}} available />
  );
  const root = await mount(el());
  const look = async (id: string) => {
    drawn.length = 0;
    await root.rerender(el());
    return drawn.findLast((d) => d.props.testID === id)?.props;
  };
  const press = async (id: string) => {
    const props = await look(id);
    if (!props) throw new Error(`nothing to press: ${id}`);
    await live(() => (props.onPress as () => void)());
  };
  expect(seen.sheet?.keypad).toBeUndefined();
  expect(seen.sheet?.dirty).toBe(false);
  await press("RingPressable");
  expect(seen.sheet?.keypad).toBeDefined();
  expect((await look("entry"))?.text).toBe("44000");
  // Only typed: nothing asked before it leaves.
  expect(seen.sheet?.dirty).toBe(false);
  await live(() => seen.key?.("43700"));
  expect(seen.sheet?.dirty).toBe(true);
  await press("Plus");
  expect(await look("entry")).toMatchObject({ text: "44700", filled: true });
  // Erased: nothing to plan.
  await live(() => seen.key?.(""));
  expect((await look("Ajouter au plan"))?.disabled).toBe(true);
  await live(() => seen.key?.("43750"));
  await press("Ajouter au plan");
  expect(seen.runs[0]?.body?.amount).toBe(43750);
  await root.unmount();
});
