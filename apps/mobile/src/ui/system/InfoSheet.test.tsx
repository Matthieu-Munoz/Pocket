// The container of the sheets that aren't forms (owner round 3 item 2: no
// drawer cuts its text): the title, what sits under it and the footer stay
// out of the scroll area, the rest scrolls, and no title is clamped.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, render } from "@/test/native-host";
import { SHEET_BOTTOM, SHEET_HANDLE, SHEET_TOP } from "./keyboard";

/** The views that measure themselves and the scroll area, as last drawn. */
const drawn = vi.hoisted(() => ({
  measured: [] as ((e: unknown) => void)[],
  cap: 0,
  sheet: vi.fn(),
  close: vi.fn(),
}));
vi.mock("react-native", async () => {
  const { flatten, reactNative, View } = await import("@/test/native-host");
  return {
    ...reactNative,
    View: (props: Record<string, unknown>) => {
      if (props.onLayout) drawn.measured.push(props.onLayout as () => void);
      return <View {...props} />;
    },
    ScrollView: (props: Record<string, unknown>) => {
      drawn.cap = Number(flatten(props.style).maxHeight);
      return <View testID="scroll" {...props} />;
    },
  };
});
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View } = await import("@/test/native-host");
  const Pass = ({ children }: { children?: ReactNode }) => (
    <View>{children}</View>
  );
  return {
    ModalBottomSheet: (props: { children?: ReactNode }) => {
      drawn.sheet(props);
      return <Pass {...props} />;
    },
    RNHostView: Pass,
  };
});
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));
vi.mock("./PocketHost", () => ({
  PocketHost: ({ children }: { children?: ReactNode }) => children,
}));
vi.mock("./Icon", () => ({ Icon: () => null }));
vi.mock("./IconButton", () => ({
  IconButton: (props: unknown) => {
    drawn.close(props);
    return null;
  },
}));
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

// The title, what is under it and the footer grow with the text size: their
// own heights, not an estimate, decide what is left to the content.
describe("an info sheet's scroll area", () => {
  async function cap(footer: ReactNode, heights: number[]) {
    device.height = 892;
    drawn.measured = [];
    const root = await mount(
      <InfoSheet
        title={TITLE}
        header={() => <Text>Revenir</Text>}
        footer={footer}
        onClose={() => {}}
      >
        {() => <Text>Une ligne</Text>}
      </InfoSheet>,
    );
    const boxes = drawn.measured.slice(0, 2);
    expect(boxes.length).toBe(heights.length);
    await live(() =>
      boxes.forEach((lay, i) => {
        lay({ nativeEvent: { layout: { height: heights[i] } } });
      }),
    );
    await root.unmount();
    return drawn.cap;
  }
  const rest = 892 - 24 - SHEET_TOP - 48 - SHEET_HANDLE - SHEET_BOTTOM;

  it("is what the measured title, header and footer leave", async () => {
    expect(await cap(<Text>Activer</Text>, [200, 88])).toBe(rest - 200 - 88);
    expect(await cap(<Text>Activer</Text>, [120, 72])).toBe(rest - 120 - 72);
  });

  it("without a footer, what the title and the header leave", async () => {
    expect(await cap(undefined, [200])).toBe(rest - 200);
  });
});

describe("the optional close button and dismissal guard", () => {
  function sheet(locked?: boolean | "outside", closeLabel?: string) {
    const onClose = vi.fn();
    drawn.sheet.mockClear();
    drawn.close.mockClear();
    render(
      <InfoSheet
        title={TITLE}
        locked={locked}
        closeLabel={closeLabel}
        onClose={onClose}
      >
        {() => <Text>Contenu</Text>}
      </InfoSheet>,
    );
    return {
      onClose,
      modal: drawn.sheet.mock.calls.at(-1)?.[0],
      button: drawn.close.mock.calls.at(-1)?.[0],
    };
  }
  it("leaves existing sheets on the native defaults", () => {
    const { modal, button, onClose } = sheet();
    expect(modal.properties).toBeUndefined();
    expect(modal.sheetGesturesEnabled).toBeUndefined();
    expect(button).toBeUndefined();
    modal.onDismissRequest();
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("keeps Back and the explicit close action available during editing", async () => {
    const { modal, button, onClose } = sheet("outside", "Fermer");
    expect(modal.sheetGesturesEnabled).toBe(false);
    expect(modal.properties).toMatchObject({
      shouldDismissOnBackPress: true,
      shouldDismissOnClickOutside: false,
    });
    expect(button).toMatchObject({
      label: "Fermer",
      disabled: false,
      icon: "close",
    });
    await live(() => button.onPress());
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("cannot dismiss a write in progress by Back, outside press, gestures or the close button", async () => {
    const { modal, button, onClose } = sheet(true, "Fermer");
    expect(modal.sheetGesturesEnabled).toBe(false);
    expect(modal.properties).toMatchObject({
      shouldDismissOnBackPress: false,
      shouldDismissOnClickOutside: false,
    });
    expect(button.disabled).toBe(true);
    await live(() => {
      modal.onDismissRequest();
      button.onPress();
    });
    expect(onClose).not.toHaveBeenCalled();
  });
});
