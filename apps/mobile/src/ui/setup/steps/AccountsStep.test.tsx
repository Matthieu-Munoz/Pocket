// Setup step 2's account rows under TalkBack (MP-A3, the emulator walk):
// the name, its meta and its balance read as one stop, then the row's
// _Modifier le solde de …_ button; the amount was a stop of its own.
import { spokenMoney } from "@pocket/shared";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { device, render } from "@/test/native-host";

const setup = vi.hoisted(() => ({ data: null as unknown }));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../../plan/pocket-store", () => ({ localApi: {} }));
vi.mock("../removal", () => ({
  RemoveButton: () => null,
  useRemoval: () => async () => {},
}));
vi.mock("@/data/local-store", () => ({ useLocalStore: () => null }));
vi.mock("../../home/writes", () => ({ writes: {} }));
vi.mock("../frame", async () => {
  const { View } = await import("@/test/native-host");
  return {
    useSetup: () => ({
      data: setup.data,
      today: "2026-12-10",
      current: "2026-12",
    }),
    useSetupNav: () => ({ busy: false, advance: () => {}, errorBox: null }),
    StepLayout: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
    StepButtons: () => null,
  };
});
vi.mock("../../system/FormSheet", () => ({
  FormSheet: () => null,
  SheetButton: () => null,
}));
vi.mock("../../plan/useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../../system/FormError", () => ({ FormError: () => null }));
vi.mock("../../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../../system/Icon", () => ({ Icon: () => null }));
vi.mock("../../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("../../system/Chip", () => ({ Chip: () => null }));
vi.mock("../../system/AmountField", () => ({ AmountField: () => null }));
vi.mock("../../system/SelectField", () => ({ SelectField: () => null }));
vi.mock("../../system/Switch", () => ({ Switch: () => null }));
vi.mock("../../system/TextField", () => ({ TextField: () => null }));
vi.mock("../../theme", async () => {
  const { themeFor } = await import("../../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { AccountsStep } = await import("./AccountsStep");

describe("setup step 2's account rows (MP-A3)", () => {
  it("read as one stop: name, meta, balance", () => {
    const b = bootstrapFixture();
    setup.data = applyQueue(b, emptyQueue());
    const tree = render(<AccountsStep />);
    const account = b.accounts.find((a) => a.kind === "current");
    if (!account) throw new Error("no current account");
    const name = tree.text(account.name);
    // Its nearest accessible ancestor is the row's group.
    let at = tree.parentOf(name);
    while (at.props.accessible !== true) at = tree.parentOf(at);
    const label = at.props.accessibilityLabel as string;
    expect(label.startsWith(`${account.name}, `)).toBe(true);
    expect(label.endsWith(spokenMoney(account.balance))).toBe(true);
    // SY-37: the row opens its sheet, as the pots' and the lines' do.
    expect(at.type).toBe("Pressable");
    expect(at.props.accessibilityRole).toBe("button");
    expect(at.props.onPress).toBeTypeOf("function");
  });
});

const world = () => {
  setup.data = applyQueue(bootstrapFixture(), emptyQueue());
  return render(<AccountsStep />);
};
/** The row's texts under `name`, its meta and amount. */
const rowTexts = (tree: ReturnType<typeof world>, name: string) => {
  let row = tree.parentOf(tree.text(name));
  while (row.props.accessible !== true) row = tree.parentOf(row);
  const inside = (id: number | null): boolean =>
    id !== null &&
    (id === row.id ||
      inside(tree.nodes.find((n) => n.id === id)?.parent ?? null));
  return tree.nodes
    .filter((n) => n.type === "Text" && n.text !== "" && inside(n.parent))
    .map((n) => n.text);
};

describe("setup step 2's list (audit S7, S8)", () => {
  it("puts the loans under their own Prêts heading, after the accounts", () => {
    const tree = world();
    const heading = tree.text("Prêts");
    expect(heading.props.accessibilityRole).toBe("header");
    expect(heading.id).toBeGreaterThan(tree.text("Livret A").id);
    expect(tree.text("Prêt auto").id).toBeGreaterThan(heading.id);
    expect(rowTexts(tree, "Prêt auto")).toContain("Reste à payer");
  });

  it("never repeats the name in the meta", () => {
    const tree = world();
    expect(rowTexts(tree, "Compte courant")[1]).toBe("par défaut");
    expect(rowTexts(tree, "Livret A")[1]).toBe("Compte épargne");
    // Name, then the amount: no meta line.
    expect(rowTexts(tree, "Espèces")).toHaveLength(2);
  });
});

describe("setup step 2's rows at large text (G-32)", () => {
  afterEach(() => {
    device.fontScale = 1;
  });
  const column = (fontScale: number) => {
    device.fontScale = fontScale;
    const tree = world();
    const name = tree.text("Livret A");
    const amount = tree.nodes.find(
      (n) => n.type === "Text" && n.id > name.id && /\d/.test(n.text),
    );
    if (!amount) throw new Error("no amount");
    return {
      name,
      under: tree.commonParent(name, amount).id === tree.parentOf(name).id,
    };
  };

  it("beside the name at 100 %, under it from 130 %, the name never cut", () => {
    expect(column(1).under).toBe(false);
    for (const scale of [Math.fround(1.3), 2]) {
      const { name, under } = column(scale);
      expect(under).toBe(true);
      expect(name.props.numberOfLines).toBeUndefined();
    }
  });
});
