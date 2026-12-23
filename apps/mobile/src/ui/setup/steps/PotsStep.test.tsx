// Setup step 3 nests pockets under their savings account. The last row
// shows _Sans poche_ or the excess when their total exceeds the balance.

import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, ids } from "@/data/test-fixtures";
import { applyQueue } from "@/data/view";
import { render } from "@/test/native-host";

const setup = vi.hoisted(() => ({ data: null as unknown }));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("../../plan/pocket-store", () => ({ localApi: {} }));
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
vi.mock("../removal", () => ({
  RemoveButton: () => null,
  useRemoval: () => async () => {},
}));
vi.mock("../../plan/IconGrid", () => ({ IconGrid: () => null }));
vi.mock("../../plan/useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../../plan/line-form", () => ({ targetMonthOptions: () => [] }));
vi.mock("../../system/Icon", () => ({ Icon: () => null }));
vi.mock("../../system/FormError", () => ({ FormError: () => null }));
vi.mock("../../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../../system/AmountField", () => ({ AmountField: () => null }));
vi.mock("../../system/SelectField", () => ({ SelectField: () => null }));
vi.mock("../../system/TextField", () => ({ TextField: () => null }));
vi.mock("../../system/Button", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    Button: ({ label }: { label: string }) => <Text>{`button:${label}`}</Text>,
  };
});
vi.mock("../../theme", async () => {
  const { themeFor } = await import("../../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../../accounts/parts", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    AccountRowItem: ({
      item,
      header,
    }: {
      item: { view: { name: string } };
      header?: boolean;
    }) => <Text header={header}>{`account:${item.view.name}`}</Text>,
    PotRowItem: ({
      item,
      hint,
    }: {
      item: { view: { name: string } };
      hint?: string;
    }) => <Text>{`pot:${item.view.name}:${hint}`}</Text>,
    UnassignedRowItem: ({
      row,
      live,
    }: {
      row: { label: string; balance: string | null };
      live?: boolean;
    }) => (
      <Text>{`unassigned:${row.label}${row.balance ? `:${row.balance}` : ""}${live ? ":live" : ""}`}</Text>
    ),
  };
});

const { PotsStep } = await import("./PotsStep");

/** French typography's spaces as plain ones. */
const plain = (s: string) => s.replace(/[  ]/g, " ");

function texts(change?: (b: ReturnType<typeof bootstrapFixture>) => void) {
  const b = bootstrapFixture();
  change?.(b);
  setup.data = applyQueue(b, emptyQueue());
  return render(<PotsStep />)
    .nodes.filter((n) => n.type === "Text")
    .map((n) => plain(n.text));
}

describe("setup step 3 (setup.md § Step 3)", () => {
  it("Livret A leads with its balance, its pots nested under it, Sans poche last", () => {
    const all = texts();
    expect(all.slice(0, 6)).toEqual([
      "account:Livret A",
      "pot:Voyage:Modifier la poche",
      "pot:Épargne générale:Modifier la poche",
      "pot:Provision assurance auto:Modifier la poche",
      "unassigned:Sans poche:203,32 €",
      "button:Créer une poche",
    ]);
    // The list is the check: no sentence repeating it.
    expect(all.some((t) => t.includes("sans poche"))).toBe(false);
  });

  // Audit item 14 (decided 15 December): the list closes with the sentence
  // in place of a negative Sans poche. The sentence appears only once.
  it("pots over the balance: the list closes with the sentence, said once", () => {
    const all = texts((b) => {
      b.pots = b.pots.map((p) =>
        p.id === ids.pots.epargneGenerale
          ? {
              ...p,
              startingBalance: p.startingBalance + 50000,
              balance: p.balance + 50000,
            }
          : p,
      );
    });
    expect(all.slice(0, 5)).toEqual([
      "account:Livret A",
      "pot:Voyage:Modifier la poche",
      "pot:Épargne générale:Modifier la poche",
      "pot:Provision assurance auto:Modifier la poche",
      // A live region (MP-P4): a pot typed over the balance says so at once.
      "unassigned:Les poches dépassent le solde de 296,68 €.:live",
    ]);
    expect(all.filter((t) => t.includes("dépassent"))).toHaveLength(1);
  });

  it("each savings account's row is the header of its pots", () => {
    setup.data = applyQueue(bootstrapFixture(), emptyQueue());
    const tree = render(<PotsStep />);
    const row = tree.text("account:Livret A");
    expect(row.props.header).toBe(true);
  });
});
