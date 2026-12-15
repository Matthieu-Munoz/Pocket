// The container of the sheets that aren't forms (owner round 3 item 2: no
// drawer cuts its text): the title, what sits under it and the footer stay
// out of the scroll area, the rest scrolls, and no title is clamped.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { device, render } from "@/test/native-host";

vi.mock("react-native", async () => {
  const { reactNative, View } = await import("@/test/native-host");
  return {
    ...reactNative,
    ScrollView: (props: Record<string, unknown>) => (
      <View testID="scroll" {...props} />
    ),
  };
});
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View } = await import("@/test/native-host");
  const Pass = ({ children }: { children?: ReactNode }) => (
    <View>{children}</View>
  );
  return { ModalBottomSheet: Pass, RNHostView: Pass };
});
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));
vi.mock("./PocketHost", () => ({
  PocketHost: ({ children }: { children?: ReactNode }) => children,
}));
vi.mock("./Icon", () => ({ Icon: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { Text } = await import("@/test/native-host");
const { InfoSheet } = await import("./InfoSheet");

const TITLE = "Téléphone de Marie-Antoinette dans la cuisine";

describe("an info sheet", () => {
  device.height = 892;
  const tree = render(
    <InfoSheet
      title={TITLE}
      header={() => <Text>Revenir</Text>}
      footer={<Text>Activer</Text>}
      onClose={() => {}}
    >
      {() => <Text>Une ligne</Text>}
    </InfoSheet>,
  );
  const scrolls = (text: string) => {
    let at = tree.text(text);
    for (;;) {
      if (at.props.testID === "scroll") return true;
      if (at.parent === null) return false;
      at = tree.parentOf(at);
    }
  };

  it("scrolls its content, not its title, header or footer", () => {
    expect(scrolls("Une ligne")).toBe(true);
    expect(scrolls(TITLE)).toBe(false);
    expect(scrolls("Revenir")).toBe(false);
    expect(scrolls("Activer")).toBe(false);
  });

  it("caps the scroll area inside the window", () => {
    const scroll = tree.nodes.find((n) => n.props.testID === "scroll");
    const max = scroll?.style.maxHeight as number;
    expect(max).toBeGreaterThan(0);
    expect(max).toBeLessThan(892 - 24 - 48);
  });

  it("is as wide as the sheet, not as its widest row", () => {
    expect(tree.nodes.some((n) => n.style.width === device.width)).toBe(true);
  });

  it("lets the title wrap, read as a heading", () => {
    const title = tree.text(TITLE);
    expect(title.props.numberOfLines).toBeUndefined();
    expect(title.props.accessibilityRole).toBe("header");
  });
});
