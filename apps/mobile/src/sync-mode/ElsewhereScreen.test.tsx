// The stopped and not-home screens' destructive text buttons (sync.md § The
// data home, § The old phone): _Supprimer les données de cet appareil_ and
// _Les supprimer_ are error-colored text, the kit's `error` tone.
import { colors } from "@pocket/tokens";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";

vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return {
    ...m.reactNative,
    ActivityIndicator: m.View,
    AppState: { addEventListener: () => ({ remove() {} }) },
    BackHandler: {
      addEventListener: () => ({ remove() {} }),
      exitApp() {},
    },
  };
});
vi.mock("react-native-svg", () => ({ default: () => null, Path: () => null }));
vi.mock("expo-router", () => ({ router: {} }));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-14" }));
vi.mock("@/keys/parts", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Page: ({ children }: { children: ReactNode }) => <View>{children}</View>,
    Para: ({ children }: { children: ReactNode }) => <View>{children}</View>,
  };
});
vi.mock("@/ui/system/PressBase", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PressBase: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("@/ui/system/Icon", () => ({ Icon: () => null }));
vi.mock("@/ui/system/PocketShape", () => ({ PocketShape: () => null }));
vi.mock("@/ui/system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("@/ui/system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("@/ui/theme", async () => {
  const { themeFor } = await import("@/ui/theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("./dialogs", () => ({ NoPhoneSheet: () => null }));
vi.mock("@/ui/system/ConfirmDialog", () => ({ ConfirmDialog: () => null }));
vi.mock("@/ui/account/AccountDialogs", () => ({
  TypedConfirmSheet: () => null,
}));
vi.mock("./services", () => ({}));

const { DeleteChangesButton, DeleteDataButton } = await import(
  "./ElsewhereScreen"
);

describe("the data home's destructive text buttons", () => {
  it("_Supprimer les données de cet appareil_ is error-colored text", () => {
    const tree = render(<DeleteDataButton busy={false} onPress={() => {}} />);
    expect(
      tree.text("Supprimer les données de cet appareil").style,
    ).toMatchObject({ color: colors.light.error });
  });

  it("_Les supprimer_ is error-colored text", () => {
    const tree = render(
      <DeleteChangesButton busy={false} onPress={() => {}} />,
    );
    expect(tree.text("Les supprimer").style).toMatchObject({
      color: colors.light.error,
    });
  });

  it("disabled while the screen works, as any text button", () => {
    const tree = render(<DeleteDataButton busy onPress={() => {}} />);
    expect(
      tree.text("Supprimer les données de cet appareil").style.color,
    ).not.toBe(colors.light.error);
  });
});
