// _Appareils_ (devices.md; G-18): two devices of one name each say the day
// they were added, as on the web, so the one to remove can be told.
import { ApiError } from "@pocket/shared";
import { space } from "@pocket/tokens";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const said = vi.hoisted(() => ({
  rows: [] as {
    label: string;
    value?: string;
    spoken?: string;
    onPress?: () => void;
  }[],
  blocks: 0,
  notes: [] as string[],
  rename: null as null | {
    label: string;
    onSave: (label: string) => Promise<void>;
  },
  revoke: null as null | ((lost: boolean) => void),
  haptics: [] as string[],
}));
const world = vi.hoisted(() => ({
  /** What `GET me` lists; null: no connection. */
  devices: null as null | unknown[],
  kept: null as string | null,
  focus: new Set<() => void>(),
  refused: null as Error | null,
  unsent: 0,
  /** A key change left halfway. */
  halfway: null as object | null,
  /** Its new words aren't noted yet. */
  wordsWait: false,
  /** What the relay says of this phone's key. */
  claim: "held" as string,
  revoked: 0,
  sentTo: [] as string[],
  rotate: async (): Promise<unknown> => ({ newWords: false }),
}));
const device = (
  id: string,
  label: string,
  createdAt: string,
  lastSeenAt = "2026-12-13T10:00:00.000Z",
) => ({
  id: `0193a5b2-7c00-7000-8000-0000000000${id}${id}`,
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
vi.mock("expo-router", async () => {
  const { useEffect } = await import("react");
  return {
    router: {
      replace: (to: string) => void world.sentTo.push(to),
      push: (to: string) => void world.sentTo.push(to),
    },
    // Focused as it mounts, and again when the test says so.
    useFocusEffect: (fn: () => void) =>
      useEffect(() => {
        fn();
        world.focus.add(fn);
        return () => void world.focus.delete(fn);
      }, [fn]),
  };
});
vi.mock("@/data/local-store", () => ({ syncLocalNow: async () => {} }));
vi.mock("@/data/local-store/device", () => ({
  localController: () => ({
    pocketPref: async () => world.kept,
    getSyncStatus: () => ({ outbox: world.unsent }),
    setPocketPref: async (_: string, value: string | null) => {
      world.kept = value;
    },
  }),
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-13" }));
vi.mock("@/ui/fonts", () => ({ textStyle: () => ({}) }));
vi.mock("@/ui/theme", () => ({ useTheme: () => ({ colors: {} }) }));
vi.mock("@/ui/system/haptics", () => ({
  haptic: (kind: string) => void said.haptics.push(kind),
}));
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
vi.mock("@/ui/system/Button", () => ({
  Button: (p: (typeof said.rows)[number]) => {
    said.rows.push(p);
    return null;
  },
}));
vi.mock("@/ui/system/InfoSheet", () => ({
  InfoSheet: (p: { children: () => React.ReactNode }) => p.children(),
}));
vi.mock("@/ui/system/snackbar", () => {
  const snackbar = { show: () => {} };
  return { useSnackbar: () => snackbar };
});
vi.mock("../dialogs", () => ({
  RenameDialog: (p: NonNullable<typeof said.rename>) => {
    said.rename = p;
    return null;
  },
  RevokeDialog: (p: { onRevoke: (lost: boolean) => void }) => {
    said.revoke = p.onRevoke;
    return null;
  },
}));
vi.mock("../parts", async () => {
  const { createElement, Fragment } = await import("react");
  return {
    Page: (p: { children?: React.ReactNode }) =>
      createElement(Fragment, null, p.children),
    Note: (p: { text: string | null }) => {
      if (p.text !== null) said.notes.push(p.text);
      return null;
    },
    PAGE_GAP: 16,
  };
});
vi.mock("../rotation-refused", () => ({
  RotationRefusedError: class extends Error {},
}));
vi.mock("../services", () => ({
  keysApi: {
    me: async () => {
      if (!world.devices) throw new Error("offline");
      return {
        deviceId: "0193a5b2-7c00-7000-8000-0000000000aa",
        devices: world.devices,
      };
    },
    devicesUpdate: async () => {
      if (world.refused) throw world.refused;
    },
    devicesRevoke: async () => {
      if (world.refused) throw world.refused;
      world.revoked++;
    },
  },
  rotateFromPhone: () => world.rotate(),
  settleRotation: async () => world.halfway,
  changeWaitsForWords: async () => world.wordsWait,
  phoneKeyIsStale: async () => world.claim === "other",
  ensureClaimed: async () => world.claim,
}));

const { WordsToNoteError } = await import("../rotation-words");
const { DevicesScreen } = await import("./DevicesScreen");

const DEVICES = [
  device("a", "Pixel 8", "2026-12-01T10:00:00.000Z"),
  device("b", "Pixel 8", "2026-12-12T10:00:00.000Z"),
  device("c", "Galaxy", "2026-12-12T10:00:00.000Z", "2026-12-13T09:00:00.000Z"),
];

beforeEach(() => {
  said.rows = [];
  said.blocks = 0;
  said.notes = [];
  said.rename = null;
  world.devices = DEVICES;
  world.kept = null;
  world.refused = null;
  world.unsent = 0;
  world.halfway = null;
  world.wordsWait = false;
  world.claim = "held";
  world.revoked = 0;
  world.sentTo = [];
  world.rotate = async () => ({ newWords: false });
  said.revoke = null;
  said.haptics = [];
});

const labels = (n: number) => said.rows.slice(-n).map((r) => r.label);
const focusAgain = () =>
  live(() => {
    for (const fn of world.focus) fn();
  });

describe("the list as it is now (B1)", () => {
  it("is read again each time the screen comes back: the device just added is there", async () => {
    world.devices = DEVICES.slice(0, 1);
    const root = await mount(<DevicesScreen />);
    expect(labels(2)).toEqual(["Pixel 8", "Ajouter un appareil"]);
    world.devices = DEVICES.slice(1);
    await focusAgain();
    expect(labels(3)).toEqual(["Pixel 8", "Galaxy", "Ajouter un appareil"]);
    await root.unmount();
  });

  it("offline: the last list, with Disponible en ligne until a read succeeds (SY-27)", async () => {
    const first = await mount(<DevicesScreen />);
    await first.unmount();
    world.devices = null;
    const root = await mount(<DevicesScreen />);
    expect(labels(4)).toEqual([
      "Pixel 8",
      "Pixel 8",
      "Galaxy",
      "Ajouter un appareil",
    ]);
    expect(said.notes.at(-1)).toBe("Disponible en ligne");
    world.devices = DEVICES;
    said.notes = [];
    await focusAgain();
    said.notes = [];
    await root.rerender(<DevicesScreen />);
    expect(said.notes).toEqual([]);
    await root.unmount();
  });
});

describe("Renommer (SY-22)", () => {
  it("refused: the dialog stays, and its save rejects with the reason", async () => {
    const root = await mount(<DevicesScreen />);
    await live(() => said.rows.at(-4)?.onPress?.());
    await live(() =>
      said.rows.findLast((r) => r.label === "Renommer")?.onPress?.(),
    );
    expect(said.rename?.label).toBe("Pixel 8");
    world.refused = new Error("offline");
    await live(() =>
      expect(said.rename?.onSave("Téléphone")).rejects.toThrow("offline"),
    );
    said.rename = null;
    await root.rerender(<DevicesScreen />);
    expect(said.rename).not.toBeNull();
    world.refused = null;
    await live(() => said.rename?.onSave("Téléphone"));
    said.rename = null;
    await root.rerender(<DevicesScreen />);
    expect(said.rename).toBeNull();
    await root.unmount();
  });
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

describe("Retirer cet appareil: felt once per outcome", () => {
  const revoke = async (lost: boolean) => {
    const root = await mount(<DevicesScreen />);
    await live(() =>
      said.rows.findLast((r) => r.label === "Galaxy")?.onPress?.(),
    );
    await live(() =>
      said.rows
        .findLast((r) => r.label === "Retirer cet appareil")
        ?.onPress?.(),
    );
    await live(() => said.revoke?.(lost));
    return root;
  };

  it("removed: confirm; refused: reject", async () => {
    await (await revoke(false)).unmount();
    expect(said.haptics).toEqual(["confirm"]);
    said.haptics = [];
    world.refused = new Error("offline");
    await (await revoke(false)).unmount();
    expect(said.haptics).toEqual(["reject"]);
  });

  it("lost: confirm only once its key is changed", async () => {
    let changed = () => {};
    world.rotate = () =>
      new Promise((done) => {
        changed = () => done({ newWords: false });
      });
    const root = await revoke(true);
    expect(said.haptics).toEqual([]);
    await live(() => changed());
    expect(said.haptics).toEqual(["confirm"]);
    await root.unmount();
  });

  it("lost, with changes still to send, or the key not changed: reject", async () => {
    world.unsent = 1;
    await (await revoke(true)).unmount();
    expect(said.haptics).toEqual(["reject"]);
    said.haptics = [];
    world.unsent = 0;
    world.rotate = async () => {
      throw new Error("offline");
    };
    await (await revoke(true)).unmount();
    expect(said.haptics).toEqual(["reject"]);
  });

  it("lost, the server refusing for now: the change is saved, and the note says it goes on by itself", async () => {
    world.rotate = async () => {
      world.halfway = {};
      throw new ApiError(503, "internal", "Réessaie.");
    };
    await (await revoke(true)).unmount();
    expect(world.revoked).toBe(1);
    expect(said.notes.at(-1)).toBe(
      "Le changement de clé n’est pas terminé. Pocket réessaiera à la prochaine ouverture.",
    );
  });

  it("lost, in a Pocket whose key isn't confirmed: the device goes, and it says the key can't change yet", async () => {
    world.rotate = async () => {
      throw new ApiError(409, "key_unconfirmed", "Réessaie plus tard.");
    };
    await (await revoke(true)).unmount();
    expect(world.revoked).toBe(1);
    expect(said.haptics).toEqual(["confirm"]);
    expect(world.sentTo).toEqual([]);
    expect(said.notes.at(-1)).toBe("Réessaie plus tard.");
  });

  it("lost, this phone's own key no longer the Pocket's: the device goes, no key is changed, the phone pairs", async () => {
    world.claim = "other";
    let rotated = false;
    world.rotate = async () => {
      rotated = true;
      return { newWords: false };
    };
    await (await revoke(true)).unmount();
    expect(world.revoked).toBe(1);
    expect(rotated).toBe(false);
    expect(world.sentTo).toEqual(["/pair"]);
  });

  it("lost, its key change needing new words: the device goes, the words are shown, and it goes on once back", async () => {
    let asked = 0;
    world.rotate = async () => {
      asked++;
      if (world.wordsWait) throw new WordsToNoteError();
      return { newWords: null };
    };
    world.wordsWait = true;
    const root = await mount(<DevicesScreen />);
    await live(() => said.rows.at(-2)?.onPress?.());
    await live(() =>
      said.rows
        .findLast((r) => r.label === "Retirer cet appareil")
        ?.onPress?.(),
    );
    await live(() => said.revoke?.(true));
    expect(world.revoked).toBe(1);
    expect(world.sentTo).toEqual(["/phrase?after=back"]);
    expect(said.haptics).toEqual(["confirm"]);
    // Left without noting them: it waits.
    world.halfway = { step: "begin" } as never;
    await focusAgain();
    expect(asked).toBe(1);
    world.wordsWait = false;
    await focusAgain();
    expect(asked).toBe(2);
    await root.unmount();
  });

  it("a key change that goes on by itself is not felt, done or failed", async () => {
    world.halfway = {};
    await (await mount(<DevicesScreen />)).unmount();
    world.rotate = async () => {
      throw new Error("offline");
    };
    await (await mount(<DevicesScreen />)).unmount();
    expect(said.haptics).toEqual([]);
  });
});
