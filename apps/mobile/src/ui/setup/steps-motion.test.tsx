// Setup in motion (06-motion § Transitions, shared axis X; motion round, M4):
// a step takes the place of another in one screen, by direction, and only the
// first one arrives; a row the person adds opens, one a sync brings fades.
import { motion } from "@pocket/tokens";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { live, mount } from "@/test/live-render";
import {
  drawn,
  lastDrawn,
  layOut,
  moves,
  phone,
  reset,
  shownTexts,
} from "@/test/motion-host";
import { flatten } from "@/test/native-host";
import { noteOwnChange } from "../own-change";
import { themeFor } from "../theme-map";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  focused: [] as (() => unknown)[],
  announced: [] as string[],
  radio: null as Record<string, unknown> | null,
  editor: null as Record<string, unknown> | null,
  buttons: new Map<string, () => void>(),
}));
const nothing = () => null;

vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/motion-host");
  const { useLayoutEffect } = await import("react");
  return {
    ...reactNative,
    // The host gives a ref nothing: here, the props of the text it is on.
    Text: (p: Props) => {
      const ref = p.ref as { current: unknown } | undefined;
      useLayoutEffect(() => {
        if (!ref) return;
        ref.current = p;
        return () => {
          ref.current = null;
        };
      });
      return reactNative.Text(p);
    },
    AccessibilityInfo: {
      ...reactNative.AccessibilityInfo,
      announceForAccessibility: (text: string) => seen.announced.push(text),
    },
  };
});
vi.mock("./removal", () => ({
  RemoveButton: () => null,
  useRemoval: () => async () => {},
}));
vi.mock("@/data/local-store", () => ({ useLocalStore: () => null }));
vi.mock("../home/writes", () => ({ writes: {} }));
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("@/data/local-store", () => ({ useLocalStore: () => null }));
vi.mock("../objects/focus", () => ({
  focusOn: (view: () => unknown) => seen.focused.push(view),
}));
vi.mock("../plan/pocket-store", () => ({ localApi: {} }));
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "Erreur" }));
vi.mock("../plan/GroupEditorSheet", () => ({
  GroupEditorSheet: (p: Props) => {
    seen.editor = p;
    return null;
  },
}));
vi.mock("../pocket/GroupAvatar", () => ({ GroupAvatar: nothing }));
vi.mock("../system/BottomBar", () => ({
  BottomBar: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../system/Screen", () => ({
  ScreenScrollView: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../system/Button", () => ({
  Button: (p: { label: string; onPress: () => void }) => {
    seen.buttons.set(p.label, p.onPress);
    return null;
  },
}));
vi.mock("../system/RadioGroup", () => ({
  RadioGroup: (p: Props) => {
    seen.radio = p;
    return null;
  },
}));
vi.mock("../system/Checkbox", async () => {
  const { Text } = await import("react-native");
  return { Checkbox: (p: { label: string }) => <Text>{p.label}</Text> };
});
vi.mock("../system/FormError", () => ({ FormError: nothing }));
vi.mock("../system/FormSheet", () => ({
  FormSheet: nothing,
  SheetButton: nothing,
}));
vi.mock("../system/Icon", () => ({ Icon: nothing }));
vi.mock("../system/IconButton", () => ({ IconButton: nothing }));
vi.mock("../system/Chip", () => ({ Chip: nothing }));
vi.mock("../system/AmountField", () => ({ AmountField: nothing }));
vi.mock("../system/SelectField", async () => {
  const { Text } = await import("react-native");
  return { SelectField: (p: { label: string }) => <Text>{p.label}</Text> };
});
vi.mock("../system/Switch", () => ({ Switch: nothing }));
vi.mock("../system/TextField", () => ({ TextField: nothing }));
vi.mock("../system/haptics", () => ({ haptic: nothing }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { Steps, StepLayout } = await import("./frame");
const { SETUP_PHASE_STEPS, STEP_TITLES } = await import("./steps");
const { AccountsStep } = await import("./steps/AccountsStep");
const { GroupsStep } = await import("./steps/GroupsStep");
const { StartDayStep } = await import("./steps/StartDayStep");

type Step = (typeof SETUP_PHASE_STEPS)[number];
const world = () => applyQueue(bootstrapFixture(), emptyQueue());
const at = (
  step: Step,
  content: ReactNode = (
    <StepLayout errorBox={null} bottom={null}>
      {null}
    </StepLayout>
  ),
  data = world(),
  skipped: number[] = [],
) => (
  <Steps
    value={
      {
        step,
        steps: SETUP_PHASE_STEPS,
        data,
        rules: data.rules,
        today: "2026-12-10",
        current: "2026-12",
        help: "",
        restart: false,
        skipped,
      } as never
    }
  >
    {content}
  </Steps>
);
const later = () => live(() => vi.advanceTimersByTime(1000));
const slidFrom = (x: number) =>
  drawn.some(
    (d) =>
      JSON.stringify(flatten(d.props.style).transform) ===
      JSON.stringify([{ translateX: x }]),
  );
type Exit = (v: object) => {
  animations: { transform?: { translateX: { to: number } }[] };
};
const exitsTo = () =>
  drawn.flatMap((d) =>
    d.props.exiting
      ? [
          (d.props.exiting as Exit)({}).animations.transform?.[0]?.translateX
            .to ?? 0,
        ]
      : [],
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(1000);
  reset();
  seen.focused = [];
  seen.announced = [];
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

describe("the steps", () => {
  it("the first arrives; the next comes from the right, without an arrival", async () => {
    const root = await mount(at("start-day"));
    expect(moves.map((m) => m.config.stiffness)).toContain(
      motion.standard.spatialDefault.stiffness,
    );
    await later();
    expect(seen.focused).toEqual([]);
    reset();
    await root.rerender(at("accounts"));
    expect(slidFrom(motion.offset.sharedAxis)).toBe(true);
    expect(exitsTo()).toEqual([-motion.offset.sharedAxis]);
    // The rows' rise is `standard.spatialDefault`: none.
    expect(
      moves.filter(
        (m) => m.config.stiffness === motion.standard.spatialDefault.stiffness,
      ),
    ).toEqual([]);
    await root.unmount();
  });

  it("back comes from the left", async () => {
    const root = await mount(at("accounts"));
    await later();
    reset();
    await root.rerender(at("start-day"));
    expect(slidFrom(-motion.offset.sharedAxis)).toBe(true);
    expect(exitsTo()).toEqual([motion.offset.sharedAxis]);
    await root.unmount();
  });

  it("with motion removed, the steps fade in place", async () => {
    phone.reduced = true;
    const root = await mount(at("start-day"));
    await later();
    reset();
    phone.reduced = true;
    await root.rerender(at("accounts"));
    expect(slidFrom(motion.offset.sharedAxis)).toBe(false);
    expect(exitsTo()).toEqual([0]);
    await root.unmount();
  });

  it("the one that leaves keeps its own title until it is gone", async () => {
    const root = await mount(at("start-day"));
    await later();
    reset();
    await root.rerender(at("accounts"));
    const titles = shownTexts().filter((t) =>
      Object.values(STEP_TITLES).includes(t),
    );
    expect(titles[0]).not.toBe(STEP_TITLES.accounts);
    expect(titles.at(-1)).toBe(STEP_TITLES.accounts);
    await root.unmount();
  });

  it("the highlighter comes from the step before", async () => {
    const { pocket, colors } = themeFor("light");
    const root = await mount(at("start-day"));
    await later();
    reset();
    await root.rerender(at("accounts"));
    // The new step's wells, as they first draw: where the last one left them.
    const wells = drawn
      .map((d) => flatten(d.props.style).backgroundColor)
      .filter((c) => c !== undefined)
      .slice(-12, -6);
    expect(wells.slice(0, 2)).toEqual([
      pocket.highlight,
      colors.surfaceContainerHigh,
    ]);
    expect(moves.map((m) => String(m.to))).toEqual(
      expect.arrayContaining([pocket.ink, pocket.highlight]),
    );
    await root.unmount();
  });

  it("TalkBack goes to the new step's title, once it shows", async () => {
    const root = await mount(at("start-day"));
    await later();
    await root.rerender(at("accounts"));
    expect(seen.focused).toEqual([]);
    await later();
    expect(seen.focused).toHaveLength(1);
    expect(seen.focused[0]?.()).toMatchObject({
      accessibilityRole: "header",
      children: STEP_TITLES.accounts,
    });
    await root.unmount();
  });

  it("the last step says the skipped one in the title TalkBack goes to", async () => {
    const passed = "Étape passée\u00a0: Poches.";
    const root = await mount(at("lines", undefined, undefined, [3]));
    await later();
    await root.rerender(at("already", undefined, undefined, [3]));
    await later();
    const title = seen.focused[0]?.() as { accessibilityLabel: string };
    expect(title.accessibilityLabel).toContain(STEP_TITLES.already);
    expect(title.accessibilityLabel.endsWith(` ${passed}`)).toBe(true);
    // An announcement would be cut off by the focus.
    expect(seen.announced).toEqual([]);
    await root.unmount();
  });

  it("opened on the last step, no focus moves: the skipped one is announced, once", async () => {
    const last = () => at("already", undefined, undefined, [3]);
    const root = await mount(last());
    await root.rerender(last());
    await later();
    expect(seen.focused).toEqual([]);
    expect(seen.announced).toEqual(["Étape passée\u00a0: Poches."]);
    await root.unmount();
  });

  it("before the last step, nothing is said of a skipped one", async () => {
    const root = await mount(at("groups", undefined, undefined, [3]));
    await root.rerender(at("lines", undefined, undefined, [3]));
    await later();
    const title = seen.focused[0]?.() as { accessibilityLabel: string };
    expect(title.accessibilityLabel).not.toContain("passée");
    expect(seen.announced).toEqual([]);
    await root.unmount();
  });
});

describe("what a step gains", () => {
  const folds = () =>
    drawn.filter((d) => flatten(d.props.style).height === 0).length;
  const withAccount = () => {
    const data = world();
    const [first] = data.accounts;
    if (!first) throw new Error("no account");
    return {
      ...data,
      accounts: [
        ...data.accounts,
        { ...first, id: "new" as typeof first.id, name: "Livret" },
      ],
    };
  };

  it("an account the person adds opens its row; a synced one only fades", async () => {
    for (const own of [true, false]) {
      const root = await mount(at("accounts", <AccountsStep />));
      await later();
      reset();
      if (own) noteOwnChange();
      await root.rerender(at("accounts", <AccountsStep />, withAccount()));
      expect(shownTexts()).toContain("Livret");
      expect(folds() > 0).toBe(own);
      await root.unmount();
      await later();
    }
  });

  it("a new group opens its row", async () => {
    const root = await mount(at("groups", <GroupsStep />));
    await later();
    await live(() => seen.buttons.get("Nouveau groupe")?.());
    reset();
    await live(() =>
      (seen.editor as { onSave: (look: object) => void }).onSave({
        name: "Jardin",
        icon: "cottage",
        color: "blue",
      }),
    );
    expect(shownTexts()).toContain("Jardin");
    expect(folds()).toBeGreaterThan(0);
    await root.unmount();
  });

  it("Un autre jour opens the day under the choice, and closes on another", async () => {
    const root = await mount(at("start-day", <StartDayStep />));
    await later();
    reset();
    const choose = (v: string) =>
      live(() => (seen.radio as { onChange: (v: string) => void }).onChange(v));
    await choose("other");
    expect(folds()).toBeGreaterThan(0);
    await layOut(80);
    await later();
    reset();
    await choose("5");
    const leaving = lastDrawn(
      (p) => p.importantForAccessibility === "no-hide-descendants",
    );
    expect(leaving.pointerEvents).toBe("none");
    await later();
    await root.unmount();
  });
});
