// The line editor's _Jour_ (plan.md § Fields by kind): a select under
// _Fréquence_, only for _Chaque semaine_, _Pas de jour fixe_ then _Lundi_ …
// _Dimanche_; cleared when the line stops being weekly (a kind that can't be
// weekly, or another frequency). The controls are recorders: each records
// its label, value, options and `onChange` on a host View.

import type { MonthKey } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it, vi } from "vitest";
import { type HostNode, render } from "@/test/native-host";
import { LineFields } from "./LineFields";
import { emptyLineForm, type LineForm } from "./line-form";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("./FieldAnchor", () => ({
  FieldAnchor: ({ children }: { children: unknown }) => children,
}));
vi.mock("../system/SelectField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    SelectField: (p: Record<string, unknown>) => (
      <View testID={`select:${p.label as string}`} {...p} />
    ),
  };
});
vi.mock("../system/RadioGroup", async () => {
  const { View } = await import("@/test/native-host");
  return {
    RadioGroup: (p: Record<string, unknown>) => (
      <View testID={`radio:${p.legend as string}`} {...p} />
    ),
  };
});
vi.mock("../system/TextField", () => ({ TextField: () => null }));
vi.mock("../system/AmountField", () => ({ AmountField: () => null }));
vi.mock("../system/Switch", () => ({ Switch: () => null }));
vi.mock("../system/Button", () => ({ Button: () => null }));

const DEC = "2026-12" as MonthKey;

const spending = (patch: Partial<LineForm>): LineForm => ({
  ...emptyLineForm({
    groupId: exampleIds.groups.courses,
    kind: "spending",
    startMonth: DEC,
  }),
  name: "Courses",
  amount: 3500,
  frequency: "weekly",
  ...patch,
});

type Option = { value: string; label: string };

function fields(form: LineForm, update = vi.fn()) {
  const tree = render(
    <LineFields
      form={form}
      update={update}
      errors={{}}
      readOnly={false}
      groups={exampleWorld.groups}
      accounts={[]}
      pots={[]}
      current={DEC}
      moreOpen={false}
      onMoreOpen={() => {}}
    />,
  );
  const find = (testID: string): HostNode | undefined =>
    tree.nodes.find((n) => n.props.testID === testID);
  const get = (testID: string): HostNode => {
    const node = find(testID);
    if (!node) throw new Error(`no ${testID}`);
    return node;
  };
  return { tree, find, get, update };
}

const optionsOf = (node: HostNode) => node.props.options as Option[];
const chosenLabel = (node: HostNode) =>
  optionsOf(node).find((o) => o.value === node.props.value)?.label;
const optionValue = (node: HostNode, label: string) => {
  const option = optionsOf(node).find((o) => o.label === label);
  if (!option) throw new Error(`no option ${label}`);
  return option.value;
};

describe("LineFields: _Jour_ of a weekly line", () => {
  it("shows _Jour_ under _Fréquence_ only for _Chaque semaine_", () => {
    const { tree, get } = fields(spending({ weekDay: 3 }));
    const day = get("select:Jour");
    const frequency = get("select:Fréquence");
    expect(tree.nodes.indexOf(day)).toBe(tree.nodes.indexOf(frequency) + 1);
    for (const f of ["monthly", "every2", "yearly", "once"] as const) {
      expect(fields(spending({ frequency: f })).find("select:Jour")).toBe(
        undefined,
      );
    }
  });

  it("offers _Pas de jour fixe_ then _Lundi_ … _Dimanche_; the value is the day", () => {
    const day = fields(spending({ weekDay: 3 })).get("select:Jour");
    expect(optionsOf(day).map((o) => o.label)).toEqual([
      "Pas de jour fixe",
      "Lundi",
      "Mardi",
      "Mercredi",
      "Jeudi",
      "Vendredi",
      "Samedi",
      "Dimanche",
    ]);
    expect(chosenLabel(day)).toBe("Mercredi");
    expect(
      chosenLabel(fields(spending({ weekDay: null })).get("select:Jour")),
    ).toBe("Pas de jour fixe");
  });

  it("picking a day sets it; _Pas de jour fixe_ clears it", () => {
    const { get, update } = fields(spending({ weekDay: null }));
    const day = get("select:Jour");
    const onChange = day.props.onChange as (v: string) => void;
    onChange(optionValue(day, "Mercredi"));
    expect(update).toHaveBeenLastCalledWith({ weekDay: 3 });
    onChange(optionValue(day, "Pas de jour fixe"));
    expect(update).toHaveBeenLastCalledWith({ weekDay: null });
  });

  it("a kind change that resets weekly to monthly also clears the day", () => {
    const { get, update } = fields(spending({ weekDay: 3 }));
    const kind = get("radio:Genre").props.onChange as (k: string) => void;
    kind("bill");
    expect(update).toHaveBeenLastCalledWith(
      expect.objectContaining({ frequency: "monthly", weekDay: null }),
    );
  });

  it("leaving _Chaque semaine_ clears the day", () => {
    const { get, update } = fields(spending({ weekDay: 3 }));
    const frequency = get("select:Fréquence").props.onChange as (
      f: string,
    ) => void;
    frequency("monthly");
    expect(update).toHaveBeenLastCalledWith({
      frequency: "monthly",
      weekDay: null,
    });
  });
});
