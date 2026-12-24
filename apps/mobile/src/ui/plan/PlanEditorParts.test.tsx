import {
  type Cents,
  formatMoney,
  type IsoDate,
  type MonthKey,
  monthInputFor,
} from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { render } from "@/test/native-host";
import { EditorAmount, LineMeaning } from "./PlanEditorParts";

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
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/Icon", () => ({}));
vi.mock("../system/PressBase", () => ({}));
vi.mock("../system/RingPressable", () => ({}));
vi.mock("../system/SelectField", () => ({}));
vi.mock("./board-data", () => ({
  euros: (cents: Cents) => formatMoney(cents),
}));
vi.mock("../system/Chevron", () => ({}));
vi.mock("../system/Reveal", () => ({ Reveal: () => null }));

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

// The big amount groups its thousands at rest, as read-only amounts do
// (pocket-components § Amount entry, audit AP-19): _2 400_. While it has
// the focus it is as typed (wave V, RC9): a grouping space under the caret
// made a backspace in the middle of the number do nothing.
it("groups the thousands at rest, edits the middle while typing, and reads them back", async () => {
  const root = await mount(<Grouped />);
  try {
    expect(input.value).toBe("2\u00a0400");
    await live(() => input.onFocus());
    expect(input.value).toBe("2400");
    // The 2 deleted in the middle of the number: a real edit.
    await live(() => input.onChangeText("400"));
    expect(input.value).toBe("400");
    expect(cents).toBe(40000);
    await live(() => input.onChangeText("24001,5"));
    expect(cents).toBe(2400150);
    await live(() => input.onBlur());
    expect(input.value).toBe("24\u00a0001,5");
  } finally {
    await root.unmount();
  }
});

it("names an exceptional payment beside the usual monthly rate", () => {
  const input = monthInputFor(stateFromWorld(W), "2027-03" as MonthKey);
  const bill = input.lines.find(
    (l) => l.kind === "bill" && l.frequency === "monthly",
  );
  if (!bill) throw new Error("Missing bill");
  const line = {
    ...bill,
    amount: 10000,
    instalmentCount: 4,
    instalmentTotal: 60000,
  };
  const sentence = (planned: number) =>
    render(
      <LineMeaning
        input={input}
        line={line}
        today={"2026-12-10" as IsoDate}
        amount={line.amount}
        planned={planned}
        carried={0}
        only={false}
        onSet={() => {}}
        disabled={false}
      />,
    ).nodes[0]?.text;
  expect(sentence(10000)).toBe("par mois");
  expect(sentence(30000)).toBe("par mois, 300 € en mars 2027");
});
