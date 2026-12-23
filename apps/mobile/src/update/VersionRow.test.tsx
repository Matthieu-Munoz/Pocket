// _Réglages_' version row and the launch dialog in each state (Phase 6 plan,
// Task U2; settings.md § App update (Android), 09-content § App update).
import type { AppRelease } from "@pocket/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { device, type HostNode, render, type Tree } from "@/test/native-host";
import type { UpdateEvent, UpdateModel } from "./model";
import { INITIAL_UPDATE, updateReducer } from "./model";
import { createUpdater, type UpdaterDeps } from "./updater";

const NN = " ";

const local = vi.hoisted(() => ({
  online: true,
  show: vi.fn<(r: { message: string }) => void>(),
  updater: null as unknown,
}));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});
// Pocket's button as one Pressable carrying its props.
vi.mock("@/ui/system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: (p: {
      label: string;
      onPress: () => void;
      disabled?: boolean;
      loading?: boolean;
      variant: string;
      flush?: string;
    }) => (
      <Pressable
        testID="button"
        flush={p.flush}
        onPress={p.onPress}
        disabled={p.disabled}
        loading={p.loading}
        variant={p.variant}
      >
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("@/ui/plan/useOnline", () => ({ useOnline: () => local.online }));
vi.mock("@/ui/system/snackbar", () => ({
  useSnackbar: () => ({ show: local.show }),
}));
// Compose's dialog as host nodes: its slots in order, each text button a
// Pressable whose `onPress` is the button's `onClick`.
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View, Text, Pressable } = await import("@/test/native-host");
  const slot =
    (name: string) =>
    ({ children }: { children: ReactNode }) => (
      <View testID={`dialog-${name}`}>{children}</View>
    );
  const AlertDialog = Object.assign(
    (p: { onDismissRequest: () => void; children: ReactNode }) => (
      <View testID="alert-dialog" onDismissRequest={p.onDismissRequest}>
        {p.children}
      </View>
    ),
    {
      Title: slot("title"),
      Text: slot("text"),
      ConfirmButton: slot("confirm"),
      DismissButton: slot("dismiss"),
    },
  );
  return {
    AlertDialog,
    Text: ({ children }: { children: ReactNode }) => <Text>{children}</Text>,
    TextButton: (p: { onClick: () => void; children: ReactNode }) => (
      <Pressable onPress={p.onClick}>{p.children}</Pressable>
    ),
  };
});
vi.mock("@/ui/system/PocketHost", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketHost: (p: { children: ReactNode }) => <View>{p.children}</View>,
  };
});
vi.mock("./device", () => ({
  updater: () => local.updater,
  INSTALLED: { versionCode: 100, versionName: "0.1.0" },
}));

const { VersionRow, VersionRowContent, spokenDecade } = await import(
  "./VersionRow"
);
const { UpdateDialog } = await import("./UpdateDialog");

const R: AppRelease = {
  versionCode: 101,
  versionName: "0.1.0",
  commit: "abcdef0",
  sha256: "a".repeat(64),
  size: 1000,
  publishedAt: "2026-12-11T10:00:00.000Z",
};
const FILE = "file:///cache/update/pocket-101.apk";
const restored: UpdateEvent = { type: "restored", release: R, installed: 100 };

function model(events: UpdateEvent[]): UpdateModel {
  return events.reduce(updateReducer, INITIAL_UPDATE);
}

function row(events: UpdateEvent[], online = true) {
  return render(
    <VersionRowContent
      label="Pocket 0.1.0 (100)"
      status={model(events).status}
      online={online}
      onAction={() => {}}
    />,
  );
}

function button(tree: Tree): HostNode | undefined {
  return tree.nodes.find((n) => n.props.testID === "button");
}

/** What holds the state and its action. */
function lineOf(tree: Tree, status: HostNode): HostNode {
  const action = button(tree);
  if (!action) throw new Error("no action");
  return tree.commonParent(status, action);
}

/** Calls a host node's handler prop (a press, a dismiss). */
function call(node: HostNode | undefined, prop: string): unknown {
  const handler = node?.props[prop];
  if (typeof handler !== "function") throw new Error(`no ${prop}`);
  return handler();
}

function texts(tree: Tree): string[] {
  return tree.nodes
    .filter((n) => n.type === "Text" && n.text)
    .map((n) => n.text);
}

describe("VersionRowContent", () => {
  it("up to date", () => {
    const tree = row([{ type: "restored", release: R, installed: 101 }]);
    expect(texts(tree)).toEqual([
      "Pocket 0.1.0 (100)",
      "À jour",
      "Rechercher une mise à jour",
    ]);
    expect(button(tree)?.props).toMatchObject({
      disabled: false,
      loading: false,
      variant: "text",
    });
  });

  it("never checked: the label and the action only", () => {
    const tree = row([]);
    expect(texts(tree)).toEqual([
      "Pocket 0.1.0 (100)",
      "Rechercher une mise à jour",
    ]);
    // Alone under the label, the text button's label starts on its edge.
    expect(button(tree)?.props.flush).toBe("start");
  });

  it("beside a state, the action ends the line on the row's edge (FX-10)", () => {
    expect(button(row([restored]))?.props.flush).toBe("end");
  });

  it("checking: the action shows its progress", () => {
    const tree = row([
      { type: "restored", release: R, installed: 101 },
      { type: "check", manual: true },
    ]);
    expect(button(tree)?.props.loading).toBe(true);
  });

  it("available: Nouvelle version disponible and Installer", () => {
    expect(texts(row([restored]))).toEqual([
      "Pocket 0.1.0 (100)",
      "Nouvelle version disponible",
      "Installer",
    ]);
  });

  it("downloading: the percent shown every step, spoken once per 10 %, and no action", () => {
    const tree = row([
      restored,
      { type: "install" },
      { type: "progress", percent: 42 },
    ]);
    expect(texts(tree)).toEqual([
      "Pocket 0.1.0 (100)",
      `Téléchargement… 42${NN}%`,
    ]);
    const status = tree.text(`Téléchargement… 42${NN}%`);
    // Not a live region (it would read every step): announced per decade.
    expect(
      tree.nodes.some((n) => n.props.accessibilityLiveRegion !== undefined),
    ).toBe(false);
    expect(status.props.accessibilityLabel).toBe(`Téléchargement… 40${NN}%`);
    expect(button(tree)).toBeUndefined();
  });

  it("reads out a new state", () => {
    const tree = row([restored]);
    const live = tree.nodes.filter(
      (n) => n.props.accessibilityLiveRegion === "polite",
    );
    expect(live).toHaveLength(1);
  });

  it("spokenDecade: the percent read once per 10 %", () => {
    expect(spokenDecade(0)).toBe(0);
    expect(spokenDecade(9)).toBe(0);
    expect(spokenDecade(10)).toBe(10);
    expect(spokenDecade(99)).toBe(90);
    expect(spokenDecade(100)).toBe(100);
  });

  it("download failed and check failed, each with Réessayer", () => {
    expect(
      texts(row([restored, { type: "install" }, { type: "downloadFailed" }])),
    ).toEqual([
      "Pocket 0.1.0 (100)",
      "Le téléchargement n’a pas abouti.",
      "Réessayer",
    ]);
    expect(
      texts(
        row([
          restored,
          { type: "install" },
          { type: "downloaded" },
          { type: "mismatch" },
        ]),
      ),
    ).toEqual([
      "Pocket 0.1.0 (100)",
      "Le fichier reçu ne correspond pas à la version publiée. Rien n’a été installé.",
      "Réessayer",
    ]);
  });

  it("permission needed: Ouvrir les réglages", () => {
    expect(
      texts(
        row([
          restored,
          { type: "install" },
          { type: "downloaded" },
          { type: "verified", file: FILE },
          { type: "permissionNeeded" },
        ]),
      ),
    ).toEqual([
      "Pocket 0.1.0 (100)",
      "Autorise Pocket à installer des applis pour finir la mise à jour.",
      "Ouvrir les réglages",
    ]);
  });

  it("installer failed: its sentence and Réessayer, enabled offline", () => {
    const failed: UpdateEvent[] = [
      restored,
      { type: "install" },
      { type: "downloaded" },
      { type: "verified", file: FILE },
      { type: "installerFailed" },
    ];
    for (const online of [true, false]) {
      const tree = row(failed, online);
      expect(texts(tree)).toEqual([
        "Pocket 0.1.0 (100)",
        "L’installation n’a pas pu s’ouvrir. Rien n’a été installé.",
        "Réessayer",
      ]);
      expect(button(tree)?.props.disabled).toBe(false);
    }
  });

  it("offline: the action disabled, with Disponible en ligne", () => {
    const tree = row([restored], false);
    expect(button(tree)?.props.disabled).toBe(true);
    expect(texts(tree)).toEqual([
      "Pocket 0.1.0 (100)",
      "Nouvelle version disponible",
      "Installer",
      "Disponible en ligne",
    ]);
  });

  it("puts the action beside the status, the status wrapping", () => {
    device.fontScale = 1;
    const tree = row([
      restored,
      { type: "install" },
      { type: "downloadFailed" },
    ]);
    const status = tree.text("Le téléchargement n’a pas abouti.");
    const line = lineOf(tree, status);
    expect(line.style).toMatchObject({ flexDirection: "row" });
    expect(tree.itemIn(line, status).style).toMatchObject({
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      minWidth: 0,
    });
  });

  it("stacks the action under the status from 130 % font (no word cut)", () => {
    device.fontScale = 1.3;
    const tree = row([
      restored,
      { type: "install" },
      { type: "downloadFailed" },
    ]);
    const status = tree.text("Le téléchargement n’a pas abouti.");
    const line = lineOf(tree, status);
    expect(line.style.flexDirection).toBe("column");
    expect(line.style.alignItems).toBe("flex-start");
    device.fontScale = 1;
  });
});

describe("UpdateDialog", () => {
  it("asks with Installer and Plus tard", () => {
    const onInstall = vi.fn();
    const onLater = vi.fn();
    const tree = render(
      <UpdateDialog onInstall={onInstall} onLater={onLater} />,
    );
    expect(texts(tree)).toEqual([
      "Nouvelle version de Pocket",
      "Elle s’installe par-dessus l’actuelle. Tes données sont conservées.",
      "Installer",
      "Plus tard",
    ]);
    const presses = tree.nodes.filter((n) => n.type === "Pressable");
    call(presses[0], "onPress");
    call(presses[1], "onPress");
    expect(onInstall).toHaveBeenCalledOnce();
    expect(onLater).toHaveBeenCalledOnce();
    // Back and a scrim tap are Plus tard too.
    const dialog = tree.nodes.find((n) => n.props.testID === "alert-dialog");
    call(dialog, "onDismissRequest");
    expect(onLater).toHaveBeenCalledTimes(2);
  });
});

describe("VersionRow", () => {
  function deps(published: AppRelease | null | Error): UpdaterDeps {
    const kv = new Map<string, string>();
    return {
      installed: { versionCode: 100, versionName: "0.1.0" },
      packageName: "fr.pocket",
      apkUrl: "http://server/pocket.apk",
      now: () => 0,
      store: {
        get: (k) => kv.get(k) ?? null,
        set: (k, v) => void kv.set(k, v),
      },
      fetchRelease: async () => {
        if (published instanceof Error) throw published;
        return published;
      },
      sendQueue: async () => {},
      clearDownloads: () => {},
      download: async () => FILE,
      sha256: async () => R.sha256,
      inspectArchive: async () => ({
        packageName: "fr.pocket",
        versionCode: R.versionCode,
        sameSigner: true,
      }),
      deleteFile: () => {},
      canInstall: async () => true,
      openInstaller: async () => {},
      openInstallSettings: async () => {},
    };
  }

  beforeEach(() => {
    local.show.mockClear();
    local.online = true;
  });

  async function press(published: AppRelease | null | Error) {
    local.updater = createUpdater(deps(published));
    const tree = render(<VersionRow />);
    expect(texts(tree)[0]).toBe("Pocket 0.1.0 (100)");
    await call(button(tree), "onPress");
  }

  it("a manual check with nothing new shows Pocket est à jour.", async () => {
    await press({ ...R, versionCode: 100 });
    expect(local.show).toHaveBeenCalledWith({ message: "Pocket est à jour." });
  });

  it("a manual check finding a build says it on the row, no snackbar", async () => {
    await press(R);
    expect(local.show).not.toHaveBeenCalled();
  });

  it("a server that can't be reached says so", async () => {
    await press(new Error("network"));
    expect(local.show).toHaveBeenCalledWith({
      message: "Pocket ne répond pas. Réessaie dans un moment.",
    });
  });

  it("Réessayer after an installer that couldn't open hands the file over again", async () => {
    const opened: string[] = [];
    let fails = true;
    local.updater = createUpdater({
      ...deps(R),
      openInstaller: async (file) => {
        if (fails) throw new Error("No Activity found to handle Intent");
        opened.push(file);
      },
    });
    const u = local.updater as ReturnType<typeof createUpdater>;
    await u.check();
    await u.install();
    expect(u.get().status.kind).toBe("failed");
    fails = false;
    const tree = render(<VersionRow />);
    expect(texts(tree)).toContain(
      "L’installation n’a pas pu s’ouvrir. Rien n’a été installé.",
    );
    await call(button(tree), "onPress");
    expect(opened).toEqual([FILE]);
    expect(u.get().status.kind).toBe("ready");
  });
});
