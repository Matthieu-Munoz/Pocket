import { beforeEach, describe, expect, it, vi } from "vitest";

// The device as the app sees it: Android's system contrast level (Settings >
// Accessibility > Color contrast, read by the local PocketContrast module) and
// the separate "High contrast text" toggle, which must not pick the scheme.
const device = vi.hoisted(() => ({
  contrast: 0,
  highTextContrast: false,
  listeners: new Set<(event: { contrast: number }) => void>(),
  native: true,
}));

vi.mock("expo", () => ({
  requireOptionalNativeModule: (name: string) =>
    device.native && name === "PocketContrast"
      ? {
          getContrast: () => device.contrast,
          addListener: (
            _event: "onContrastChange",
            listener: (event: { contrast: number }) => void,
          ) => {
            device.listeners.add(listener);
            return { remove: () => device.listeners.delete(listener) };
          },
        }
      : null,
}));

vi.mock("react-native", () => ({
  AccessibilityInfo: {
    isHighTextContrastEnabled: async () => device.highTextContrast,
    addEventListener: () => ({ remove() {} }),
  },
}));

function setContrast(level: number) {
  device.contrast = level;
  for (const listener of device.listeners) listener({ contrast: level });
}

beforeEach(() => {
  device.contrast = 0;
  device.highTextContrast = false;
  device.listeners.clear();
  device.native = true;
  vi.resetModules();
});

describe("high contrast follows Android's system contrast level", () => {
  it("is on when Color contrast is High, with High contrast text off", async () => {
    device.contrast = 1;
    device.highTextContrast = false;
    const { highContrastNow } = await import("./contrast");
    expect(highContrastNow()).toBe(true);
  });

  it("is off when only High contrast text is on (contrast Standard)", async () => {
    device.contrast = 0;
    device.highTextContrast = true;
    const { highContrastNow } = await import("./contrast");
    expect(highContrastNow()).toBe(false);
  });

  it("keeps the standard scheme at Medium contrast (02-color)", async () => {
    device.contrast = 0.5;
    const { highContrastNow } = await import("./contrast");
    expect(highContrastNow()).toBe(false);
  });

  it("tells subscribers when the level changes, and stops on unsubscribe", async () => {
    const { highContrastNow, subscribeHighContrast } = await import(
      "./contrast"
    );
    const changed = vi.fn();
    const unsubscribe = subscribeHighContrast(changed);
    setContrast(1);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(highContrastNow()).toBe(true);
    setContrast(0);
    expect(highContrastNow()).toBe(false);
    unsubscribe();
    setContrast(1);
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("falls back to standard where the native module is absent (web, tests)", async () => {
    device.native = false;
    device.highTextContrast = true;
    const { highContrastNow, subscribeHighContrast } = await import(
      "./contrast"
    );
    expect(highContrastNow()).toBe(false);
    expect(() => subscribeHighContrast(() => {})()).not.toThrow();
  });
});
