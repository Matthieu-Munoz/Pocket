// Setup step 3 shows pots the way Comptes does (setup.md § Step 3; visual
// hierarchy audit A1, S6): Comptes' own rows, each savings account as the
// header with its balance, its pots nested under it, _Non attribué_ last, so
// the list is the check; a sentence only when the pots go over the balance.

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
vi.mock("@/data/api", () => ({ api: {} }));
vi.mock("@/data/sync", () => ({ refresh: async () => {} }));
vi.mock("../frame", async () => {
  const { View } = await import("@/test/native-host");
  return {
    useSetup: () => ({
      data: setup.data,
      today: "2026-12-10",
      current: "2026-12",
      online: true,
    }),
    useSetupNav: () => ({ busy: false, advance: () => {}, errorBox: null }),
    StepLayout: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
    StepButtons: () => null,
  };
});
vi.mock("../../plan/FormSheet", () => ({
  FormSheet: () => null,
  SheetButton: () => null,
}));
vi.mock("../../plan/IconGrid", () => ({ IconGrid: () => null }));
vi.mock("../../plan/useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../../plan/line-form", () => ({ targetMonthOptions: () => [] }));
vi.mock("../../system/Icon", () => ({ Icon: () => null }));
vi.mock("../../plan/FormError", () => ({ FormError: () => null }));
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
    UnassignedRowItem: ({ row }: { row: { balance: string } }) => (
      <Text>{`unassigned:${row.balance}`}</Text>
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
  it("Livret A leads with its balance, its pots nested under it, Non attribué last", () => {
    const all = texts();
    expect(all.slice(0, 6)).toEqual([
      "account:Livret A",
      "pot:Voyage:Modifier la poche",
      "pot:Épargne générale:Modifier la poche",
      "pot:Provision assurance auto:Modifier la poche",
      "unassigned:203,32 €",
      "button:Créer une poche",
    ]);
    // The list is the check: no sentence repeating it.
    expect(all.some((t) => t.includes("non attribués"))).toBe(false);
  });

  it("pots over the balance: the sentence, and no Non attribué row", () => {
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
    expect(all.some((t) => t.startsWith("unassigned:"))).toBe(false);
    expect(all).toContain(
      "Les poches dépassent le solde du Livret A de 296,68 €.",
    );
  });

  it("widens the over sentence's thousands separator, the text keeping U+202F", async () => {
    const { NNBSP, separatorSpacing } = await import("../../pocket/separator");
    const { textStyle } = await import("../../fonts");
    const b = bootstrapFixture();
    b.pots = b.pots.map((p) =>
      p.id === ids.pots.epargneGenerale
        ? {
            ...p,
            startingBalance: p.startingBalance + 150000,
            balance: p.balance + 150000,
          }
        : p,
    );
    setup.data = applyQueue(b, emptyQueue());
    const tree = render(<PotsStep />);
    const sep = tree.nodes.find((n) => n.type === "Text" && n.text === NNBSP);
    if (!sep) throw new Error("no widened separator");
    const sentence = tree.parentOf(sep);
    expect(plain(sentence.text)).toBe(
      "Les poches dépassent le solde du Livret A de 1296,68 €.",
    );
    const size = Number(textStyle("titleSmall").fontSize);
    expect(sep.style.letterSpacing).toBeCloseTo(
      separatorSpacing(
        size,
        Number(textStyle("titleSmall").letterSpacing ?? 0),
      ),
    );
  });

  it("each savings account's row is the header of its pots", () => {
    setup.data = applyQueue(bootstrapFixture(), emptyQueue());
    const tree = render(<PotsStep />);
    const row = tree.text("account:Livret A");
    expect(row.props.header).toBe(true);
  });
});
