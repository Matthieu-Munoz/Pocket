// Instalment and set-aside put their answer in view (plan.md § Instalment
// purchase, § Set-aside; audit P12): the result strip is pinned in the
// bottom bar, just above _Enregistrer_, while the fields scroll under it.

import { describe, expect, it, vi } from "vitest";
import { render, View } from "@/test/native-host";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({
  router: { back() {}, canGoBack: () => true, replace() {} },
  usePreventRemove: () => () => {},
}));
vi.mock("@/data/sync", () => ({ refresh: async () => {} }));
vi.mock("../add/sheets", () => ({ DiscardDialog: () => null }));
vi.mock("./FormError", () => ({ FormError: () => null }));
vi.mock("./useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../system/Screen", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Screen: ({ children }: { children: unknown }) => (
      <View testID="screen">{children as never}</View>
    ),
    ScreenScrollView: ({ children }: { children: unknown }) => (
      <View testID="scroll">{children as never}</View>
    ),
  };
});
vi.mock("../system/BottomBar", async () => {
  const { View } = await import("@/test/native-host");
  return {
    BottomBar: ({ children }: { children: unknown }) => (
      <View testID="bottom">{children as never}</View>
    ),
  };
});
vi.mock("../system/Button", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Button: (p: Record<string, unknown>) => (
      <View testID={`button:${p.label as string}`} />
    ),
  };
});

const { PlanFormScreen } = await import("./PlanFormScreen");

describe("PlanFormScreen's result strip (P12)", () => {
  it("sits in the bottom bar, right above Enregistrer, not in the scrolled fields", () => {
    const tree = render(
      <PlanFormScreen
        title="Provision"
        online
        form={{
          saving: false,
          formError: null,
          run: async () => {},
          close: () => {},
          discard: null,
          setDiscard: () => {},
        }}
        scrollRef={{ current: null }}
        onScrollY={() => {}}
        onSave={() => {}}
        strip={<View testID="strip" />}
      >
        {null}
      </PlanFormScreen>,
    );
    const bottom = tree.nodes.find((n) => n.props.testID === "bottom");
    const strip = tree.nodes.find((n) => n.props.testID === "strip");
    const save = tree.nodes.find(
      (n) => n.props.testID === "button:Enregistrer",
    );
    expect(strip?.parent).toBe(bottom?.id);
    expect(save?.parent).toBe(bottom?.id);
    expect(tree.nodes.indexOf(strip as never)).toBeLessThan(
      tree.nodes.indexOf(save as never),
    );
  });
});
