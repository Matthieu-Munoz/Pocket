// The transaction editor's rows (audit AT-03, AS-09, AT-13): the system
// `FieldRow` for every row, the system select's menu for Compte, Compte
// pour, Payée avec and Type (chosen by value, never by name), Add's line
// sheet for Ligne (by id), no Ligne row for an unplanned expense (it offers
// the lines under the amount), no _Choisir_ placeholder, and the line's
// remainder as the lock says it: _Coiffeur : il reste 17,60 € sur 25 €_.
import { readFileSync } from "node:fs";
import { formatMoney, type Id, type Transaction } from "@pocket/shared";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bootstrapFixture, ids } from "@/data/test-fixtures";
import type { LocalData } from "@/data/view";
import { live, mount } from "@/test/live-render";
import { render } from "@/test/native-host";

type RowProps = {
  label: string;
  value?: string;
  onPress?: () => void;
  children?: ReactNode;
};
type MenuProps = {
  open: boolean;
  value: string | null;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  onClose: () => void;
};
type SheetProps = {
  selectedId: Id | null;
  sections: { rows: { line: { id: Id; name: string } }[] }[];
  create?: { label: string; onPress: () => void } | null;
  onPick: (chip: { line: { id: Id } } | null) => void;
  onClose: () => void;
};
const seen = vi.hoisted(() => ({
  rows: new Map<string, RowProps>(),
  menus: [] as MenuProps[],
  sheet: null as SheetProps | null,
  more: null as ((open: boolean) => void) | null,
  preview: null as unknown,
  pushed: [] as string[],
  chips: new Map<string, () => void>(),
  fields: new Map<string, { onChangeText: (t: string) => void }>(),
  newLine: null as unknown,
  amount: null as null | { onChangeText: (t: string) => void; value: string },
  buttons: new Map<string, { onPress: () => void; disabled?: boolean }>(),
  run: vi.fn(),
  actions: [] as { label: string; onPress: () => void }[],
}));

vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => ({
    ...m.reactNative,
    TextInput: (p: { onChangeText: (t: string) => void; value: string }) => {
      seen.amount = p;
      return null;
    },
  })),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => m.reanimated),
);
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("../home/store-data", () => ({ useTodayBundle: () => seen.preview }));
vi.mock("../home/writes", () => ({ writes: { run: seen.run } }));
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../system/haptics", () => ({ haptic() {} }));
vi.mock("./back", () => ({ useSearchBack() {} }));
vi.mock("../system/Screen", async () => {
  const { View } = await import("@/test/native-host");
  return { Screen: View, ScreenScrollView: View };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/RingPressable", async () => ({
  RingPressable: (await import("@/test/native-host")).Pressable,
}));
vi.mock("../system/BottomBar", () => ({
  BottomBar: (p: { children: ReactNode }) => p.children,
}));
vi.mock("../system/Button", () => ({
  Button: (p: { label: string; onPress: () => void; disabled?: boolean }) => {
    seen.buttons.set(p.label, p);
    return null;
  },
}));
vi.mock("../system/IconButton", () => ({ IconButton: () => null }));
vi.mock("expo-router", () => ({
  router: {
    push: (href: string) => {
      seen.pushed.push(href);
    },
  },
}));
vi.mock("../system/Chip", () => ({
  Chip: (p: { label: string; onPress: () => void }) => {
    seen.chips.set(p.label, p.onPress);
    return null;
  },
}));
vi.mock("../system/InlineTextField", () => ({
  InlineTextField: (p: {
    label: string;
    onChangeText: (t: string) => void;
  }) => {
    seen.fields.set(p.label, p);
    return null;
  },
}));
vi.mock("../add/NewLineSheet", () => ({
  NewLineSheet: (p: { start: unknown }) => {
    seen.newLine = p.start;
    return null;
  },
}));
vi.mock("../system/OverflowMenu", () => ({
  OverflowMenu: (p: { groups: { label: string; onPress: () => void }[][] }) => {
    seen.actions = p.groups.flat();
    return null;
  },
  BAR_MENU_ANCHOR: {},
}));
vi.mock("../system/ConfirmDialog", () => ({ DiscardDialog: () => null }));
vi.mock("../system/InfoSheet", () => ({ InfoSheet: () => null }));
vi.mock("../system/FormSheet", () => ({ FormSheet: () => null }));
vi.mock("../system/TextField", () => ({ TextField: () => null }));
vi.mock("../add/EmojiSheet", () => ({ EmojiSheet: () => null }));
vi.mock("../objects/AmountEntry", () => ({ AmountEntry: () => null }));
vi.mock("../objects/SheetKeypad", () => ({
  SheetKeypad: () => null,
  useKeypadAmount: () => ({ cents: null, text: "", press() {} }),
}));
vi.mock("./ActivityChoices", () => ({
  LineChoices: () => null,
  lineItems: (lines: unknown[]) => lines,
}));
vi.mock("../plan/PlanEditorParts", () => ({
  MoreOptions: (p: { onOpen: (open: boolean) => void }) => {
    seen.more = p.onOpen;
    return null;
  },
}));
vi.mock("../add/sheets", () => ({
  DateSheet: () => null,
  LinePickerSheet: (p: SheetProps) => {
    seen.sheet = p;
    return null;
  },
}));
vi.mock("../system/SelectMenu", () => ({
  SelectMenu: (p: MenuProps) => {
    seen.menus.push(p);
    return null;
  },
}));
vi.mock("../system/FieldRow", () => ({
  FieldRow: (p: RowProps) => {
    seen.rows.set(p.label, p);
    return <>{p.children}</>;
  },
}));
vi.mock("../pocket/MoneyInText", async () => {
  const { Text } = await import("@/test/native-host");
  return {
    MoneyInText: ({ children }: { children: ReactNode }) => (
      <Text>{children}</Text>
    ),
  };
});

const { potChoices } = await import("../add/pot-payment");
const { accountsFrom } = await import("@/data/accounts-data");
const { TransactionEditor } = await import("./TransactionEditor");

const data = bootstrapFixture() as LocalData;
const find = (test: (t: Transaction) => boolean) => {
  const tx = data.transactions.find(test);
  if (!tx) throw new Error("no transaction");
  return tx;
};
const planned = find(
  (t) => t.type === "expense" && t.lineId === ids.lines.courses,
);
const unplanned = find(
  (t) => t.type === "expense" && t.lineId === null && !t.beforePocket,
);

async function open(tx: Transaction, on: LocalData = data) {
  seen.rows.clear();
  seen.menus = [];
  seen.sheet = null;
  await mount(
    <TransactionEditor
      transaction={tx}
      data={on}
      leave={() => {}}
      onDelete={() => {}}
    />,
  );
}
const row = (label: string) => {
  const r = seen.rows.get(label);
  if (!r) throw new Error(`no row ${label}`);
  return r;
};
const menuOf = async (label: string) => {
  seen.menus = [];
  await live(() => row(label).onPress?.());
  const menu = seen.menus.find((m) => m.open);
  if (!menu) throw new Error(`no menu for ${label}`);
  return menu;
};

afterEach(() => {
  seen.preview = null;
  vi.clearAllMocks();
});

it("a refused paste saves nothing until the amount is edited (KD3)", async () => {
  seen.run.mockReturnValue(new Promise(() => {}));
  await open(planned);
  const type = (text: string) => live(() => seen.amount?.onChangeText(text));
  const save = () => seen.buttons.get("Enregistrer");
  await type("12");
  expect(save()?.disabled).toBeFalsy();
  await type("bonjour");
  expect(seen.amount?.value.replace(/\D/g, "")).toBe("12");
  expect(save()?.disabled).toBe(true);
  await live(() => save()?.onPress());
  expect(seen.run).not.toHaveBeenCalled();
  await type("125");
  expect(save()?.disabled).toBeFalsy();
  await live(() => save()?.onPress());
  expect(seen.run.mock.calls[0]?.[0].action.body.amount).toBe(12500);
});

describe("TransactionEditor's rows", () => {
  it("has no local Field or Pick: the system rows only", () => {
    const source = readFileSync(
      new URL("./TransactionEditor.tsx", import.meta.url),
      "utf8",
    );
    expect(source).not.toMatch(/function (Field|Pick)\b/);
    expect(source).not.toMatch(/<(Field|Pick)\b/);
    expect(source).not.toContain("Choisir");
  });

  it("opens Add's line sheet for Ligne and picks by id", async () => {
    await open(planned);
    expect(row("Ligne").value).toBe("Courses");
    await live(() => row("Ligne").onPress?.());
    const sheet = seen.sheet;
    if (!sheet) throw new Error("no line sheet");
    expect(sheet.selectedId).toBe(ids.lines.courses);
    const other = sheet.sections
      .flatMap((s) => s.rows)
      .find((r) => r.line.id !== ids.lines.courses);
    if (!other) throw new Error("no other line");
    await live(() => sheet.onPick(other));
    expect(row("Ligne").value).toBe(other.line.name);
  });

  it("chooses the account from the select's menu, by value", async () => {
    await open(planned);
    const menu = await menuOf("Compte");
    expect(menu.value).toBe(planned.accountId);
    const other = menu.options.find((o) => o.value !== planned.accountId);
    if (!other) throw new Error("no other account");
    await live(() => menu.onChange(other.value));
    expect(row("Compte").value).toBe(other.label);
  });

  it("chooses Type, Compte pour and Payée avec from menus", async () => {
    await open(planned);
    await live(() => seen.more?.(true));
    const type = await menuOf("Type");
    expect(type.options.map((o) => o.label)).toEqual([
      "Dépense",
      "Remboursement",
      "Revenu",
    ]);
    expect(type.value).toBe("expense");
    const counts = await menuOf("Compte pour");
    expect(counts.value).toBe("2026-12");
    const pot = await menuOf("Payée avec");
    expect(pot.options[0]).toEqual({ value: "", label: "Le compte" });
    expect(pot.value).toBe("");
  });

  it("says what each pot can still pay, in the menu alone (LG-68)", async () => {
    const pots = potChoices(
      accountsFrom(data, true).pots,
      data.pendingTransfers,
      planned.id,
    ).filter((p) => !p.disabled);
    const pot = pots[0];
    if (!pot) throw new Error("no pot with money");
    await open(planned);
    await live(() => seen.more?.(true));
    const menu = await menuOf("Payée avec");
    expect(menu.options.slice(1).map((o) => o.label)).toEqual(
      pots.map(
        (p) =>
          `${p.name}, ${formatMoney(p.available, { centsMode: "always" })}`,
      ),
    );
    await live(() => menu.onChange(pot.id));
    // Chosen, the row names the pot, as before.
    expect(row("Payée avec").value).toBe(pot.name);
  });

  it("goes from the amount to the name with _Suivant_ (SY-85)", async () => {
    await open(planned);
    const name = seen.fields.get("Nom") as unknown as {
      ref: (input: unknown) => void;
      onNext?: () => void;
    };
    const focus = vi.fn();
    name.ref({ focus });
    const amount = seen.amount as unknown as { onSubmitEditing: () => void };
    amount.onSubmitEditing();
    expect(focus).toHaveBeenCalledOnce();
    expect(name.onNext).toBeUndefined();
  });

  it("has no Ligne row for an unplanned expense: the lines sit under the amount", async () => {
    await open(unplanned);
    expect(seen.rows.has("Ligne")).toBe(false);
  });

  it("says the line's remainder as the lock does: _Courses : il reste …_", () => {
    seen.preview = { line: { remaining: 1_760, planned: 2_500 } };
    const tree = render(
      <TransactionEditor
        transaction={planned}
        data={data}
        leave={() => {}}
        onDelete={() => {}}
      />,
    );
    const note = tree.nodes.find(
      (n) => n.type === "Text" && n.text.startsWith("Courses"),
    );
    expect(note?.text).toBe("Courses\u00a0: il reste  sur ");
    if (!note) throw new Error("no note");
    expect(tree.parentOf(tree.text(formatMoney(1_760))).id).toBe(note.id);
    expect(tree.parentOf(tree.text(formatMoney(2_500))).id).toBe(note.id);
  });

  it("a purchase with no date it makes is _fait_, never _il reste 0 €_", () => {
    seen.preview = { line: { remaining: 0, planned: 2_500 } };
    const lines = data.lines.map((l) =>
      l.id === planned.lineId
        ? {
            ...l,
            undated: true,
            frequency: "monthly" as const,
            weekDay: null,
            rollover: false,
          }
        : l,
    );
    const tree = render(
      <TransactionEditor
        transaction={planned}
        data={{ ...data, lines }}
        leave={() => {}}
        onDelete={() => {}}
      />,
    );
    expect(tree.text("Courses\u00a0: fait")).toBeDefined();
  });

  it("the menu refunds the purchase in Add (LG-57)", async () => {
    await open(planned);
    expect(seen.actions.map((a) => a.label)).toEqual([
      "Refaire aujourd’hui",
      "Séparer une partie",
      "Rembourser",
      "Supprimer",
    ]);
    seen.pushed = [];
    await live(() =>
      seen.actions.find((a) => a.label === "Rembourser")?.onPress(),
    );
    expect(seen.pushed).toEqual([`/add?refund=${planned.id}`]);
  });

  it("with no line, the menu changes it; the sheet can make one (LG-60)", async () => {
    await open(unplanned);
    const change = seen.actions.find((a) => a.label === "Changer de ligne");
    await live(() => change?.onPress());
    expect(seen.sheet?.create?.label).toBe("Nouvelle ligne…");
    await live(() => seen.sheet?.create?.onPress());
    expect(seen.newLine).toMatchObject({ name: "", kind: "spending" });
  });

  it("offers the known names that hold what is typed (LG-61)", async () => {
    const known = data.transactions.find(
      (t) => t.type === "expense" && t.name && t.id !== planned.id,
    );
    const withName = known
      ? data
      : {
          ...data,
          transactions: data.transactions.map((t) =>
            t.id === unplanned.id ? { ...t, name: "Carrefour" } : t,
          ),
        };
    const name = known?.name ?? "Carrefour";
    await open(planned, withName);
    seen.chips.clear();
    await live(() => seen.fields.get("Nom")?.onChangeText(name.slice(0, 4)));
    await live(() => seen.chips.get(name)?.());
    expect((seen.fields.get("Nom") as { value?: string }).value).toBe(name);
  });

  it("an archived account and any month stay named, never blank", async () => {
    const archivedAt = "2026-11-01T00:00:00.000Z";
    await open(
      { ...planned, countsFor: "2026-08" as never },
      {
        ...data,
        accounts: data.accounts.map((a) =>
          a.id === planned.accountId ? { ...a, archivedAt } : a,
        ),
      },
    );
    expect(row("Compte").value).toBeTruthy();
    await live(() => seen.more?.(true));
    expect(row("Compte pour").value).toBe("Août, clôturé");
  });
});
