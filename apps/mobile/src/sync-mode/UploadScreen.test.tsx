// The encrypted upload is a full screen with nothing to tap (sync.md §
// Turning sync on). The 7c walk, predictive back on: back during the upload
// left for Réglages, then the upload's end pulled the person onto the new
// words from wherever they had gone. Back, the key or the gesture, now does
// nothing while it runs; the hold lifts before the screen leaves on its
// own (a held screen can't be replaced), and when it fails (_Activer_ is
// there to try again, back leaves).
import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";

const s = vi.hoisted(() => ({
  held: [] as boolean[],
  back: [] as (() => boolean)[],
  nav: [] as string[],
  finish: null as null | ((r: { newWords: unknown }) => void),
  fail: null as null | ((e: Error) => void),
}));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    BackHandler: {
      addEventListener: (_: string, fn: () => boolean) => {
        s.back.push(fn);
        return {
          remove: () => {
            s.back = s.back.filter((f) => f !== fn);
          },
        };
      },
    },
  })),
);
vi.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  usePreventRemove: (on: boolean) => {
    s.held.push(on);
  },
}));
vi.mock("@/keys/parts", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Page: (p: { children: React.ReactNode; footer?: React.ReactNode }) => (
      <View>
        {p.children}
        {p.footer}
      </View>
    ),
    Para: (p: { children: React.ReactNode }) => <View>{p.children}</View>,
  };
});
vi.mock("@/ui/system/Button", () => ({ Button: () => null }));
vi.mock("@/ui/system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./app-nav", () => ({ appNav: {} }));
vi.mock("./nav", () => ({
  leaveUpload: () => {
    // A held screen can't leave: the hold must be off by now.
    s.nav.push(s.held.at(-1) ? "blocked" : "left");
  },
  toElsewhere: () => s.nav.push(s.held.at(-1) ? "blocked" : "elsewhere"),
}));
vi.mock("./services", () => {
  const run = () =>
    new Promise<{ newWords: unknown }>((resolve, reject) => {
      s.finish = resolve;
      s.fail = reject;
    });
  return { turnOnHere: run, keepThisPhoneData: run };
});

const { UploadScreen } = await import("./UploadScreen");

beforeEach(() => {
  s.held = [];
  s.back = [];
  s.nav = [];
});

describe("The upload screen", () => {
  it("holds back while the upload runs", async () => {
    const root = await mount(createElement(UploadScreen));
    expect(s.held.at(-1)).toBe(true);
    // The back key is taken, so it never leaves Pocket either.
    expect(s.back.length).toBe(1);
    expect(s.back[0]?.()).toBe(true);
    await root.unmount();
  });

  it("lets go before it leaves, once done", async () => {
    const root = await mount(createElement(UploadScreen));
    await live(() => s.finish?.({ newWords: null }));
    expect(s.held.at(-1)).toBe(false);
    expect(s.back.length).toBe(0);
    expect(s.nav).toEqual(["left"]);
    await root.unmount();
  });

  it("lets go when it fails: back leaves, Activer tries again", async () => {
    const root = await mount(createElement(UploadScreen));
    await live(() => s.fail?.(new Error("offline")));
    expect(s.held.at(-1)).toBe(false);
    expect(s.back.length).toBe(0);
    await root.unmount();
  });
});
