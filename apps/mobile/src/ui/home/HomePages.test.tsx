// Home's pages (home.md § Account pages): which one a scroll rests on, the
// one that is read, and the dots' single stop.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    ScrollView: m.View,
  })),
);
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  return {
    default: { View },
    useAnimatedStyle: () => ({}),
    useSharedValue: (value: unknown) => ({ get: () => value, set: () => {} }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("expo-router", () => ({ useIsFocused: () => true }));
vi.mock("../motion", () => ({ springFor: () => ({}) }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../system/Pressable", async () => {
  const { Pressable } = await import("@/test/native-host");
  return {
    Pressable,
    ScrollPress: ({ children }: { children: ReactNode }) => children,
  };
});
vi.mock("../system/RingPressable", async () => {
  const { Pressable } = await import("@/test/native-host");
  return { RingPressable: Pressable };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { HomePages, pageAt } = await import("./HomePages");

describe("pageAt", () => {
  it("is the nearest page, inside the list", () => {
    expect(pageAt(0, 360, 3)).toBe(0);
    expect(pageAt(361.4, 360, 3)).toBe(1);
    expect(pageAt(719, 360, 3)).toBe(2);
    expect(pageAt(2000, 360, 3)).toBe(2);
    expect(pageAt(-20, 360, 3)).toBe(0);
    expect(pageAt(100, 0, 3)).toBe(0);
  });
});

describe("HomePages", () => {
  it("opens on the first page, the only one shown", () => {
    const shown: Record<string, boolean> = {};
    const page = (name: string) => ({
      key: name,
      name,
      content: (on: boolean) => {
        shown[name] = on;
        return null;
      },
    });
    render(<HomePages pages={[page("Compte courant"), page("Récap")]} />);
    expect(shown).toEqual({ "Compte courant": true, Récap: false });
  });
});
