// _Réglages_' body in each state (settings.md § Android layout, § States,
// § Accessibility; Phase 6 plan, Task MS1).
import { DISCOVER_COPY, type Id } from "@pocket/shared";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { device, type HostNode, render, type Tree } from "@/test/native-host";
import { themeFor } from "../theme-map";

const openURL = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return { ...m.reactNative, Linking: { openURL } };
});
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("@/data/api", () => ({ API_URL: "http://test", api: {} }));
vi.mock("@/data/export-device", () => ({}));
vi.mock("@/data/local-store", () => ({
  useLocalStore: () => null,
  useRelaySync: () => ({ state: "idle", outbox: 0, lastSyncedAt: null }),
}));
vi.mock("../home/store-data", () => ({ useStoreData: () => ({ data: null }) }));
vi.mock("../home/restart-offer", () => ({
  useRestartOffer: () => ({ home: false, settings: null, later: () => {} }),
}));
vi.mock("../home/writes", () => ({ writes: {} }));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("@/notifications", async () => {
  const { View } = await import("@/test/native-host");
  return { RemindersSection: () => <View testID="reminders" /> };
});
vi.mock("@/keys", async () => {
  const { View } = await import("@/test/native-host");
  return { SyncSection: () => <View testID="sync-section" /> };
});
vi.mock("@/safety", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    SecuritySection: () => <View testID="security-section" />,
    PlainExportNote: () => <Text>Ce fichier est lisible par qui l’ouvre.</Text>,
  };
});
vi.mock("@/update", async () => {
  const { View } = await import("@/test/native-host");
  return { VersionRow: () => <View testID="version-row" /> };
});
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../system/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => children,
  ScreenScrollView: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("./StartDaySheet", () => ({}));
vi.mock("../account/AccountSection", () => ({
  useAccountQuestion: () => null,
  AccountSection: () => null,
}));
vi.mock("./open-export", () => ({}));
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View } = await import("@/test/native-host");
  const Nothing = () => null;
  return {
    LoadingIndicator: (p: { color?: string }) => (
      <View testID="compose-loading" color={p.color} />
    ),
    Box: Nothing,
    Icon: Nothing,
    Text: Nothing,
    DropdownMenuGroup: Nothing,
    DropdownMenuPopup: Nothing,
    SelectableDropdownMenuItem: Object.assign(Nothing, {
      Text: Nothing,
      TrailingContent: Nothing,
    }),
  };
});
vi.mock("@expo/ui/jetpack-compose/modifiers", () => ({
  fillMaxSize: () => ({}),
  fillMaxWidth: () => ({}),
  selectable: () => ({}),
  verticalScroll: () => ({}),
  size: () => ({}),
  width: () => ({}),
}));
vi.mock("../system/PocketHost", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketHost: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("../system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
    useSymbolSource: () => null,
  };
});
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: (p: { label: string; onPress: () => void }) => (
      <Pressable onPress={p.onPress}>
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { SettingsContent } = await import("./SettingsScreen");
type Props = Parameters<typeof SettingsContent>[0];

const ONLINE_ONLY = "Disponible en ligne";

function show(over: Partial<Props> = {}): Tree {
  const props: Props = {
    startDay: {
      value: "Le 5 (5 déc. → 4 janv.)",
      spoken: "Début du mois, le 5.",
    },
    defaultAccount: {
      id: "a" as Id,
      name: "Compte courant",
      choices: [
        { value: "a" as Id, label: "Compte courant" },
        { value: "b" as Id, label: "Livret A" },
      ],
    },
    exporting: null,
    unsent: null,
    synced: "Synchronisé à 14 h 32",
    restart: null,
    onRestart: () => {},
    onStartDay: () => {},
    onDefaultAccount: () => {},
    onExport: () => {},
    onDiscover: () => {},
    ...over,
  };
  return render(<SettingsContent {...props} />);
}

describe("the restart's row (settings.md § Starting again)", () => {
  const until = "Possible jusqu’au 4 janvier";
  it("sits in _Budget_ while the month can restart, and says until when", () => {
    const tree = show({ restart: { until } });
    const row = byTestId(tree, "settings-restart");
    expect(row.props.accessibilityLabel).toBe(
      `Repartir de tes soldes d’aujourd’hui, ${until}`,
    );
  });
  it("is gone otherwise", () => {
    const tree = show({ restart: null });
    expect(tree.nodes.some((n) => n.props.testID === "settings-restart")).toBe(
      false,
    );
  });
});

const byTestId = (tree: Tree, id: string): HostNode => {
  const found = tree.nodes.find((n) => n.props.testID === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};

/** Whether `node` sits under `ancestor`. */
function within(tree: Tree, node: HostNode, ancestor: HostNode): boolean {
  let at: HostNode | undefined = node;
  while (at) {
    if (at.id === ancestor.id) return true;
    const parent: number | null = at.parent;
    at = tree.nodes.find((n) => n.id === parent);
  }
  return false;
}

const texts = (tree: Tree) =>
  tree.nodes.filter((n) => n.type === "Text").map((n) => n.text);

afterEach(() => {
  device.fontScale = 1;
});

it("Découvrir Pocket is a row of its own, before the version", () => {
  const onDiscover = vi.fn();
  const tree = show({ onDiscover });
  const row = byTestId(tree, "settings-discover");
  expect(row.props.accessibilityLabel).toBe(
    `${DISCOVER_COPY.title}, ${DISCOVER_COPY.rowDetail}`,
  );
  (row.props.onPress as () => void)();
  expect(onDiscover).toHaveBeenCalledTimes(1);
  const at = (id: string) => tree.nodes.indexOf(byTestId(tree, id));
  expect(at("security-section")).toBeLessThan(at("settings-discover"));
  expect(at("settings-discover")).toBeLessThan(at("version-row"));
});

// SY-09: signed in, the page is one press away, as on the web.
it("the footer links to Confidentialité", () => {
  const tree = show();
  let link = tree.text("Confidentialité");
  while (link.props.onPress === undefined) link = tree.parentOf(link);
  (link.props.onPress as () => void)();
  expect(openURL).toHaveBeenCalledExactlyOnceWith(
    "http://test/confidentialite",
  );
});

describe("SettingsContent", () => {
  it("shows the sections in order: Budget, Rappels, Synchronisation (with the backup tools, sync off), Sécurité, Mes données, the version, the footer", () => {
    const tree = show();
    const order = tree.nodes
      .map((n) =>
        n.type === "Text" && ["Budget", "Mes données"].includes(n.text)
          ? n.text
          : [
                "reminders",
                "sync-section",
                "security-section",
                "version-row",
              ].includes(String(n.props.testID))
            ? String(n.props.testID)
            : null,
      )
      .filter(Boolean);
    expect(order).toEqual([
      "Budget",
      "reminders",
      "sync-section",
      "security-section",
      "Mes données",
      "version-row",
    ]);
    expect(tree.text("Synchronisé à 14 h 32")).toBeTruthy();
  });

  it("reads each budget row's value under its label, the section titles as headers", () => {
    const tree = show();
    expect(tree.text("Budget").props.accessibilityRole).toBe("header");
    expect(tree.text("Mes données").props.accessibilityRole).toBe("header");
    const start = byTestId(tree, "settings-start-day");
    expect(within(tree, tree.text("Le 5 (5 déc. → 4 janv.)"), start)).toBe(
      true,
    );
    expect(start.props.accessibilityLabel).toBe("Début du mois, le 5.");
    expect(start.props.disabled).toBe(false);
    const account = byTestId(tree, "settings-default-account");
    expect(within(tree, tree.text("Compte courant"), account)).toBe(true);
    expect(account.props.accessibilityLabel).toBe(
      "Compte par défaut, Compte courant",
    );
    expect(texts(tree)).not.toContain(ONLINE_ONLY);
  });

  it("separates the rows of a block with one hairline each", () => {
    const tree = show();
    expect(
      tree.nodes.filter((n) => n.props.testID === "settings-divider"),
    ).toHaveLength(2);
  });

  // The rows come with the first sync: what is below doesn't move then.
  it("before the first sync, the budget rows hold their room and do nothing", () => {
    const tree = show({ startDay: null });
    for (const id of ["settings-start-day", "settings-default-account"]) {
      const row = byTestId(tree, id);
      expect(row.style.minHeight).toBe(72);
      expect(row.props.accessibilityState).toMatchObject({ busy: true });
      expect(row.props.disabled).toBe(true);
    }
  });

  it("offers both exports with the download icon", () => {
    const tree = show();
    for (const kind of ["zip", "json"]) {
      const row = byTestId(tree, `settings-export-${kind}`);
      expect(row.props.disabled).toBe(false);
      const icon = tree.nodes.find(
        (n) => n.props.testID === "icon-download" && within(tree, n, row),
      );
      expect(icon).toBeTruthy();
    }
    expect(tree.text("Exporter en CSV")).toBeTruthy();
    expect(tree.text("Exporter en JSON")).toBeTruthy();
  });

  it("says under the exports that the file is readable by anyone who opens it (backup.md)", () => {
    const tree = show();
    const said = texts(tree);
    expect(said.indexOf("Ce fichier est lisible par qui l’ouvre.")).toBe(
      said.indexOf("Exporter en JSON") + 1,
    );
  });

  it("start day, default account and exports are on the phone: never _Disponible en ligne_ (local-first)", () => {
    const tree = show();
    expect(texts(tree).filter((t) => t === ONLINE_ONLY)).toHaveLength(0);
    for (const id of [
      "settings-start-day",
      "settings-default-account",
      "settings-export-zip",
      "settings-export-json",
    ])
      expect(byTestId(tree, id).props.disabled).toBeFalsy();
    // The value still reads.
    expect(tree.text("Le 5 (5 déc. → 4 janv.)")).toBeTruthy();
    expect(byTestId(tree, "reminders")).toBeTruthy();
    expect(byTestId(tree, "version-row")).toBeTruthy();
  });

  it("exporting: progress in place of the row's icon; the other row keeps its icon", () => {
    const tree = show({ exporting: { kind: "zip", slow: false } });
    const zip = byTestId(tree, "settings-export-zip");
    const json = byTestId(tree, "settings-export-json");
    const progress = byTestId(tree, "settings-row-progress");
    expect(within(tree, progress, zip)).toBe(true);
    // Expo UI's LoadingIndicator in `primary` (system-components § Progress
    // and loading), not React Native's spinner.
    const indicator = byTestId(tree, "compose-loading");
    expect(within(tree, indicator, progress)).toBe(true);
    expect(indicator.props.color).toBe(themeFor("light").colors.primary);
    expect(
      tree.nodes.some(
        (n) => n.props.testID === "icon-download" && within(tree, n, zip),
      ),
    ).toBe(false);
    expect(
      tree.nodes.some(
        (n) => n.props.testID === "icon-download" && within(tree, n, json),
      ),
    ).toBe(true);
    expect(zip.props.accessibilityState).toMatchObject({ busy: true });
    expect(texts(tree)).not.toContain("Préparation de l’export…");
  });

  it("says _Préparation de l’export…_ once the export is slow", () => {
    const tree = show({ exporting: { kind: "json", slow: true } });
    const note = tree.text("Préparation de l’export…");
    expect(within(tree, note, byTestId(tree, "settings-export-json"))).toBe(
      true,
    );
    expect(note.props.accessibilityLiveRegion).toBe("polite");
  });

  it("notes the operations left out of the export", () => {
    const note =
      "2 modifications pas encore envoyées ne sont pas dans l’export.";
    const tree = show({ unsent: note });
    expect(tree.text(note)).toBeTruthy();
  });

  it("has no last sync before the first one", () => {
    const tree = show({ synced: null });
    expect(texts(tree).some((t) => t.startsWith("Synchronisé"))).toBe(false);
  });

  it("at 200 %, rows grow with their text instead of a fixed height", () => {
    device.fontScale = 2;
    const tree = show();
    const start = byTestId(tree, "settings-start-day");
    expect(start.style.height).toBeUndefined();
    expect(start.style.minHeight).toBe(72);
    const label = tree.text("Début du mois");
    expect(tree.parentOf(label).style).toMatchObject({
      flexShrink: 1,
      minWidth: 0,
    });
  });
});
