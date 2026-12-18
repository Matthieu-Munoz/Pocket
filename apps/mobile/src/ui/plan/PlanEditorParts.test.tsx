import type { Cents } from "@pocket/shared";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { EditorAmount } from "./PlanEditorParts";

type Input = {
  value: string;
  selectTextOnFocus: boolean;
  onFocus(): void;
  onBlur(): void;
  onChangeText(text: string): void;
};
let input: Input;
vi.mock("react-native", async () => ({
  ...(await import("@/test/native-host")).reactNative,
  TextInput: (props: Input) => {
    input = props;
    return null;
  },
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/BottomBar", () => ({}));
vi.mock("../system/Button", () => ({}));
vi.mock("../system/Icon", () => ({}));
vi.mock("../system/PressBase", () => ({}));
vi.mock("../system/RingPressable", () => ({}));
vi.mock("../system/SelectField", () => ({}));
vi.mock("./board-data", () => ({}));
vi.mock("./Chevron", () => ({}));

function Editor() {
  const [value, setValue] = useState<Cents | null>(78000 as Cents);
  return <EditorAmount value={value} onChange={setValue} disabled={false} />;
}

it("selects an existing amount once per focus, never on a digit's layout", async () => {
  const root = await mount(<Editor />);
  try {
    expect(input.value).toBe("780");
    expect(input.selectTextOnFocus).toBe(true);
    await live(() => input.onFocus());
    // ReactEditText also selects on its next layout if still armed.
    for (const text of ["4", "49", "490"]) {
      expect(input.selectTextOnFocus).toBe(false);
      await live(() => input.onChangeText(text));
      expect(input.value).toBe(text);
    }
    await live(() => input.onBlur());
    expect(input.selectTextOnFocus).toBe(true);
  } finally {
    await root.unmount();
  }
});

let cents: Cents | null = null;
function Grouped() {
  const [value, setValue] = useState<Cents | null>(240000 as Cents);
  return (
    <EditorAmount
      value={value}
      onChange={(next) => {
        cents = next;
        setValue(next);
      }}
      disabled={false}
    />
  );
}

// The big amount groups its thousands live, as read-only amounts do
// (pocket-components § Amount entry, audit AP-19): _2 400_, never _2400_.
it("groups the thousands at rest and while typing, and reads them back", async () => {
  const root = await mount(<Grouped />);
  try {
    expect(input.value).toBe("2 400");
    await live(() => input.onFocus());
    await live(() => input.onChangeText("2 4001"));
    expect(input.value).toBe("24 001");
    expect(cents).toBe(2400100);
    await live(() => input.onChangeText("24 001,5"));
    expect(input.value).toBe("24 001,5");
    expect(cents).toBe(2400150);
  } finally {
    await root.unmount();
  }
});
