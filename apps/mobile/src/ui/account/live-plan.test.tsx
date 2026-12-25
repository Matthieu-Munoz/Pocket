// A sign-out's question follows what it counts while it is open, wherever it
// is asked (Réglages, a page's button, the lock screen, _Supprimer aussi les
// données de ce téléphone ?_), and the sign-out is told what was shown.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const world = vi.hoisted(() => ({
  now: {} as Record<string, unknown>,
  listeners: new Set<() => void>(),
  /** The dialog on the screen: its view and its button. */
  shown: null as null | { body: readonly string[]; typed: boolean },
  confirm: (_: string) => {},
  remove: () => {},
  start: () => {},
  deleteAccount: () => {},
  given: [] as unknown[],
  refuse: null as null | Error,
  loading: false,
  render: () => {},
}));
vi.mock("expo-secure-store", () => ({}));
vi.mock("expo-crypto", () => ({}));
vi.mock("../../../modules/google-sign-in", () => ({
  signInWithGoogle: vi.fn(),
  clearGoogleCredential: vi.fn(),
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("expo-router", () => ({ router: { replace() {}, push() {} } }));
vi.mock("expo-image", () => ({ Image: () => null }));
vi.mock("@/data/auth", async (original) => {
  const actual = await original<typeof import("@/data/auth")>();
  const act = async (options: unknown) => {
    world.given.push(options);
    if (world.refuse) throw world.refuse;
  };
  return {
    ...actual,
    auth: {
      check: async () => {},
      deleteAccount: async () => {},
      signOut: act,
      forgetThisPhone: act,
    },
    localDataPort: () => ({
      onMoved: (listener: () => void) => {
        world.listeners.add(listener);
        return () => world.listeners.delete(listener);
      },
    }),
    planSignOut: async () => world.now,
    planForget: async () => world.now,
    useSession: () => ({
      status: "signedIn",
      user: { name: "Camille", email: "camille@example.test" },
    }),
  };
});
vi.mock("../plan/useOnline", () => ({ useOnline: () => true }));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/Arrive", () => ({
  Arrive: (p: { children: React.ReactNode }) => p.children,
}));
vi.mock("../system/Button", () => ({
  Button: (p: { onPress(): void }) => {
    world.start = p.onPress;
    return null;
  },
}));
vi.mock("../settings/SettingsBlock", () => ({
  SettingsSection: (p: { children: React.ReactNode }) => p.children,
  SettingsRow: (p: { testID: string; onPress(): void }) => {
    if (p.testID === "account-sign-out") world.start = p.onPress;
    if (p.testID === "account-delete") world.deleteAccount = p.onPress;
    return null;
  },
}));
vi.mock("./AccountDialogs", () => ({
  DeleteAccountDialog: (p: { onConfirm(): void }) => {
    world.remove = p.onConfirm;
    return null;
  },
  KeepDataDialog: (p: { onRemove(): void }) => {
    world.remove = p.onRemove;
    return null;
  },
  SignOutDialog: (p: {
    dialog: { body: readonly string[]; typed: boolean };
    onConfirm(typed: string): void;
  }) => {
    world.shown = p.dialog;
    world.confirm = p.onConfirm;
    return null;
  },
}));

const { useReducer } = await import("react");
const { SignOutNeedsConfirmation } = await import("@/data/auth");
const { AccountSection, useAccountQuestion } = await import("./AccountSection");
const { SignOutButton } = await import("./SignOutButton");
const { useLockedSignOut } = await import("@/safety/LockedSignOut");

const WAITING =
  "Tes nouveaux mots n’ont pas encore remplacé les anciens. Garde les deux.";
const waiting = {
  kind: "cloud",
  unsent: 0,
  canExport: false,
  waits: "unchanged",
} as const;
const settled = { kind: "cloud", unsent: 0, canExport: false } as const;

function Settings() {
  const question = useAccountQuestion();
  const [, again] = useReducer((n: number) => n + 1, 0);
  world.render = again;
  return world.loading ? null : <AccountSection question={question} />;
}
function Locked() {
  const { start, dialog } = useLockedSignOut(() => {});
  world.start = start;
  return dialog;
}
const press = () => live(() => world.start());
const moved = () =>
  live(() => {
    for (const listener of world.listeners) listener();
  });

beforeEach(() => {
  Object.assign(world, {
    now: waiting,
    shown: null,
    given: [],
    refuse: null,
    loading: false,
  });
  world.listeners.clear();
});

describe.each([
  ["Réglages", () => <Settings />, press],
  ["a page's button", () => <SignOutButton canPush={false} />, press],
  ["the lock screen", () => <Locked />, press],
  [
    "the data kept after the account's deletion",
    () => <Settings />,
    async () => {
      await live(() => world.deleteAccount());
      await live(() => world.remove());
      // _Supprimer_: refused until the question is asked.
      world.refuse = new SignOutNeedsConfirmation(world.now as never);
      await live(() => world.remove());
      world.refuse = null;
      world.given = [];
    },
  ],
])("%s", (_where, screen, ask) => {
  it("says what is true once the new words are in place, and gives what it showed", async () => {
    const root = await mount(screen());
    await ask();
    expect(world.shown?.body).toContain(WAITING);
    world.now = settled;
    await moved();
    expect(world.shown?.body).not.toContain(WAITING);
    expect(world.shown?.typed).toBe(false);
    await live(() => world.confirm(""));
    expect(world.given).toMatchObject([{ confirm: "", shown: settled }]);
    await root.unmount();
    expect(world.listeners.size).toBe(0);
  });

  it("counts a change written meanwhile", async () => {
    world.now = { ...settled, unsent: 1 };
    const root = await mount(screen());
    await ask();
    const before = world.shown?.body;
    world.now = { ...settled, unsent: 2 };
    await moved();
    expect(world.shown?.body).not.toEqual(before);
    world.refuse = new SignOutNeedsConfirmation({ ...settled, unsent: 3 });
    await live(() => world.confirm("SUPPRIMER"));
    expect(world.given).toMatchObject([{ shown: { unsent: 2 } }]);
    // Refused: the question again, with the third one.
    expect(JSON.stringify(world.shown?.body)).toContain("3");
    await root.unmount();
  });
});

it("Réglages' sections back after a change of key: the question is read again", async () => {
  const root = await mount(<Settings />);
  await press();
  world.loading = true;
  await live(() => world.render());
  world.now = settled;
  world.loading = false;
  await live(() => world.render());
  expect(world.shown?.body).not.toContain(WAITING);
  await root.unmount();
});
