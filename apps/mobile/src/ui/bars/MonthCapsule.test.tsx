// The month arrows as Pocket's own keys (round 2 § Item 8, option A): two
// 44 × 38dp keys on the keypad's press base, 6dp apart, each in a 48dp
// target that is layout. Disabled: flat, no base, onSurface 6 %, the
// chevron 38 %. The step's `SEGMENT_TICK` stays the only haptic.
import { motion, size } from "@pocket/tokens";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type HostNode, render, type Tree } from "@/test/native-host";
import { themeFor, withOpacity } from "../theme-map";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    default: { View, Text },
    ReduceMotion: { Never: "never" },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
const haptics = vi.hoisted(() => ({ calls: [] as string[] }));
vi.mock("../system/haptics", () => ({
  haptic: (kind: string) => haptics.calls.push(kind),
}));
vi.mock("../system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name, color }: { name: string; color: string }) => (
      <View icon={name} color={color} />
    ),
  };
});
vi.mock("../system/Tooltip", () => ({
  usePlainTooltip: () => ({ show: () => {}, tooltip: null }),
}));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
const scheme = vi.hoisted(() => ({ now: "light" as "light" | "dark" }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor(scheme.now) };
});

const { MonthCapsule } = await import("./MonthCapsule");
const theme = themeFor("light");

function keys(
  canPrevious: boolean,
  canNext: boolean,
  onStep: (step: -1 | 1) => void = () => {},
  raised = false,
) {
  const tree = render(
    <MonthCapsule
      canPrevious={canPrevious}
      canNext={canNext}
      onStep={onStep}
      raised={raised}
    />,
  );
  const targets = tree.nodes.filter((n) => n.type === "Pressable");
  return { tree, targets };
}

function under(tree: Tree, node: HostNode, ancestor: HostNode): boolean {
  let at = node;
  while (at.parent !== null) {
    if (at.parent === ancestor.id) return true;
    at = tree.parentOf(at);
  }
  return false;
}

/** The key's face: the view under the target holding the chevron. */
function face(tree: Tree, target: HostNode): HostNode {
  const icon = tree.nodes.find((n) => n.props.icon && under(tree, n, target));
  if (!icon) throw new Error("no chevron");
  return tree.parentOf(icon);
}

/** The views under the target that draw a press base. */
function bases(tree: Tree, target: HostNode): HostNode[] {
  return tree.nodes.filter(
    (n) =>
      n.style.backgroundColor === theme.pocket.pressBaseKey &&
      tree.parentOf(n).parent === target.id,
  );
}

describe("MonthCapsule (round 2 § Item 8, two keys)", () => {
  beforeEach(() => {
    haptics.calls = [];
    scheme.now = "light";
  });

  // Found on the emulator: in dark, the bar content scrolls under is
  // surfaceContainer, which is also pocket.field, so the faces vanished.
  it("lifts the faces to pocket.fieldRaised once content is under the header", () => {
    scheme.now = "dark";
    const dark = themeFor("dark");
    expect(dark.pocket.fieldRaised).not.toBe(dark.colors.surfaceContainer);
    const atRest = keys(true, true);
    for (const target of atRest.targets) {
      expect(face(atRest.tree, target).style.backgroundColor).toBe(
        dark.pocket.field,
      );
    }
    const raised = keys(true, false, () => {}, true);
    const [enabled, disabled] = raised.targets;
    if (!enabled || !disabled) throw new Error("two keys");
    expect(face(raised.tree, enabled).style.backgroundColor).toBe(
      dark.pocket.fieldRaised,
    );
    // A disabled key stays flat onSurface 6 %, raised or not.
    expect(face(raised.tree, disabled).style.backgroundColor).toBe(
      withOpacity(
        dark.colors.onSurface,
        motion.stateLayer.disabledContainer / 2,
      ),
    );
  });

  it("is two keys in a row 6dp apart, with no capsule, border or divider", () => {
    const { tree, targets } = keys(true, true);
    expect(targets).toHaveLength(2);
    const row = tree.commonParent(
      targets[0] as HostNode,
      targets[1] as HostNode,
    );
    expect(row.style).toMatchObject({
      flexDirection: "row",
      gap: 6,
      flexShrink: 0,
    });
    expect(row.style.borderWidth).toBeUndefined();
    expect(row.style.height).toBeUndefined();
    expect(
      tree.nodes.some((n) => n.style.width === 1 && n.style.height === 20),
    ).toBe(false);
  });

  it("names the keys Mois précédent and Mois suivant, chevrons left and right", () => {
    const { tree, targets } = keys(true, true);
    expect(targets.map((t) => t.props.accessibilityLabel)).toEqual([
      "Mois précédent",
      "Mois suivant",
    ]);
    expect(
      tree.nodes.filter((n) => n.props.icon).map((n) => n.props.icon),
    ).toEqual(["chevron_left", "chevron_right"]);
  });

  it("makes each target 48 × 48dp pulled back to the 44 × 41dp key (no hitSlop)", () => {
    const { targets } = keys(true, true);
    for (const target of targets) {
      expect(target.style).toMatchObject({
        width: size.touchTarget,
        height: size.touchTarget,
        marginHorizontal: -2,
        marginVertical: -3.5,
        alignItems: "center",
        justifyContent: "center",
      });
      expect(target.props.hitSlop).toBeUndefined();
    }
  });

  it("draws an enabled key 44 × 38dp, corner.medium, on pocket.field, on the keypad's base", () => {
    const { tree, targets } = keys(true, true);
    for (const target of targets) {
      const key = face(tree, target);
      expect(key.style).toMatchObject({
        width: size.monthCapsuleButtonWidth,
        height: size.monthCapsuleButtonHeight,
        borderRadius: 12,
        backgroundColor: theme.pocket.field,
      });
      const [base] = bases(tree, target);
      expect(base?.style).toMatchObject({
        top: size.pressDepth,
        borderRadius: 12,
      });
      // The base is inside the key's box: 38dp and 3dp of room.
      expect(tree.parentOf(key).style.paddingBottom).toBe(size.pressDepth);
    }
    const chevron = tree.nodes.find((n) => n.props.icon === "chevron_left");
    expect(chevron?.props.color).toBe(theme.colors.onSurface);
  });

  it("draws a disabled key flat: no base, onSurface 6 %, chevron 38 %, its room kept", () => {
    const { tree, targets } = keys(true, false);
    const next = targets[1] as HostNode;
    expect(next.props.disabled).toBe(true);
    expect(next.props.accessibilityState).toMatchObject({ disabled: true });
    expect(bases(tree, next)).toHaveLength(0);
    const key = face(tree, next);
    expect(key.style.backgroundColor).toBe(
      withOpacity(theme.colors.onSurface, 0.06),
    );
    expect(tree.parentOf(key).style.paddingBottom).toBe(size.pressDepth);
    const chevron = tree.nodes.find((n) => n.props.icon === "chevron_right");
    expect(chevron?.props.color).toBe(
      withOpacity(theme.colors.onSurface, motion.stateLayer.disabledContent),
    );
    // The previous key still sits on its base.
    expect(bases(tree, targets[0] as HostNode)).toHaveLength(1);
  });

  it("steps on release with no press-in haptic of its own (the step's SEGMENT_TICK is the one)", () => {
    const steps: number[] = [];
    const { targets } = keys(true, true, (s) => steps.push(s));
    const [previous, next] = targets as [HostNode, HostNode];
    (previous.props.onPressIn as () => void)();
    expect(steps).toEqual([]);
    expect(haptics.calls).toEqual([]);
    (previous.props.onPress as () => void)();
    (next.props.onPress as () => void)();
    expect(steps).toEqual([-1, 1]);
  });
});
