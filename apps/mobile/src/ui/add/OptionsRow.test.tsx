// Screen 2's options row (add.md § Screen 2, § Refund; quick add § Types):
// _Compte_, _Date_, the set extras, _Remboursement_ as a toggle in
// _Dépense_ only, _Note_, _Étiquettes_. On the example world, today
// Thursday 10 December 2026.
import type { IsoDate } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test/native-host";
import {
  applyWhat,
  buildSave,
  type Draft,
  type DraftContext,
  keyPress,
  newDraft,
  setRefund,
  setType,
} from "./draft";

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../system/Chip", async () => {
  const { Pressable } = await import("@/test/native-host");
  return {
    Chip: (p: Record<string, unknown>) => (
      <Pressable
        testID={p.testID}
        onPress={p.onPress}
        selected={p.selected}
        disabled={p.disabled}
        iconOnly={p.iconOnly}
        label={p.label}
      />
    ),
  };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { entryOptions, OptionsRow } = await import("./OptionsRow");
type Input = Parameters<typeof entryOptions>[0];

const A = X.accounts;
const ctx: DraftContext = {
  lines: W.lines,
  accounts: W.accounts,
  pots: W.pots,
  rules: W.rules,
  defaultAccountId: A.compteCourant,
};
const TODAY = "2026-12-10" as IsoDate;

function optionsFor(draft: Draft, over: Partial<Input> = {}) {
  const calls = { open: vi.fn(), refund: vi.fn() };
  const chips = entryOptions({
    draft,
    beforePocket: false,
    account: { name: "Compte courant" },
    date: { label: "Aujourd’hui", spoken: "Aujourd’hui" },
    countsFor: null,
    pot: undefined,
    locked: false,
    open: calls.open,
    onRefund: calls.refund,
    ...over,
  });
  return { chips, calls };
}

const fresh = () => newDraft({ today: TODAY, ctx });

describe("entryOptions: the options row (add.md § Screen 2)", () => {
  it("Dépense: Remboursement is in the row, a toggle, off", () => {
    const { chips } = optionsFor(fresh());
    expect(chips.map((c) => c.key)).toEqual([
      "account",
      "date",
      "refund",
      "description",
      "tags",
    ]);
    const refund = chips.find((c) => c.key === "refund");
    expect(refund).toMatchObject({
      label: "Remboursement",
      spoken: "Remboursement",
      selected: false,
    });
  });

  it("a tap turns it on; on, it shows selected and a tap turns it off", () => {
    const off = optionsFor(fresh());
    off.chips.find((c) => c.key === "refund")?.onPress();
    expect(off.calls.refund).toHaveBeenCalledTimes(1);
    expect(off.calls.open).not.toHaveBeenCalled();

    const on = optionsFor(setRefund(fresh(), true, ctx));
    const chip = on.chips.find((c) => c.key === "refund");
    expect(chip?.selected).toBe(true);
    chip?.onPress();
    expect(on.calls.refund).toHaveBeenCalledTimes(1);
  });

  it("Revenu and Virement: no Remboursement", () => {
    for (const type of ["income", "transfer"] as const) {
      const { chips } = optionsFor(setType(fresh(), type, ctx));
      expect(chips.map((c) => c.key)).not.toContain("refund");
    }
  });

  it("a pot payment whose repay is done stays an expense: the toggle is disabled", () => {
    const draft = { ...fresh(), paidFromPotId: X.pots.voyage };
    const { chips } = optionsFor(draft, {
      pot: { name: "Voyage" },
      locked: true,
    });
    expect(chips.find((c) => c.key === "refund")?.disabled).toBe(true);
  });

  it("a before-Pocket entry: no options", () => {
    expect(optionsFor(fresh(), { beforePocket: true }).chips).toEqual([]);
  });

  it("the toggle in the row, then a row tap, saves type: refund", () => {
    let draft = ["4", ",", "2"].reduce(
      (d, k) => keyPress(d, k as Parameters<typeof keyPress>[1]).draft,
      fresh(),
    );
    const chips = entryOptions({
      draft,
      beforePocket: false,
      account: { name: "Compte courant" },
      date: { label: "Aujourd’hui", spoken: "Aujourd’hui" },
      countsFor: null,
      pot: undefined,
      locked: false,
      open: () => {},
      onRefund: () => {
        draft = setRefund(draft, !draft.refund, ctx);
      },
    });
    chips.find((c) => c.key === "refund")?.onPress();
    draft = applyWhat(
      draft,
      { kind: "line", lineId: X.lines.courses, due: false, planned: 3500 },
      ctx,
    );
    const r = buildSave(draft, ctx);
    expect(r.ok && r.body).toMatchObject({
      type: "refund",
      amount: 420,
      lineId: X.lines.courses,
    });
  });
});

describe("entryOptions: Note and Étiquettes (add.md § Screen 2, the options row)", () => {
  it("unset, each is its icon alone, spoken by its name", () => {
    const { chips } = optionsFor(fresh());
    const note = chips.find((c) => c.key === "description");
    const tags = chips.find((c) => c.key === "tags");
    expect(note).toMatchObject({ iconOnly: true, spoken: "Note" });
    expect(tags).toMatchObject({ iconOnly: true, spoken: "Étiquettes" });
  });

  it("set, each shows its value", () => {
    const { chips } = optionsFor({
      ...fresh(),
      description: "Pain et croissants",
      tags: ["vacances"],
    });
    const note = chips.find((c) => c.key === "description");
    const tags = chips.find((c) => c.key === "tags");
    expect(note?.iconOnly).toBe(false);
    expect(note?.label).toBe("Pain et croissants");
    expect(tags?.iconOnly).toBe(false);
  });

  it("the other chips keep their labels", () => {
    const { chips } = optionsFor(fresh());
    for (const c of chips.filter(
      (c) => c.key !== "description" && c.key !== "tags",
    )) {
      expect(c.iconOnly ?? false).toBe(false);
    }
  });
});

describe("OptionsRow", () => {
  it("a toggle chip shows and says its state", () => {
    const { chips } = optionsFor(setRefund(fresh(), true, ctx));
    const tree = render(<OptionsRow chips={chips} />);
    const chip = tree.nodes.find((n) => n.props.testID === "option-refund");
    expect(chip?.props.selected).toBe(true);
    const node = tree.parentOf(tree.parentOf(chip as NonNullable<typeof chip>));
    expect(node.props.accessibilityLabel).toBe("Remboursement");
    expect(node.props.accessibilityState).toEqual({ selected: true });
    const account = tree.nodes.find((n) => n.props.testID === "option-account");
    expect(account?.props.selected).toBeUndefined();
  });

  it("one TalkBack stop per chip: the chip inside its spoken wrapper is hidden", () => {
    const { chips } = optionsFor(fresh());
    const tree = render(<OptionsRow chips={chips} />);
    for (const c of chips) {
      const chip = tree.nodes.find((n) => n.props.testID === `option-${c.key}`);
      const hider = tree.parentOf(chip as NonNullable<typeof chip>);
      expect(hider.props.importantForAccessibility).toBe("no-hide-descendants");
      expect(hider.props.accessibilityElementsHidden).toBe(true);
      expect(tree.parentOf(hider).props.accessibilityLabel).toBe(c.spoken);
    }
  });

  it("an icon-only chip is drawn without its label", () => {
    const { chips } = optionsFor(fresh());
    const tree = render(<OptionsRow chips={chips} />);
    const note = tree.nodes.find(
      (n) => n.props.testID === "option-description",
    );
    expect(note?.props.iconOnly).toBe(true);
    const account = tree.nodes.find((n) => n.props.testID === "option-account");
    expect(account?.props.iconOnly).toBe(false);
  });
});
