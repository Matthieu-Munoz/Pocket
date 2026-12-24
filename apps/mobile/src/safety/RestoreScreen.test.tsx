// The restore's words typed, then back (SY-56): Pocket asks before dropping
// them, as _J’ai mes 12 mots_ does; restoring, back is held by the restore.
import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  fields: [] as Props[],
  dialog: null as Props | null,
  asks: false,
  onPrevent: null as null | ((o: { repeat: () => void }) => void),
  repeated: 0,
}));
vi.mock("@/safety/secure-device", () => ({
  secureWindow: { hold: () => ({ ready: Promise.resolve(), release() {} }) },
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    BackHandler: { addEventListener: () => ({ remove() {} }) },
  })),
);
vi.mock("expo-router", () => ({
  router: { canGoBack: () => true, back() {}, replace() {} },
  usePreventRemove: (on: boolean, fn?: typeof seen.onPrevent) => {
    if (!fn) return;
    seen.asks = on;
    seen.onPrevent = fn;
  },
}));
vi.mock("@/ui/fonts", () => ({ textStyle: () => ({}) }));
vi.mock("@/ui/theme", () => ({ useTheme: () => ({ colors: {} }) }));
vi.mock("@/ui/settings/SettingsBlock", () => ({
  SettingsBlock: () => null,
  SettingsRow: () => null,
}));
vi.mock("@/ui/system/BottomBar", () => ({ BottomBar: () => null }));
vi.mock("@/ui/system/Button", () => ({ Button: () => null }));
vi.mock("@/ui/system/FormError", () => ({ FormError: () => null }));
vi.mock("@/ui/system/ProgressFill", () => ({ ProgressFill: () => null }));
vi.mock("@/ui/system/Screen", () => ({
  Screen: ({ children }: Props) => children,
  ScreenScrollView: ({ children }: Props) => children,
}));
vi.mock("@/ui/system/TextField", () => ({
  TextField: (p: Props) => {
    seen.fields.push(p);
    return null;
  },
}));
vi.mock("@/ui/system/ConfirmDialog", () => ({
  DiscardDialog: (p: Props) => {
    seen.dialog = p;
    return null;
  },
}));
vi.mock("./services", () => ({}));

const { RestoreScreen } = await import("./RestoreScreen");

beforeEach(() => {
  Object.assign(seen, { fields: [], dialog: null, asks: false, repeated: 0 });
});

describe("leaving the restore", () => {
  it("nothing typed: it just closes; a word typed: Abandonner les modifications ?", async () => {
    const root = await mount(createElement(RestoreScreen));
    expect(seen.asks).toBe(false);
    const type = seen.fields.at(-12)?.onChangeText as (t: string) => void;
    await live(() => type("abri"));
    expect(seen.asks).toBe(true);
    await live(() => seen.onPrevent?.({ repeat: () => seen.repeated++ }));
    expect(seen.repeated).toBe(0);
    const discard = seen.dialog as Props | null;
    await live(() => (discard?.onDiscard as (() => void) | undefined)?.());
    expect(seen.repeated).toBe(1);
    expect(seen.asks).toBe(false);
    await root.unmount();
  });
});
