// _Appareils_ (devices.md; G-18): two devices of one name each say the day
// they were added, as on the web, so the one to remove can be told.
import { space } from "@pocket/tokens";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@/test/live-render";

const said = vi.hoisted(() => ({
  rows: [] as { label: string; value?: string; spoken?: string }[],
  blocks: 0,
}));
const device = (
  id: string,
  label: string,
  createdAt: string,
  lastSeenAt = "2026-12-13T10:00:00.000Z",
) => ({
  id,
  platform: "android",
  label,
  publicKey: "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8",
  appVersion: null,
  createdAt,
  lastSeenAt,
  revokedAt: null,
});

vi.mock("@/ui/system/ProgressFill", () => ({ ProgressFill: () => null }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("@/data/local-store", () => ({ syncLocalNow: async () => {} }));
vi.mock("@/data/local-store/device", () => ({ localController: () => null }));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-13" }));
vi.mock("@/ui/fonts", () => ({ textStyle: () => ({}) }));
vi.mock("@/ui/theme", () => ({ useTheme: () => ({ colors: {} }) }));
vi.mock("@/ui/settings/SettingsBlock", async () => {
  const { createElement, Fragment } = await import("react");
  const pass = (p: { children?: React.ReactNode }) =>
    createElement(Fragment, null, p.children);
  return {
    SettingsSection: pass,
    SettingsBlock: (p: { children?: React.ReactNode }) => {
      said.blocks += 1;
      return pass(p);
    },
    SettingsRow: (p: (typeof said.rows)[number]) => {
      said.rows.push(p);
      return null;
    },
  };
});
vi.mock("@/ui/system/Button", () => ({ Button: () => null }));
vi.mock("@/ui/system/InfoSheet", () => ({ InfoSheet: () => null }));
vi.mock("@/ui/system/snackbar", () => {
  const snackbar = { show: () => {} };
  return { useSnackbar: () => snackbar };
});
vi.mock("../dialogs", () => ({
  RenameDialog: () => null,
  RevokeDialog: () => null,
}));
vi.mock("../parts", async () => {
  const { createElement, Fragment } = await import("react");
  return {
    Page: (p: { children?: React.ReactNode }) =>
      createElement(Fragment, null, p.children),
    Para: () => null,
  };
});
vi.mock("../rotation-refused", () => ({
  RotationRefusedError: class extends Error {},
}));
vi.mock("../services", () => ({
  keysApi: {
    me: async () => ({
      deviceId: "a",
      devices: [
        device("a", "Pixel 8", "2026-12-01T10:00:00.000Z"),
        device("b", "Pixel 8", "2026-12-12T10:00:00.000Z"),
        device(
          "c",
          "Galaxy",
          "2026-12-12T10:00:00.000Z",
          "2026-12-13T09:00:00.000Z",
        ),
      ],
    }),
  },
  rotateFromPhone: async () => ({ newWords: false }),
  rotations: { read: async () => null },
}));

const { DevicesScreen } = await import("./DevicesScreen");

beforeEach(() => {
  said.rows = [];
  said.blocks = 0;
});

describe("the devices' rows", () => {
  it("tell two devices of one name apart by the day each was added", async () => {
    const root = await mount(<DevicesScreen />);
    const last = said.rows.slice(-4);
    expect(last.map((r) => [r.label, r.value])).toEqual([
      ["Pixel 8", "Cet appareil · ajouté le 1er déc."],
      ["Pixel 8", "Vu aujourd’hui · ajouté le 12 déc."],
      ["Galaxy", "Vu aujourd’hui"],
      ["Ajouter un appareil", undefined],
    ]);
    expect(last[1]?.spoken).toBe(
      "Pixel 8, vu aujourd’hui, ajouté le 12 décembre.",
    );
    await root.unmount();
  });

  it("sit in the section's own block, not a second one inside it (AM3)", async () => {
    const root = await mount(<DevicesScreen />);
    expect(said.rows.length).toBeGreaterThan(0);
    expect(said.blocks).toBe(0);
    // The page pads its content; the block keeps Réglages' 16 dp inset.
    const { render } = await import("@/test/native-host");
    const list = render(<DevicesScreen />).nodes.find(
      (n) => n.props.testID === "devices",
    );
    expect(list?.style.marginHorizontal).toBe(-space[4]);
    await root.unmount();
  });
});
