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
  TextField: (p: { onChangeText: (text: string) => void }) => {
    seen.name = p.onChangeText;
    return null;
  },
}));
vi.mock("../../system/haptics", () => ({
  haptic: (kind: string) => void seen.haptics.push(kind),
}));
vi.mock("../../system/AmountField", () => ({ AmountField: nothing }));
vi.mock("../../system/Button", () => ({ Button: nothing }));
vi.mock("../../system/Chip", () => ({ Chip: nothing }));
vi.mock("../../system/FormError", () => ({ FormError: nothing }));
vi.mock("../../system/Icon", () => ({ Icon: nothing }));
vi.mock("../../system/SelectField", () => ({ SelectField: nothing }));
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
