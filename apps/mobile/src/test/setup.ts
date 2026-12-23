// Before every test file: Reanimated has no native side here, and every
// pressable draws a state layer with it.
import { vi } from "vitest";

vi.mock("react-native-reanimated", () =>
  import("./still-motion").then((m) => m.reanimated),
);
