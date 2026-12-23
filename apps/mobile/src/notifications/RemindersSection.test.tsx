// _Réglages_' _Rappels_ block per state (Phase 6 plan, Task N2; settings.md
// § Android layout, § States, § Accessibility; 09-content § Settings).
import { DEFAULT_REMINDERS, type Reminders } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import {
  device,
  flatten,
  type HostNode,
  render,
  type Tree,
} from "@/test/native-host";
import { BUTTON_METRICS } from "@/ui/system/button-look";
import type { NotificationPermission } from "./scheduler";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});
// Pocket's switch row as one Pressable carrying its props.
vi.mock("@/ui/system/Switch", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Switch: (p: {
      label: string;
      supportingText?: string;
      checked: boolean;
      onChange: (v: boolean) => void;
    }) => (
      <Pressable
        testID={`switch:${p.label}`}
        checked={p.checked}
        onPress={() => p.onChange(!p.checked)}
      >
        <Text>{p.label}</Text>
        {p.supportingText ? <Text>{p.supportingText}</Text> : null}
      </Pressable>
    ),
  };
});
vi.mock("@/ui/system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: (p: {
      label: string;
      onPress: () => void;
      variant: string;
      style?: unknown;
    }) => (
      <Pressable
        testID="button"
        onPress={p.onPress}
        variant={p.variant}
        buttonStyle={p.style}
      >
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});

// Réglages' own frame, drawn for real (its busy row's indicator aside).
vi.mock("@expo/ui/jetpack-compose", () => ({ LoadingIndicator: () => null }));
vi.mock("@expo/ui/jetpack-compose/modifiers", () => ({ size: () => null }));
vi.mock("@/ui/system/PocketHost", () => ({ PocketHost: () => null }));
vi.mock("@/ui/system/Icon", () => ({ Icon: () => null }));

// The wiring's modules (the phone's data, Android, the sheet and pickers)
// stay out: the content takes its state as props.
vi.mock("./device", () => ({
  askPermission: vi.fn(),
  openNotificationSettings: vi.fn(),
  permissionStore: { get: () => phone.permission, subscribe: () => () => {} },
}));
const phone = vi.hoisted(() => ({
  data: null as unknown,
  permission: null as string | null,
  save: vi.fn(async () => {}),
  said: vi.fn(),
  felt: vi.fn(),
}));
vi.mock("@/ui/system/haptics", () => ({ haptic: phone.felt }));
vi.mock("@/ui/home/store-data", () => ({
  useStoreData: () => ({ data: phone.data }),
}));
vi.mock("@/ui/home/writes", () => ({ writes: { patchSettings: phone.save } }));
vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({ show: phone.said }),
}));
vi.mock("@/ui/plan/useOnline", () => ({
  writeErrorMessage: (e: Error) => e.message,
}));
vi.mock("@/ui/system/FormSheet", () => ({
  FormSheet: () => null,
  SheetButton: () => null,
}));
vi.mock("@/ui/system/SelectField", () => ({ SelectField: () => null }));
vi.mock("./TimeDialog", () => ({ TimeDialog: () => null }));
vi.mock("./TimeField", () => ({ TimeField: () => null }));

const { RemindersSection, RemindersSectionContent } = await import(
  "./RemindersSection"
);

type Calls = {
  toggle: [string, boolean][];
  edit: string[];
  permission: string[];
};

function section(
  permission: NotificationPermission,
  reminders: Reminders = DEFAULT_REMINDERS,
): { tree: Tree; calls: Calls } {
  const calls: Calls = { toggle: [], edit: [], permission: [] };
  const tree = render(
    <RemindersSectionContent
      reminders={reminders}
      permission={permission}
      onToggle={(kind, on) => calls.toggle.push([kind, on])}
      onEdit={(kind) => calls.edit.push(kind)}
      onPermission={(does) => calls.permission.push(does)}
    />,
  );
  return { tree, calls };
}

function texts(tree: Tree): string[] {
  return tree.nodes
    .filter((n) => n.type === "Text" && n.text)
    .map((n) => n.text);
}

function byTestId(tree: Tree, id: string): HostNode {
  const found = tree.nodes.find((n) => n.props.testID === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
}

function press(node: HostNode): void {
  const handler = node.props.onPress;
  if (typeof handler !== "function") throw new Error("no onPress");
  handler();
}

describe("RemindersSectionContent", () => {
  it("allowed: the title, three rows with their values, the switches on", () => {
    const { tree } = section("granted");
    expect(texts(tree)).toEqual([
      "Rappels",
      "Rappel du soir",
      "À 20 h 30, si rien n’est noté",
      "Point de la semaine",
      "Dimanche à 19 h",
      "Clôture du mois",
      "Le lendemain de la fin du mois",
    ]);
    expect(tree.text("Rappels").props.accessibilityRole).toBe("header");
    for (const label of [
      "Rappel du soir",
      "Point de la semaine",
      "Clôture du mois",
    ]) {
      expect(byTestId(tree, `switch:${label}`).props.checked).toBe(true);
    }
  });

  it("a switch is a single target: a tap toggles it", () => {
    const { tree, calls } = section("granted");
    press(byTestId(tree, "switch:Rappel du soir"));
    press(byTestId(tree, "switch:Clôture du mois"));
    expect(calls.toggle).toEqual([
      ["daily", false],
      ["close", false],
    ]);
  });

  it("the row's value opens its picker (the time, or the day and time), spoken whole", () => {
    const { tree, calls } = section("granted");
    const daily = byTestId(tree, "reminder:daily");
    expect(daily.props).toMatchObject({
      accessibilityRole: "button",
      accessibilityLabel:
        "Rappel du soir, activé, à 20 heures 30, si rien n’est noté.",
      accessibilityHint: "Heure du rappel",
    });
    press(daily);
    const weekly = byTestId(tree, "reminder:weekly");
    expect(weekly.props.accessibilityLabel).toBe(
      "Point de la semaine, activé, dimanche à 19 heures.",
    );
    press(weekly);
    expect(calls.edit).toEqual(["daily", "weekly"]);
    // The close reminder has no time to pick.
    expect(tree.nodes.some((n) => n.props.testID === "reminder:close")).toBe(
      false,
    );
  });

  it("a reminder turned off says so", () => {
    const { tree } = section("granted", {
      ...DEFAULT_REMINDERS,
      dailyEnabled: false,
    });
    expect(byTestId(tree, "switch:Rappel du soir").props.checked).toBe(false);
    expect(byTestId(tree, "reminder:daily").props.accessibilityLabel).toBe(
      "Rappel du soir, désactivé, à 20 heures 30, si rien n’est noté.",
    );
  });

  it("not asked yet: the row on top with Autoriser, the switches off but usable", () => {
    const { tree, calls } = section("undetermined");
    const t = texts(tree);
    expect(t.slice(0, 3)).toEqual([
      "Rappels",
      "Les notifications sont désactivées pour Pocket.",
      "Autoriser",
    ]);
    expect(byTestId(tree, "switch:Rappel du soir").props.checked).toBe(false);
    press(byTestId(tree, "button"));
    press(byTestId(tree, "switch:Point de la semaine"));
    expect(calls.permission).toEqual(["ask"]);
    expect(calls.toggle).toEqual([["weekly", true]]);
  });

  it("not allowed: the rows say off, as their switches show", () => {
    for (const permission of ["undetermined", "denied"] as const) {
      const { tree } = section(permission);
      expect(byTestId(tree, "reminder:daily").props.accessibilityLabel).toBe(
        "Rappel du soir, désactivé, à 20 heures 30, si rien n’est noté.",
      );
      expect(byTestId(tree, "reminder:weekly").props.accessibilityLabel).toBe(
        "Point de la semaine, désactivé, dimanche à 19 heures.",
      );
      // What they're set to still shows.
      expect(texts(tree)).toContain("À 20 h 30, si rien n’est noté");
    }
  });

  it("the value row's ripple is the pressed state layer", async () => {
    const { motion } = await import("@pocket/tokens");
    const { themeFor, withOpacity } = await import("@/ui/theme-map");
    const { colors } = themeFor("light");
    const { tree } = section("granted");
    expect(byTestId(tree, "reminder:daily").props.android_ripple).toEqual({
      color: withOpacity(colors.onSurface, motion.stateLayer.pressed),
    });
  });

  it("sits in Réglages' own frame: one block, a divider between two rows (AM7)", () => {
    expect(
      section("granted").tree.nodes.filter(
        (n) => n.props.testID === "settings-divider",
      ),
    ).toHaveLength(2);
    expect(
      section("denied").tree.nodes.filter(
        (n) => n.props.testID === "settings-divider",
      ),
    ).toHaveLength(3);
  });

  it.each([1, 1.15, 1.3, 2])(
    "lays the value's 48dp target under the switch's, never over it, at %s× (AM7, wave V)",
    (scale) => {
      device.fontScale = scale;
      const { tree } = section("granted");
      for (const kind of ["daily", "weekly"]) {
        const target = byTestId(tree, `reminder:${kind}`);
        const value = target.style;
        // No pull into the switch row: its label line and its 48dp stay
        // whole whatever the text size (D10 keeps two targets).
        expect(value.marginTop ?? 0).toBeGreaterThanOrEqual(0);
        expect(value.top ?? 0).toBeGreaterThanOrEqual(0);
        expect(value.position).toBeUndefined();
        // A full 48dp target of its own, its line on top.
        expect(value.minHeight).toBe(size.touchTarget);
        expect(value.paddingTop).toBe(0);
        expect(value.paddingLeft ?? value.paddingHorizontal).toBe(space[4]);
        // The switch comes first, then its value, as siblings.
        const row = tree.parentOf(target);
        const order = tree.nodes.filter((n) => n.parent === row.id);
        expect(order.indexOf(target)).toBe(order.length - 1);
      }
      device.fontScale = 1;
    },
  );

  it("sets Autoriser flush with the row's text, by its own padding (AM18)", () => {
    const { tree } = section("undetermined");
    expect(
      flatten(byTestId(tree, "button").props.buttonStyle as never),
    ).toMatchObject({ marginLeft: -BUTTON_METRICS.paddingHorizontal });
  });

  it("refused: Ouvrir les réglages", () => {
    const { tree, calls } = section("denied");
    expect(texts(tree).slice(1, 3)).toEqual([
      "Les notifications sont désactivées pour Pocket.",
      "Ouvrir les réglages",
    ]);
    press(byTestId(tree, "button"));
    expect(calls.permission).toEqual(["settings"]);
  });

  it("another day and time read as set", () => {
    const { tree } = section("granted", {
      ...DEFAULT_REMINDERS,
      dailyTime: "21:05",
      weeklyDay: 1,
      weeklyTime: "08:00",
    });
    expect(texts(tree)).toContain("À 21 h 05, si rien n’est noté");
    expect(texts(tree)).toContain("Lundi à 8 h");
  });
});

// The weekly sheet's day options: Lundi … Dimanche, no _Pas de jour fixe_.
describe("weekDayOptions", async () => {
  const { weekDayOptions } = await import("./RemindersSection");
  it("lists the seven days", () => {
    expect(weekDayOptions().map((o) => o.label)).toEqual([
      "Lundi",
      "Mardi",
      "Mercredi",
      "Jeudi",
      "Vendredi",
      "Samedi",
      "Dimanche",
    ]);
    expect(weekDayOptions()[6]?.value).toBe("7");
  });
});

// SY-05: as every other write.
describe("a change that fails to save", () => {
  it("says so in a snackbar; one that saves says nothing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    // Android has asked already: the switch only saves.
    phone.permission = "granted";
    phone.data = { settings: { reminders: DEFAULT_REMINDERS } };
    const toggle = async () => {
      const tree = render(<RemindersSection />);
      const row = tree.nodes.find((n) =>
        String(n.props.testID).startsWith("switch:"),
      );
      if (!row) throw new Error("no switch");
      press(row);
      await new Promise((done) => setTimeout(done, 0));
    };
    await toggle();
    expect(phone.save).toHaveBeenCalledOnce();
    expect(phone.said).not.toHaveBeenCalled();
    expect(phone.felt).not.toHaveBeenCalled();
    phone.save.mockRejectedValueOnce(new Error("Pas enregistré"));
    await toggle();
    expect(phone.said).toHaveBeenCalledExactlyOnceWith({
      message: "Pas enregistré",
    });
    expect(phone.felt).toHaveBeenCalledExactlyOnceWith("reject");
  });
});
