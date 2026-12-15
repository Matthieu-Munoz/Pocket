// Home's phrase banner under TalkBack (the emulator walk, MT-A1): the
// banner's summary says its title and body once; the two texts aren't
// stops of their own after it; _Les noter_ stays a stop.
import { KEYS_COPY as C } from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { render, type Tree } from "@/test/native-host";

/** Whether the title needs more than two lines beside the action. */
const words = vi.hoisted(() => ({ tall: false }));
vi.mock("@/ui/home/tall-words", () => ({
  BANNER_LINES: 2,
  useTallWords: () => ({ tall: words.tall, action: {}, copy: null }),
}));

vi.mock("react-native", async () => {
  const { reactNative } = await import("@/test/native-host");
  return {
    ...reactNative,
    AppState: { addEventListener: () => ({ remove() {} }) },
  };
});
vi.mock("expo-camera", () => ({ CameraView: () => null }));
vi.mock("expo-router", () => ({ router: {}, useFocusEffect: () => {} }));
vi.mock("@/data/local-store", () => ({ useRelaySync: () => ({}) }));
vi.mock("@/safety", () => ({ BackupRows: () => null }));
vi.mock("@/sync-mode/SyncSwitchRow", () => ({ SyncSwitchRow: () => null }));
vi.mock("@/ui/settings/SettingsBlock", () => ({
  SettingsRow: () => null,
  SettingsSection: () => null,
}));
vi.mock("@/ui/system/Button", async () => {
  const { Pressable } = await import("@/test/native-host");
  return {
    Button: ({ label }: { label: string }) => (
      <Pressable accessibilityLabel={label} />
    ),
  };
});
vi.mock("@/ui/system/Icon", () => ({ Icon: () => null }));
vi.mock("@/ui/system/snackbar", () => ({ useSnackbar: () => ({}) }));
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./dialogs", () => ({ ChangeWordsDialog: () => null }));
vi.mock("./services", () => ({}));
vi.mock("./kept-phrase", () => ({ useKeptPhrase: () => null }));
vi.mock("./launch-hook", () => ({ useKeysRedirect: () => {} }));

const { PhraseBanner } = await import("./index");

/** Whether `node` or an ancestor hides its subtree from TalkBack. */
function hidden(tree: Tree, id: number | null): boolean {
  if (id === null) return false;
  const node = tree.nodes.find((n) => n.id === id);
  if (!node) return false;
  if (node.props.importantForAccessibility === "no-hide-descendants")
    return true;
  return hidden(tree, node.parent);
}

describe("PhraseBanner (MT-A1)", () => {
  it("says title and body once, in its summary", () => {
    const tree = render(<PhraseBanner />);
    expect(hidden(tree, tree.text(C.bannerTitle).id)).toBe(true);
    const summary = tree.nodes.find(
      (n) => n.props.accessibilityRole === "summary",
    );
    expect(summary?.props.accessibilityLabel).toBe(
      `${C.bannerTitle}. ${C.bannerBody}`,
    );
    // One line of words, two at most, and the action beside them (M4).
    expect(tree.text(C.bannerTitle).props.numberOfLines).toBe(2);
    expect(tree.nodes.some((n) => n.text === C.bannerBody)).toBe(false);
    const action = tree.nodes.find(
      (n) => n.props.accessibilityLabel === C.bannerAction,
    );
    expect(action).toBeTruthy();
    expect(hidden(tree, action?.id ?? null)).toBe(false);
  });

  it("a title too long beside its action is whole, the action under it", () => {
    words.tall = true;
    const tree = render(<PhraseBanner />);
    words.tall = false;
    expect(tree.text(C.bannerTitle).props.numberOfLines).toBeUndefined();
    expect(tree.nodes.some((n) => n.text === C.bannerBody)).toBe(false);
    expect(
      tree.nodes.some((n) => n.props.accessibilityLabel === C.bannerAction),
    ).toBe(true);
  });
});
