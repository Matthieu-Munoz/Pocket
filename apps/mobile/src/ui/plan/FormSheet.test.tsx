// A form sheet's title (system-components § Bottom sheets): `space.6` from the
// start over fields; over prose (a typed confirmation's paragraphs at
// `space.4`), on the text's own edge, not 8dp in from it (ledger MF-1).
import { space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View } = await import("@/test/native-host");
  const Pass = ({ children }: { children?: ReactNode }) => (
    <View>{children}</View>
  );
  return { ModalBottomSheet: Pass, RNHostView: Pass };
});
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("../add/sheets", () => ({ DiscardDialog: () => null }));
vi.mock("../system/PocketHost", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketHost: ({ children }: { children?: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("../system/Screen", () => ({
  useSheetKeyboard: () => ({ keyboard: 0, ref: { current: null } }),
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/Button", () => ({ Button: () => null }));

const { FormSheet } = await import("./FormSheet");

const sheet = (prose?: boolean) =>
  render(
    <FormSheet
      title="Supprimer ton compte ?"
      dirty={false}
      prose={prose}
      onClose={() => {}}
      action={() => null}
    >
      {null}
    </FormSheet>,
  ).text("Supprimer ton compte ?");

describe("a form sheet's title inset", () => {
  it("over fields: space.6 from the start", () => {
    expect(sheet().style.paddingHorizontal).toBe(space[6]);
  });

  it("over prose: on the paragraphs' edge, space.4", () => {
    expect(sheet(true).style.paddingHorizontal).toBe(space[4]);
  });
});
