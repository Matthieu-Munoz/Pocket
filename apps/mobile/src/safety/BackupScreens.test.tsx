// The close's backup block and the restore screen in each state (backup.md
// § Saving, § Restoring, § States, § Accessibility).
import { wordLabel } from "@pocket/shared";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { type HostNode, render, type Tree } from "@/test/native-host";

vi.mock("@/safety/secure-device", () => ({
  secureWindow: { hold: () => ({ ready: Promise.resolve(), release() {} }) },
}));
vi.mock("@/ui/system/ProgressFill", () => ({ ProgressFill: () => null }));
vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return {
    ...m.reactNative,
    AccessibilityInfo: { announceForAccessibility() {} },
  };
});
/** Each render's hold on leaving the screen (back, the gesture, `router`). */
const held: boolean[] = [];
vi.mock("expo-router", () => ({
  router: {},
  useFocusEffect: () => {},
  usePreventRemove: (on: boolean) => {
    held.push(on);
    return () => {};
  },
}));
vi.mock("@/data/local-store", () => ({
  useRelaySync: () => ({ state: "local" }),
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-11" }));
vi.mock("@/keys/services", () => ({ currentKey: async () => null }));
vi.mock("./services", () => ({
  backupHistory: { read: async () => null, subscribe: () => () => {} },
  saveBackup: async () => "saved",
  pickBackupFile: async () => null,
  restoreFromFile: async () => {},
}));
vi.mock("@/ui/system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("@/ui/system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});
vi.mock("@/ui/system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: (p: { label: string; testID?: string; loading?: boolean }) => (
      <Pressable testID={p.testID} loading={p.loading}>
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("@/ui/system/Screen", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    Screen: (p: {
      title?: string;
      navIcon?: string;
      onBack?: () => void;
      children: ReactNode;
    }) => (
      <View
        testID="screen"
        navIcon={p.navIcon ?? "back"}
        onBack={p.onBack ?? null}
      >
        <Text testID="screen-title">{p.title}</Text>
        {p.children}
      </View>
    ),
    ScreenScrollView: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("@/ui/system/BottomBar", async () => {
  const { View } = await import("@/test/native-host");
  return {
    BottomBar: ({ children }: { children: ReactNode }) => (
      <View testID="bottom-bar">{children}</View>
    ),
  };
});
vi.mock("@/ui/system/ConfirmDialog", () => ({ DiscardDialog: () => null }));
vi.mock("@/ui/system/TextField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    TextField: (p: {
      label: string;
      errorText?: string | null;
      disabled?: boolean;
    }) => (
      <View
        testID={`field-${p.label}`}
        errorText={p.errorText}
        disabled={p.disabled}
      />
    ),
  };
});
vi.mock("@/ui/system/FormError", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    FormError: (p: { message: string | null; icon?: string }) =>
      p.message ? (
        <Text testID={`note-${p.icon ?? "error"}`}>{p.message}</Text>
      ) : null,
  };
});
vi.mock("@/ui/settings/SettingsBlock", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    SettingsBlock: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
    SettingsSection: (p: { title?: string; children: ReactNode }) => (
      <View>
        <Text>{p.title}</Text>
        {p.children}
      </View>
    ),
    SettingsRow: (p: {
      label: string;
      value?: string | null;
      icon?: string;
      spoken?: string;
      testID?: string;
    }) => (
      <View testID={p.testID} icon={p.icon} spoken={p.spoken}>
        <Text>{p.label}</Text>
        {p.value ? <Text>{p.value}</Text> : null}
      </View>
    ),
  };
});
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});

const { CloseBackupBlock } = await import("./BackupParts");
const { RestoreContent } = await import("./RestoreScreen");
type RestoreProps = Parameters<typeof RestoreContent>[0];

const byId = (tree: Tree, id: string): HostNode | undefined =>
  tree.nodes.find((n) => n.props.testID === id);
const texts = (tree: Tree) => tree.nodes.map((n) => n.text);

describe("the close's backup block", () => {
  it("the last backup's age, `save`, and _Sauvegarder maintenant_ as a text button", () => {
    const tree = render(
      <CloseBackupBlock
        line="Dernière sauvegarde : il y a 34 jours."
        busy={false}
        onSave={() => {}}
      />,
    );
    expect(byId(tree, "icon-save")).toBeDefined();
    expect(texts(tree)).toContain("Dernière sauvegarde : il y a 34 jours.");
    expect(byId(tree, "close-backup-save")?.text).toBe("");
    expect(texts(tree)).toContain("Sauvegarder maintenant");
    // Outlined, not filled.
    const block = byId(tree, "close-backup") as HostNode;
    expect(block.style.borderWidth).toBeGreaterThan(0);
    expect(block.style.backgroundColor).toBeUndefined();
  });
});

const WORDS: RestoreProps["words"] = {
  typed: Array.from({ length: 12 }, () => ""),
  errors: Array.from({ length: 12 }, () => null),
  any: false,
  field: () => () => {},
  change() {},
  leave() {},
  next() {},
  check: () => null,
};

function restore(over: Partial<RestoreProps> = {}): Tree {
  return render(
    <RestoreContent
      fileName={null}
      fileNote={null}
      words={WORDS}
      wordsNote={null}
      pageNote={null}
      progress={null}
      onPick={() => {}}
      onRestore={() => {}}
      onClose={() => {}}
      restored={false}
      {...over}
    />,
  );
}

describe("the restore screen", () => {
  it("✕ and the title, the two numbered steps, 12 word fields, _Restaurer_", () => {
    const tree = restore();
    expect(byId(tree, "screen")?.props.navIcon).toBe("close");
    expect(byId(tree, "screen-title")?.text).toBe("Restaurer une sauvegarde");
    expect(texts(tree)).toContain("1. Choisis le fichier .pocket");
    expect(texts(tree)).toContain("2. J’ai mes 12 mots");
    expect(texts(tree)).toContain(
      "Avec ou sans accents. Les 4 premières lettres suffisent.",
    );
    expect(
      tree.nodes.filter((n) => String(n.props.testID).startsWith("field-")),
    ).toHaveLength(12);
    expect(byId(tree, "restore-submit")).toBeDefined();
    expect(texts(tree)).toContain("Restaurer");
    expect(byId(tree, "restore-file")?.props.icon).toBe("upload_file");
  });

  it("a file chosen: step 1 done (check_circle), its name under it, said as done", () => {
    const tree = restore({ fileName: "pocket-2026-12-11.pocket" });
    const row = byId(tree, "restore-file") as HostNode;
    expect(row.props.icon).toBe("check_circle");
    expect(texts(tree)).toContain("pocket-2026-12-11.pocket");
    expect(row.props.spoken).toBe(
      "1. Choisis le fichier .pocket, fait, pocket-2026-12-11.pocket",
    );
  });

  it("not a backup: the error under step 1, the step not done", () => {
    const tree = restore({
      fileName: "export.json",
      fileNote: "Ce fichier n’est pas une sauvegarde Pocket.",
    });
    expect(byId(tree, "restore-file")?.props.icon).toBe("upload_file");
    expect(byId(tree, "note-error")?.text).toBe(
      "Ce fichier n’est pas une sauvegarde Pocket.",
    );
  });

  it("wrong words: under the fields", () => {
    const tree = restore({
      fileName: "pocket-2026-12-11.pocket",
      wordsNote: "Ces mots n’ouvrent pas cette sauvegarde.",
    });
    const note = byId(tree, "note-error") as HostNode;
    const lastField = byId(tree, `field-${wordLabel(12)}`) as HostNode;
    expect(note.text).toBe("Ces mots n’ouvrent pas cette sauvegarde.");
    expect(note.id).toBeGreaterThan(lastField.id);
  });

  it("before restoring: ✕ and back leave, nothing held", () => {
    held.length = 0;
    const tree = restore({ fileName: "pocket-2026-12-11.pocket" });
    expect(byId(tree, "screen")?.props.onBack).toBeTypeOf("function");
    expect(held).toEqual([false]);
  });

  it("restoring: no ✕, and back (the key, the gesture) does nothing", () => {
    held.length = 0;
    const tree = restore({
      fileName: "pocket-2026-12-11.pocket",
      progress: 0.42,
    });
    expect(byId(tree, "screen")?.props.onBack).toBeNull();
    expect(held).toEqual([true]);
  });

  it("restored: the hold lifts, so Home can replace the screen", () => {
    held.length = 0;
    restore({
      fileName: "pocket-2026-12-11.pocket",
      progress: 1,
      restored: true,
    });
    expect(held).toEqual([false]);
  });

  it("restoring: Restauration… 42 % on a determinate bar, nothing to tap", () => {
    const tree = restore({
      fileName: "pocket-2026-12-11.pocket",
      progress: 0.42,
    });
    const bar = byId(tree, "restore-progress") as HostNode;
    expect(bar.props.accessibilityRole).toBe("progressbar");
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 42 });
    expect(texts(tree).some((t) => t.startsWith("Restauration… 42"))).toBe(
      true,
    );
    expect(byId(tree, "restore-submit")).toBeUndefined();
    expect(byId(tree, `field-${wordLabel(1)}`)?.props.disabled).toBe(true);
  });
});
