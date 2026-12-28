// Before every test file: Reanimated has no native side here, and every
// pressable draws a state layer with it.
import { vi } from "vitest";

vi.mock("react-native-reanimated", () =>
  import("./still-motion").then((m) => m.reanimated),
);

// Whether a screen is shown is its navigator's to say, which most tests have
// none of: it is, and nothing went back.
vi.mock("../ui/system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));

// Its end-of-animation callbacks come back to JS at once.
vi.mock("react-native-worklets", () => ({
  scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) =>
    fn(...args),
}));

// What the phone remembers beside the store (`device-record.ts`, which many
// screens tell of a gesture): empty, and kept for one file's tests.
vi.mock("expo-sqlite/kv-store", () => {
  const kept = new Map<string, string>();
  return {
    default: {
      getItemSync: (key: string) => kept.get(key) ?? null,
      setItemSync: (key: string, value: string) => {
        kept.set(key, value);
      },
    },
  };
});
