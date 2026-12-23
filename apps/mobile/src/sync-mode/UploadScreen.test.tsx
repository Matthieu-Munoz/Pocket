// The encrypted upload is a full screen with nothing to tap (sync.md §
// Turning sync on). The 7c walk, predictive back on: back during the upload
// left for Réglages, then the upload's end pulled the person onto the new
// words from wherever they had gone. Back, the key or the gesture, now does
// nothing while it runs; the hold lifts before the screen leaves on its
// own (a held screen can't be replaced), and when it fails (_Activer_ is
// there to try again, back leaves).
import { space } from "@pocket/tokens";
import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { render } from "@/test/native-host";
import { SYNC_MODE_COPY } from "./copy";

const s = vi.hoisted(() => ({
  held: [] as boolean[],
  back: [] as (() => boolean)[],
  nav: [] as string[],
  finish: null as null | ((r: { newWords: unknown }) => void),
  fail: null as null | ((e: Error) => void),
  said: [] as string[],
  notes: [] as { open: boolean; gap?: number }[],
}));

vi.mock("@/ui/system/Reveal", () => ({
  Reveal: (p: { open: boolean; gap?: number; children: React.ReactNode }) => {
    s.notes.push({ open: p.open, gap: p.gap });
    return p.open ? p.children : null;
  },
}));

vi.mock("@/ui/system/ProgressFill", () => ({ ProgressFill: () => null }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    AccessibilityInfo: {
      ...m.reactNative.AccessibilityInfo,
      announceForAccessibility: (text: string) => {
        s.said.push(text);
      },
    },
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
  s.said = [];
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

  it("its failure opens and leaves in place, with the page's gap", async () => {
    const root = await mount(createElement(UploadScreen));
    expect(s.notes.at(-1)).toEqual({ open: false, gap: space[4] });
    await live(() => s.fail?.(new Error("offline")));
    expect(s.notes.at(-1)).toEqual({ open: true, gap: space[4] });
    await root.unmount();
  });
});

describe("The upload under TalkBack (sync.md § Accessibility, MF-2)", () => {
  it("a progress bar named once, its percent as its value, not a live region", () => {
    const tree = render(createElement(UploadScreen));
    const bar = tree.nodes.find(
      (n) => n.props.accessibilityRole === "progressbar",
    );
    expect(bar?.props.accessibilityLabel).toBe(SYNC_MODE_COPY.uploadName);
    expect(bar?.props.accessibilityLiveRegion).not.toBe("polite");
    expect(bar?.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 0 });
  });

  it("announced at start, once, not at each percent", async () => {
    const root = await mount(createElement(UploadScreen));
    expect(s.said).toEqual([SYNC_MODE_COPY.uploadName]);
    await root.unmount();
  });
});
