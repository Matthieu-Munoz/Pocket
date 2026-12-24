// _Supprimer_ in an account's, a pot's and a line's sheet during setup
// (setup.md § Interactions; SY-32, SY-33, SY-34): gone at once with
// _Annuler_; a line that already has operations asks first.
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { live, mount } from "@/test/live-render";
import { buildPlanContext } from "../../plan/plan-data";

type Props = Record<string, unknown>;
const seen = vi.hoisted(() => ({
  setup: null as unknown,
  rows: new Map<string, () => void>(),
  buttons: new Map<string, () => void>(),
  ask: null as Props | null,
  sheet: false,
  calls: [] as string[],
  haptics: [] as string[],
  /** The call that is refused. */
  refused: "",
  said: [] as { message: string; action?: { onPress: () => void } }[],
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
        if (name === seen.refused) throw new Error("no");
      },
    },
  ),
}));
vi.mock("../../home/writes", () => ({ writes: { run: vi.fn() } }));
vi.mock("@/data/local-store", () => ({
  useLocalStore: () => ({ state: {} }),
}));
vi.mock("../writes", async (real) => ({
  ...(await real<typeof import("../writes")>()),
  removeAccount: async (_: unknown, id: string) => {
    seen.calls.push(`remove ${id}`);
    if (seen.refused === "account") throw new Error("no");
    return async () => void seen.calls.push(`restore ${id}`);
  },
}));
vi.mock("../frame", () => ({
  useSetup: () => seen.setup,
  useSetupNav: () => ({ busy: null, advance: () => {}, errorBox: null }),
  StepLayout: ({ children }: { children: ReactNode }) => children,
  StepButtons: () => null,
}));
vi.mock("../../system/FormSheet", () => ({
  FormSheet: (p: Props) => {
    seen.sheet = true;
    return (p.action as (close: () => void) => ReactNode)(
      p.onClose as () => void,
    );
  },
  SheetButton: () => null,
}));
vi.mock("../../system/Button", () => ({
  Button: (p: { label: string; onPress: () => void }) => {
    seen.buttons.set(p.label, p.onPress);
    return null;
  },
}));
vi.mock("../../system/ConfirmDialog", () => ({
  ConfirmDialog: (p: Props) => {
    seen.ask = p;
    return null;
  },
}));
vi.mock("../../system/snackbar", () => ({
  useSnackbar: () => ({ show: (p: never) => seen.said.push(p) }),
}));
vi.mock("../../system/haptics", () => ({
  haptic: (kind: string) => void seen.haptics.push(kind),
}));
vi.mock("../../accounts/parts", () => ({
  AccountRowItem: nothing,
  UnassignedRowItem: nothing,
  PotRowItem: (p: {
    item: { view: { name: string } };
    onPress: () => void;
  }) => {
    seen.rows.set(p.item.view.name, p.onPress);
    return null;
  },
}));
vi.mock("../../plan/PlanBar", () => ({
  PlanBar: (p: { name: string; onPress: () => void }) => {
    seen.rows.set(p.name, p.onPress);
    return null;
  },
}));
vi.mock("../../plan/LineFields", () => ({ LineFields: nothing }));
vi.mock("../../plan/IconGrid", () => ({ IconGrid: nothing }));
vi.mock("../../plan/useOnline", () => ({ writeErrorMessage: () => "Erreur" }));
vi.mock("../../pocket/GroupAvatar", () => ({ GroupAvatar: nothing }));
vi.mock("../../pocket/ResultStrip", () => ({ ResultStrip: nothing }));
vi.mock("../../system/Icon", () => ({ Icon: nothing }));
vi.mock("../../system/FormError", () => ({ FormError: nothing }));
vi.mock("../../system/AmountField", () => ({ AmountField: nothing }));
vi.mock("../../system/SelectField", () => ({ SelectField: nothing }));
vi.mock("../../system/TextField", () => ({ TextField: nothing }));
vi.mock("../../theme", async () => {
  const { themeFor } = await import("../../theme-map");
  return { useTheme: () => themeFor("light") };
});

vi.mock("../../system/IconButton", () => ({
  IconButton: (p: { label: string; onPress: () => void }) => {
    seen.rows.set(p.label, p.onPress);
    return null;
  },
}));
vi.mock("../../system/Chip", () => ({
  Chip: (p: { label: string; onPress: () => void }) => {
    seen.buttons.set(p.label, p.onPress);
    return null;
  },
}));
vi.mock("../../system/Switch", () => ({ Switch: nothing }));

const { AccountsStep } = await import("./AccountsStep");
const { PotsStep } = await import("./PotsStep");
const { LinesStep } = await import("./LinesStep");

const today = "2026-12-10";
function world(change: (d: ReturnType<typeof applyQueue>) => void = () => {}) {
  const data = applyQueue(bootstrapFixture(), emptyQueue());
  change(data);
  const ctx = {
    ...buildPlanContext({ ...data, setupDone: false } as never, today as never),
    rules: data.rules,
    accounts: data.accounts,
  };
  seen.setup = { data, today, current: "2026-12", rules: data.rules, ctx };
  return data;
}
const press = (map: Map<string, () => void>, label: string) =>
  live(() => {
    const on = map.get(label);
    if (!on) throw new Error(`no ${label}`);
    on();
  });

beforeEach(() => {
  seen.rows.clear();
  seen.buttons.clear();
  seen.ask = null;
  seen.sheet = false;
  seen.calls = [];
  seen.haptics = [];
  seen.refused = "";
  seen.said = [];
});

describe("an account", () => {
  const open = async (name: string) => {
    const data = world();
    const tree = await mount(<AccountsStep />);
    const row = [...seen.rows.keys()].find((l) => l.includes(name));
    await press(seen.rows, row ?? name);
    return { tree, id: data.accounts.find((a) => a.name === name)?.id };
  };

  it("goes from its sheet, a loan too, and Annuler brings it back", async () => {
    for (const name of ["Livret A", "Prêt auto"]) {
      seen.calls = [];
      seen.said = [];
      const { tree, id } = await open(name);
      await press(seen.buttons, "Supprimer");
      expect(seen.calls).toEqual([`remove ${id}`]);
      expect(seen.said[0]?.message).toBe("Compte supprimé");
      await live(() => seen.said[0]?.action?.onPress());
      expect(seen.calls).toEqual([`remove ${id}`, `restore ${id}`]);
      await tree.unmount();
    }
  });

  it("refused: why, and no Annuler", async () => {
    seen.refused = "account";
    const { tree } = await open("Livret A");
    await press(seen.buttons, "Supprimer");
    expect(seen.said).toEqual([{ message: "Erreur" }]);
    expect(seen.haptics).toEqual(["reject"]);
    await tree.unmount();
  });

  it("a new one has nothing to remove", async () => {
    world();
    const tree = await mount(<AccountsStep />);
    const chip = [...seen.buttons.keys()][0] ?? "";
    await press(seen.buttons, chip);
    expect(seen.sheet).toBe(true);
    expect(seen.buttons.has("Supprimer")).toBe(false);
    await tree.unmount();
  });
});

describe("a pot", () => {
  it("goes from its sheet, and Annuler brings it back", async () => {
    world();
    const tree = await mount(<PotsStep />);
    await press(seen.rows, "Voyage");
    await press(seen.buttons, "Supprimer");
    expect(seen.calls).toEqual(["potsArchive"]);
    expect(seen.said[0]?.message).toBe("Poche archivée");
    await live(() => seen.said[0]?.action?.onPress());
    expect(seen.calls).toEqual(["potsArchive", "potsUnarchive"]);
    // Its snackbar is the answer: nothing is felt.
    expect(seen.haptics).toEqual([]);
    await tree.unmount();
  });

  it("refused, or its Annuler refused: felt once, as a reject", async () => {
    for (const refused of ["potsArchive", "potsUnarchive"]) {
      world();
      seen.said = [];
      seen.haptics = [];
      seen.refused = refused;
      const tree = await mount(<PotsStep />);
      await press(seen.rows, "Voyage");
      await press(seen.buttons, "Supprimer");
      await live(() => seen.said[0]?.action?.onPress());
      expect(seen.haptics).toEqual(["reject"]);
      expect(seen.said.at(-1)?.message).toBe("Erreur");
      await tree.unmount();
    }
  });

  it("a new one has nothing to remove", async () => {
    world();
    const tree = await mount(<PotsStep />);
    await press(seen.buttons, "Créer une poche");
    expect(seen.sheet).toBe(true);
    expect(seen.buttons.has("Supprimer")).toBe(false);
    await tree.unmount();
  });
});

describe("a line", () => {
  it("without operations goes at once, with Annuler", async () => {
    world((d) => {
      d.transactions = [];
    });
    const tree = await mount(<LinesStep />);
    await press(seen.rows, "Loyer");
    await press(seen.buttons, "Supprimer");
    expect(seen.ask).toBeNull();
    expect(seen.calls).toEqual(["linesDelete"]);
    expect(seen.said[0]?.message).toBe("Ligne supprimée");
    await live(() => seen.said[0]?.action?.onPress());
    expect(seen.calls[1]).toBe("linesCreate");
    await tree.unmount();
  });

  it("with operations asks first", async () => {
    world((d) => {
      const loyer = d.lines.find((l) => l.name === "Loyer");
      const one = d.transactions[0];
      if (!loyer || !one) throw new Error("no Loyer");
      d.transactions = [{ ...one, lineId: loyer.id, deletedAt: null }];
    });
    const tree = await mount(<LinesStep />);
    await press(seen.rows, "Loyer");
    await press(seen.buttons, "Supprimer");
    expect(seen.calls).toEqual([]);
    expect(seen.ask?.body).toContain("Son opération passera hors plan.");
    const ask = seen.ask as { onConfirm: () => void } | null;
    await live(() => ask?.onConfirm());
    expect(seen.calls).toEqual(["linesDelete"]);
    // Asked, so no Annuler as well (patterns § Dialog rules).
    expect(seen.said).toEqual([{ message: "Ligne supprimée" }]);
    expect(seen.haptics).toEqual(["confirm"]);
    await tree.unmount();
  });
});
