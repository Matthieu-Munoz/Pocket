// _Enregistrer_ in setup's account and pot sheets, as the hand feels it
// (motion round, M8): one confirm once it is stored, one reject when a field
// is missing or the save is refused, and the sheet closes only when stored.
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { live, mount } from "@/test/live-render";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  data: null as unknown,
  open: new Map<string, () => void>(),
  name: null as ((text: string) => void) | null,
  /** Every typed field, by its label. */
  fields: new Map<string, Props>(),
  chips: new Map<string, () => void>(),
  selects: new Map<string, (value: string) => void>(),
  dirty: null as unknown,
  save: null as (() => void) | null,
  calls: [] as string[],
  fails: false,
  haptics: [] as string[],
  sheets: 0,
}));
const nothing = () => null;

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../../plan/pocket-store", () => ({
  localApi: new Proxy(
    {},
    {
      get: (_, name: string) => async () => {
        seen.calls.push(name);
        if (seen.fails) throw new Error("no");
      },
    },
  ),
}));
vi.mock("@/data/local-store", () => ({ useLocalStore: () => null }));
vi.mock("../../home/writes", () => ({ writes: {} }));
vi.mock("../frame", () => ({
  useSetup: () => ({
    data: seen.data,
    today: "2026-12-10",
    current: "2026-12",
  }),
  useSetupNav: () => ({ busy: null, advance: () => {}, errorBox: null }),
  StepLayout: ({ children }: { children: ReactNode }) => children,
  StepButtons: nothing,
}));
vi.mock("../removal", () => ({
  RemoveButton: nothing,
  useRemoval: () => async () => {},
}));
vi.mock("../../accounts/parts", () => ({
  AccountRowItem: nothing,
  UnassignedRowItem: nothing,
  PotRowItem: (p: {
    item: { view: { name: string } };
    onPress: () => void;
  }) => {
    seen.open.set(p.item.view.name, p.onPress);
    return null;
  },
}));
vi.mock("../../plan/IconGrid", () => ({ IconGrid: nothing }));
vi.mock("../../plan/useOnline", () => ({ writeErrorMessage: () => "Erreur" }));
vi.mock("../../system/FormSheet", async () => {
  const { useEffect } = await import("react");
  return {
    FormSheet: (p: Props) => {
      seen.dirty = p.dirty;
      useEffect(() => {
        seen.sheets += 1;
        return () => {
          seen.sheets -= 1;
        };
      }, []);
      return (
        <>
          {p.children as ReactNode}
          {(p.action as (close: () => void) => ReactNode)(
            p.onClose as () => void,
          )}
        </>
      );
    },
    SheetButton: (p: { onPress: () => void }) => {
      seen.save = p.onPress;
      return null;
    },
  };
});
vi.mock("../../system/IconButton", () => ({
  IconButton: (p: { label: string; onPress: () => void }) => {
    seen.open.set(p.label, p.onPress);
    return null;
  },
}));
vi.mock("../../system/TextField", () => ({
  TextField: (p: Props) => {
    seen.name = p.onChangeText as (text: string) => void;
    seen.fields.set(p.label as string, p);
    return null;
  },
}));
vi.mock("../../system/haptics", () => ({
  haptic: (kind: string) => void seen.haptics.push(kind),
}));
vi.mock("../../system/AmountField", () => ({
  AmountField: (p: Props) => {
    seen.fields.set(p.label as string, p);
    return null;
  },
}));
vi.mock("../../system/Button", () => ({
  Button: (p: { label: string; onPress: () => void }) => {
    seen.chips.set(p.label, p.onPress);
    return null;
  },
}));
vi.mock("../../system/Chip", () => ({
  Chip: (p: { label: string; onPress: () => void }) => {
    seen.chips.set(p.label, p.onPress);
    return null;
  },
}));
vi.mock("../../system/FormError", () => ({ FormError: nothing }));
vi.mock("../../system/Icon", () => ({ Icon: nothing }));
vi.mock("../../system/SelectField", () => ({
  SelectField: (p: { label: string; onChange: (value: string) => void }) => {
    seen.selects.set(p.label, p.onChange);
    return null;
  },
}));
vi.mock("../../system/Switch", () => ({ Switch: nothing }));
vi.mock("../../theme", async () => {
  const { themeFor } = await import("../../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AccountsStep } = await import("./AccountsStep");
const { PotsStep } = await import("./PotsStep");

beforeEach(() => {
  seen.data = applyQueue(bootstrapFixture(), emptyQueue());
  seen.open.clear();
  seen.fields.clear();
  seen.chips.clear();
  seen.calls = [];
  seen.haptics = [];
  seen.fails = false;
  seen.sheets = 0;
});

describe.each([
  {
    of: "an account",
    Step: AccountsStep,
    row: "Livret A",
    writes: "accountsPatch",
  },
  { of: "a pot", Step: PotsStep, row: "Voyage", writes: "potsPatch" },
])("saving $of", ({ Step, row, writes }) => {
  const open = async () => {
    const root = await mount(<Step />);
    const label = [...seen.open.keys()].find((l) => l.includes(row));
    await live(() => seen.open.get(label ?? "")?.());
    expect(seen.sheets).toBe(1);
    return root;
  };

  it("stored: one confirm, and the sheet closes", async () => {
    const root = await open();
    await live(() => seen.save?.());
    expect(seen.calls).toEqual([writes]);
    expect(seen.haptics).toEqual(["confirm"]);
    expect(seen.sheets).toBe(0);
    await root.unmount();
  });

  it("refused: one reject, and the sheet stays", async () => {
    seen.fails = true;
    const root = await open();
    await live(() => seen.save?.());
    expect(seen.calls).toEqual([writes]);
    expect(seen.haptics).toEqual(["reject"]);
    expect(seen.sheets).toBe(1);
    await root.unmount();
  });

  it("without a name: one reject, and nothing is sent", async () => {
    const root = await open();
    await live(() => seen.name?.(" "));
    await live(() => seen.save?.());
    expect(seen.calls).toEqual([]);
    expect(seen.haptics).toEqual(["reject"]);
    expect(seen.sheets).toBe(1);
    await root.unmount();
  });
});

type Amount = (cents: number | null, error: string | null) => void;
const amount = (label: string, cents: number | null, error: string | null) =>
  live(() =>
    (seen.fields.get(label)?.onChange as Amount | undefined)?.(cents, error),
  );
const said = (label: string) => seen.fields.get(label)?.errorText ?? null;

// KD3, patterns § Money input: an amount that can't be read is no "none".
describe("an optional amount that can't be read stops the save", () => {
  const NO = "Un montant, comme 12,50";

  it("a pot's Objectif", async () => {
    const root = await mount(<PotsStep />);
    await live(() => seen.open.get("Voyage")?.());
    await amount("Objectif", null, NO);
    // Said on the save, as the other fields' errors.
    expect(said("Objectif")).toBeNull();
    expect(seen.dirty).toBe(true);
    await live(() => seen.save?.());
    expect(seen.calls).toEqual([]);
    expect(seen.haptics).toEqual(["reject"]);
    expect(said("Objectif")).toBe(NO);
    // Emptied, it is none again: the pot saves without one.
    await amount("Objectif", null, null);
    await live(() => seen.save?.());
    expect(seen.calls).toEqual(["potsPatch"]);
    await root.unmount();
  });

  it("a loan's Mensualité", async () => {
    const root = await mount(<AccountsStep />);
    const chip = [...seen.chips.keys()].find((l) => /prêt/i.test(l));
    await live(() => seen.chips.get(chip ?? "")?.());
    await amount("Reste à payer", 3_240_00, null);
    await amount("Mensualité", null, NO);
    await live(() => seen.save?.());
    expect(seen.calls).toEqual([]);
    expect(seen.haptics).toEqual(["reject"]);
    expect(said("Mensualité")).toBe(NO);
    // Emptied, it reads as none (`AmountField`), as in Comptes.
    expect(seen.fields.get("Mensualité")?.optional).toBe(true);
    await root.unmount();
  });
});

// SY-82, SY-85: _Suivant_ through the typed fields; a new one opens on its
// first empty field, an edit opens no keyboard.
describe("the typed fields", () => {
  const focused = () =>
    [...seen.fields].filter(([, p]) => p.autoFocus).map(([label]) => label);
  const chained = () =>
    [...seen.fields].filter(([, p]) => p.onNext).map(([label]) => label);

  it("a new pot starts on Nom", async () => {
    const root = await mount(<PotsStep />);
    await live(() => seen.chips.get("Créer une poche")?.());
    expect(focused()).toEqual(["Nom"]);
    expect(chained()).toEqual(["Nom", "Solde aujourd’hui"]);
    await root.unmount();
  });

  it("a new loan starts on what is left: its name is there", async () => {
    const root = await mount(<AccountsStep />);
    const chip = [...seen.chips.keys()].find((l) => /prêt/i.test(l));
    await live(() => seen.chips.get(chip ?? "")?.());
    expect(focused()).toEqual(["Reste à payer"]);
    expect(chained()).toEqual(["Nom", "Reste à payer"]);
    await root.unmount();
  });

  it("an edit focuses none", async () => {
    for (const [Step, row] of [
      [AccountsStep, "Livret A"],
      [PotsStep, "Voyage"],
    ] as const) {
      seen.fields.clear();
      const root = await mount(<Step />);
      const label = [...seen.open.keys()].find((l) => l.includes(row));
      await live(() => seen.open.get(label ?? "")?.());
      expect(seen.fields.size).toBeGreaterThan(1);
      expect(focused()).toEqual([]);
      await root.unmount();
    }
  });
});
