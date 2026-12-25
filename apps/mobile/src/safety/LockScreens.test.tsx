// The lock screen and Réglages › Sécurité (app-lock.md § Android layout,
// § States, § Accessibility).
import { size, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { type HostNode, render, type Tree, View } from "@/test/native-host";
import { BUTTON_METRICS } from "@/ui/system/button-look";

const lock = vi.hoisted(() => ({
  state: "open" as "open" | "locked",
  unread: false,
}));
const exits = vi.hoisted(() => ({ count: 0 }));

vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return {
    ...m.reactNative,
    // A window of its own (an Android dialog), as React Native's Modal is.
    Modal: (p: Record<string, unknown> & { children?: ReactNode }) => (
      <m.View testID="modal-window" {...p} />
    ),
    StyleSheet: {
      ...m.reactNative.StyleSheet,
      absoluteFill: { position: "absolute" },
    },
    AccessibilityInfo: { announceForAccessibility() {} },
    AppState: {
      currentState: "active",
      addEventListener: () => ({ remove() {} }),
    },
    BackHandler: {
      addEventListener: () => ({ remove() {} }),
      exitApp() {
        exits.count++;
      },
    },
  };
});
vi.mock("expo-status-bar", () => ({ StatusBar: () => null }));
vi.mock("react-native-svg", async () => {
  const { View } = await import("@/test/native-host");
  return { default: View, Path: View };
});
const code = vi.hoisted(() => ({ note: null as string | null }));
vi.mock("@/keys/pairing-lock-note", () => ({
  usePairingLockNote: () => code.note,
}));
const way = vi.hoisted(() => ({ note: null as string | null, started: 0 }));
vi.mock("expo-router", () => ({ router: { replace() {} } }));
vi.mock("./LockedSignOut", () => ({
  useLockedSignOut: () => ({
    busy: false,
    note: way.note,
    start: () => void way.started++,
    dialog: null,
  }),
}));
vi.mock("./lock-device", () => ({
  appLock: {
    unread: () => lock.unread,
    getState: () => lock.state,
    unlock: async () => {},
    enabled: () => false,
    subscribe: () => () => {},
  },
  openSecuritySettings: async () => {},
  phoneHasScreenLock: async () => true,
}));
vi.mock("@/ui/system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name, color }: { name: string; color: string }) => (
      <View testID={`icon-${name}`} color={color} />
    ),
  };
});
vi.mock("@/ui/system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: (p: {
      label: string;
      testID?: string;
      icon?: string;
      tone?: string;
      variant: string;
      style?: unknown;
    }) => (
      <Pressable
        style={p.style}
        testID={p.testID ?? p.label}
        icon={p.icon}
        tone={p.tone}
        variant={p.variant}
      >
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("@/ui/system/Switch", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Switch: (p: {
      label: string;
      supportingText?: string;
      checked: boolean;
      disabled?: boolean;
      testID?: string;
    }) => (
      <View
        testID={p.testID}
        label={p.label}
        supportingText={p.supportingText}
        checked={p.checked}
        disabled={p.disabled}
      />
    ),
  };
});
vi.mock("@/ui/settings/SettingsBlock", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    SettingsSection: (p: { title?: string; children: ReactNode }) => (
      <View>
        <Text testID="section-title">{p.title}</Text>
        {p.children}
      </View>
    ),
  };
});
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});

const { LockGate, LockScreen, SecurityContent } = await import("./LockParts");
const { themeFor } = await import("@/ui/theme-map");
const pocket = themeFor("light").pocket;

const byId = (tree: Tree, id: string): HostNode | undefined =>
  tree.nodes.find((n) => n.props.testID === id);
const texts = (tree: Tree) => tree.nodes.map((n) => n.text).filter(Boolean);

describe("the lock screen", () => {
  it("only the brand surface, the pocket with its lock, the title and _Déverrouiller_", () => {
    const tree = render(<LockScreen onUnlock={() => {}} />);
    const screen = byId(tree, "lock-screen") as HostNode;
    expect(screen.style.backgroundColor).toBe(pocket.brand);
    expect(screen.style.position).toBe("absolute");
    expect(texts(tree)).toEqual(["Pocket est verrouillé", "Déverrouiller"]);
    expect(tree.text("Pocket est verrouillé").props.accessibilityRole).toBe(
      "header",
    );
    expect(byId(tree, "icon-lock")?.props.color).toBe(pocket.brand);
    const unlock = byId(tree, "lock-unlock") as HostNode;
    // A text button on the blue, never a pill.
    expect(unlock.props.variant).toBe("text");
    expect(unlock.props.tone).toBe("onBrand");
    expect(unlock.props.icon).toBe("fingerprint");
    // Centered under the title, not at the button's own start edge.
    expect(unlock.style.alignSelf).toBe("center");
  });
});

describe("the lock whose setting can't be read", () => {
  const LINE =
    "Pocket ne peut pas lire le réglage du verrouillage. Déverrouille-le avec ton empreinte ou le code du téléphone, ou déconnecte-toi.";
  const gate = () => render(<LockGate>{null}</LockGate>);

  it("says so, with both ways out", () => {
    lock.state = "locked";
    lock.unread = true;
    const tree = gate();
    expect(texts(tree)).toEqual([
      "Pocket est verrouillé",
      LINE,
      "Déverrouiller",
      "Se déconnecter",
    ]);
    expect(byId(tree, "lock-sign-out")?.props).toMatchObject({
      variant: "text",
      tone: "onBrand",
    });
    // What a sign-out that failed says takes its place.
    way.note = "Les données de ce téléphone n’ont pas pu être effacées.";
    expect(texts(gate())).toContain(way.note);
    way.note = null;
    lock.unread = false;
    lock.state = "open";
  });

  it("read as ever: one way, nothing more", () => {
    lock.state = "locked";
    expect(byId(gate(), "lock-sign-out")).toBeUndefined();
    lock.state = "open";
  });
});

describe("the lock over the app", () => {
  const gate = () =>
    render(
      <LockGate>
        <View testID="budget" />
      </LockGate>,
    );

  it("open: the app, no lock window", () => {
    lock.state = "open";
    const tree = gate();
    expect(byId(tree, "budget")).toBeDefined();
    expect(byId(tree, "modal-window")).toBeUndefined();
  });

  it("locked: the lock screen in a window of its own, above the sheets and dialogs open in theirs", () => {
    lock.state = "locked";
    const tree = gate();
    const window = byId(tree, "modal-window") as HostNode;
    expect(window.props).toMatchObject({
      visible: true,
      transparent: false,
      animationType: "none",
      statusBarTranslucent: true,
      navigationBarTranslucent: true,
    });
    const screen = byId(tree, "lock-screen") as HostNode;
    expect(tree.parentOf(screen).id).toBe(window.id);
    // Back, which goes to that window: leaves Pocket.
    exits.count = 0;
    (window.props.onRequestClose as () => void)();
    expect(exits.count).toBe(1);
    lock.state = "open";
  });

  it("says why to unlock while a pairing code waits, and only then", () => {
    lock.state = "locked";
    expect(texts(gate())).toEqual(["Pocket est verrouillé", "Déverrouiller"]);
    code.note = "Déverrouille Pocket pour ajouter l’appareil.";
    expect(texts(gate())).toEqual([
      "Pocket est verrouillé",
      "Déverrouille Pocket pour ajouter l’appareil.",
      "Déverrouiller",
    ]);
    code.note = null;
    lock.state = "open";
  });
});

function security(over: Partial<Parameters<typeof SecurityContent>[0]> = {}) {
  return render(
    <SecurityContent
      enabled={false}
      screenLock={true}
      onToggle={() => {}}
      onOpenSettings={() => {}}
      {...over}
    />,
  );
}

describe("Réglages › Sécurité", () => {
  it("off by default: the switch and its help", () => {
    const tree = security();
    expect(byId(tree, "section-title")?.text).toBe("Sécurité");
    const s = byId(tree, "lock-switch") as HostNode;
    expect(s.props).toMatchObject({
      label: "Verrouiller Pocket",
      supportingText:
        "Empreinte ou code du téléphone, à l’ouverture et après 5 minutes sans Pocket.",
      checked: false,
      disabled: false,
    });
    expect(byId(tree, "lock-no-screen-lock")).toBeUndefined();
  });

  it("on: checked", () => {
    expect(
      byId(security({ enabled: true }), "lock-switch")?.props.checked,
    ).toBe(true);
  });

  it("no screen lock on the phone: the row above, with _Ouvrir les réglages_, read first; the switch disabled", () => {
    const tree = security({ screenLock: false });
    const row = byId(tree, "lock-no-screen-lock") as HostNode;
    const s = byId(tree, "lock-switch") as HostNode;
    expect(row.id).toBeLessThan(s.id);
    expect(byId(tree, "icon-info")).toBeDefined();
    expect(texts(tree)).toContain(
      "Ajoute d’abord un verrouillage d’écran à ton téléphone.",
    );
    expect(byId(tree, "Ouvrir les réglages")).toBeDefined();
    expect(s.props).toMatchObject({ disabled: true, checked: false });
  });

  it("sets _Ouvrir les réglages_ on the note's text column, by its own padding (AM18)", () => {
    const tree = security({ screenLock: false });
    const action = byId(tree, "Ouvrir les réglages") as HostNode;
    expect(action.style.marginLeft).toBe(
      size.icon + space[4] - BUTTON_METRICS.paddingHorizontal,
    );
  });

  it("no screen lock any more, the lock still on: it shows on and can be turned off", () => {
    const tree = security({ enabled: true, screenLock: false });
    expect(byId(tree, "lock-no-screen-lock")).toBeDefined();
    expect(byId(tree, "lock-switch")?.props).toMatchObject({
      disabled: false,
      checked: true,
    });
  });
});
