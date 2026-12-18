// `/check-in` on Android, each state (weekly-check-in.md § States; Phase 6
// plan, Task MCI2): loading, the example week (Sunday 13 December 19:05:
// 189,00 €, Courses, the month line, Pharmacie and Boulangerie with their
// chips, Netflix and Prêt étudiant, the balance step), a chip tapped
// (_Rangée dans …_ with _Annuler_), nothing spent / nothing to tidy /
// nothing due, already done (_Fait dimanche à 19:05_, _Fermer_), offline
// (the balance step _Disponible en ligne_), _Solde vérifié_, a month ended
// in the week, and the actions each control sends.
import type { BootstrapResponse, Id, Transaction } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { localWeekReview } from "@/data/checkin";
import { emptyQueue } from "@/data/storage";
import { bootstrapFixture, date, month, tid } from "@/data/test-fixtures";
import { applyQueue, type LocalData } from "@/data/view";
import { render, type Tree } from "@/test/native-host";

vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return m.reactNative;
});
vi.mock("react-native-reanimated", async () => {
  const { View } = await import("@/test/native-host");
  const builder = () => {
    const b: Record<string, unknown> = {};
    for (const k of [
      "springify",
      "damping",
      "stiffness",
      "mass",
      "reduceMotion",
    ])
      b[k] = () => b;
    return b;
  };
  return {
    default: { View },
    FadeOut: builder(),
    LinearTransition: builder(),
    ReduceMotion: { Never: "never" },
  };
});
vi.mock("react-native-svg", async () => {
  const { View } = await import("@/test/native-host");
  const part = () => (p: { children?: ReactNode }) => <View>{p.children}</View>;
  return {
    default: part(),
    Circle: part(),
    Defs: part(),
    Pattern: part(),
    Rect: part(),
  };
});
vi.mock("expo-router", () => ({
  router: {
    push: vi.fn(),
    back: vi.fn(),
    replace: vi.fn(),
    canGoBack: () => true,
  },
}));
vi.mock("../system/Screen", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Screen: (p: {
      titleContent?: ReactNode;
      navIcon?: string;
      onBack?: () => void;
      children: ReactNode;
    }) => (
      <View testID="screen" navIcon={p.navIcon} onBack={p.onBack}>
        {p.titleContent}
        {p.children}
      </View>
    ),
    ScreenScrollView: ({ children }: { children: ReactNode }) => (
      <View>{children}</View>
    ),
  };
});
vi.mock("../system/BottomBar", async () => {
  const { View } = await import("@/test/native-host");
  return {
    BottomBar: ({ children }: { children: ReactNode }) => (
      <View testID="bottom-bar">{children}</View>
    ),
  };
});
vi.mock("../system/Button", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Button: (p: {
      label: string;
      onPress: () => void;
      disabled?: boolean;
      loading?: boolean;
      variant: string;
      testID?: string;
    }) => (
      <Pressable
        testID={p.testID}
        disabled={p.disabled}
        loading={p.loading}
        variant={p.variant}
        onPress={p.onPress}
      >
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../system/Chip", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    Chip: (p: { label: string; onPress: () => void; testID?: string }) => (
      <Pressable testID={p.testID} onPress={p.onPress}>
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../system/AmountField", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    AmountField: (p: {
      label: string;
      disabled?: boolean;
      supportingText?: string | null;
      onChange: (c: number | null) => void;
      testID?: string;
    }) => (
      <View testID={p.testID} disabled={p.disabled} onChange={p.onChange}>
        <Text>{p.label}</Text>
        {p.supportingText ? <Text>{p.supportingText}</Text> : null}
      </View>
    ),
  };
});
vi.mock("../activity/TransactionRow", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    TransactionRow: (p: {
      text: { primary: string; spoken: string; lines: { text: string }[][] };
      onPress: () => void;
    }) => (
      <Pressable
        testID="transaction-row"
        accessibilityLabel={p.text.spoken}
        onPress={p.onPress}
      >
        <Text>{p.text.primary}</Text>
        <Text>{p.text.lines[0]?.[0]?.text}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../pocket/BudgetRows", async () => {
  const { Pressable, Text } = await import("@/test/native-host");
  return {
    LineRow: (p: {
      row: {
        line: { name: string };
        view: { trailing: { text: string }; plan: string };
      };
      onPress: () => void;
    }) => (
      <Pressable testID="line-row" onPress={p.onPress}>
        <Text>{p.row.line.name}</Text>
        <Text>{p.row.view.trailing.text}</Text>
        <Text>{p.row.view.plan}</Text>
      </Pressable>
    ),
    UpcomingRow: (p: {
      row: { line: { name: string } };
      onPress: () => void;
    }) => (
      <Pressable testID="upcoming-row" onPress={p.onPress}>
        <Text>{p.row.line.name}</Text>
      </Pressable>
    ),
    SectionTitle: ({ children }: { children: ReactNode }) => (
      <Text testID="section-title">{children}</Text>
    ),
  };
});
vi.mock("../home/store-data", () => ({
  useStoreData: () => ({ data: phone(), loading: false, error: null }),
}));
vi.mock("../home/writes", () => ({
  writes: {
    assignLine: vi.fn(),
    correctBalance: vi.fn(),
    deleteTransaction: vi.fn(),
    markCheckInDone: vi.fn(),
    undoAssign: vi.fn(),
  },
}));
vi.mock("@/data/today", async () => {
  const { POCKET_TIME_ZONE, todayIn } = await import("@pocket/shared");
  return {
    deviceToday: () => "2026-12-13",
    dayOf: (t: string) => todayIn(POCKET_TIME_ZONE, new Date(t)),
  };
});
vi.mock("../system/snackbar", () => ({ useSnackbar: () => ({ show() {} }) }));
vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
vi.mock("../add/sheets", () => ({ LinePickerSheet: () => null }));
vi.mock("../pocket/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../pocket/MoneyText", async () => {
  const actual = await vi.importActual<typeof import("../pocket/MoneyText")>(
    "../pocket/MoneyText",
  );
  const { Text } = await import("@/test/native-host");
  const { formatMoney } = await import("@pocket/shared");
  return {
    widenSeparators: actual.widenSeparators,
    MoneyText: (p: { cents: number }) => (
      <Text testID="money">
        {actual.widenSeparators(
          formatMoney(p.cents, { centsMode: "always" }),
          {},
        )}
      </Text>
    ),
  };
});

const { CheckInPage, CheckInScreen } = await import("./CheckInScreen");
const { balanceStep, checkInView, unplannedRow } = await import(
  "./checkin-model"
);

const SUNDAY = date("2026-12-13");
const DEC = month("2026-12");

const plain = (s: string) => s.replace(/[  ]/g, " ");
// A widened amount's separator is a span of its own: _1 395,16 €_ is the
// Text _1395,16 €_ around it.
const joined = (s: string) => plain(s).replace(/(\d) (?=\d{3}\b)/g, "$1");
const texts = (tree: Tree) => tree.nodes.map((n) => joined(n.text));
const hasText = (tree: Tree, text: string) =>
  texts(tree).includes(joined(text));
const byId = (tree: Tree, id: string) =>
  tree.nodes.filter((n) => n.props.testID === id);
const press = (node: { props: Record<string, unknown> } | undefined) => {
  if (!node) throw new Error("no node");
  (node.props.onPress as () => void)();
};

function expense(n: number, fields: Partial<Transaction>): Transaction {
  const at = `${fields.date}T17:00:00.000Z`;
  return {
    id: tid(`e${n}`),
    createdAt: at,
    updatedAt: at,
    type: "expense",
    amount: 0,
    date: SUNDAY,
    accountId: X.accounts.compteCourant,
    countsFor: DEC,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: null,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
    ...fields,
  };
}

/** The example week on the phone (weekly-check-in.md § The example). */
function phone(change?: (b: BootstrapResponse) => void): LocalData {
  const b = bootstrapFixture();
  b.today = SUNDAY;
  b.transactions = [
    ...b.transactions,
    expense(1, {
      amount: 1250,
      date: date("2026-12-11"),
      accountId: X.accounts.carteTitresRestaurant,
      lineId: X.lines.courses,
    }),
    expense(2, {
      amount: 420,
      date: date("2026-12-12"),
      accountId: X.accounts.especes,
      name: "Boulangerie",
      emoji: "🥖",
    }),
    expense(3, {
      amount: 7120,
      date: date("2026-12-11"),
      lineId: X.lines.electricite,
      source: "due",
      occurrenceMonth: DEC,
    }),
    expense(4, {
      amount: 1599,
      date: date("2026-12-12"),
      lineId: X.lines.telephone,
      source: "due",
      occurrenceMonth: DEC,
    }),
  ];
  b.accounts = b.accounts.map((a) =>
    a.id === X.accounts.compteCourant ? { ...a, balance: 139516 } : a,
  );
  change?.(b);
  return applyQueue(b, emptyQueue());
}

const handlers = () => ({
  leave: vi.fn(),
  finish: vi.fn(),
  openClose: vi.fn(),
  openLine: vi.fn(),
  openEditor: vi.fn(),
  openTransaction: vi.fn(),
  assign: vi.fn(),
  other: vi.fn(),
  undo: vi.fn(),
  typed: vi.fn(),
  correct: vi.fn(),
  same: vi.fn(),
});

type Options = {
  data?: LocalData;
  spent?: number;
  noUnplanned?: boolean;
  noneDue?: boolean;
  doneAt?: string | null;
  assigned?: Record<Id, { lineName: string; canUndo: boolean }>;
  checked?: boolean;
  typed?: number | null;
};

function page(o: Options = {}) {
  const data = o.data ?? phone();
  const base = localWeekReview(data, SUNDAY);
  if (!base) throw new Error("no review");
  const review = {
    ...base,
    spent: o.spent ?? base.spent,
    unplanned: o.noUnplanned ? [] : base.unplanned,
    dueNextWeek: o.noneDue ? [] : base.dueNextWeek,
    doneAt: o.doneAt ?? null,
  };
  const on = handlers();
  const tree = render(
    <CheckInPage
      view={checkInView(review, data, SUNDAY)}
      rows={review.unplanned.map((tx) => unplannedRow(tx, data, SUNDAY))}
      assigned={o.assigned ?? {}}
      groups={data.groups}
      balance={balanceStep(review, data)}
      balanceState={{
        typed: o.typed ?? null,
        saving: null,
        checked: o.checked ?? false,
      }}
      finishing={false}
      reduced={false}
      on={on}
    />,
  );
  return { tree, on, review, data };
}

describe("the example week", () => {
  const { tree } = page();

  it("the bar: _Le point de la semaine_ over _Semaine du 7 déc._, closed with ✕", () => {
    expect(hasText(tree, "Le point de la semaine")).toBe(true);
    expect(hasText(tree, "Semaine du 7 déc.")).toBe(true);
    expect(byId(tree, "screen")[0]?.props.navIcon).toBe("close");
    expect(byId(tree, "checkin-done")).toHaveLength(0);
  });

  it("the four sections, in order", () => {
    expect(byId(tree, "section-title").map((n) => plain(n.text))).toEqual([
      "Cette semaine",
      "Hors plan à ranger",
      "La semaine prochaine",
      "Solde du compte courant",
    ]);
  });

  it("Cette semaine: 189,00 €, Courses 34,50 € sur 35 €, the month line", () => {
    expect(hasText(tree, "189,00 €")).toBe(true);
    expect(hasText(tree, "dépensés du lundi 7 au dimanche 13 décembre")).toBe(
      true,
    );
    expect(byId(tree, "checkin-total")[0]?.props.accessibilityLabel).toBe(
      "Cette semaine, 189 euros dépensés, du lundi 7 au dimanche 13 décembre.",
    );
    expect(hasText(tree, "Courses")).toBe(true);
    expect(hasText(tree, "34,50 €")).toBe(true);
    expect(hasText(tree, "sur 35 €")).toBe(true);
    expect(hasText(tree, "Reste à dépenser en décembre")).toBe(true);
    expect(hasText(tree, "500,45 €")).toBe(true);
    expect(hasText(tree, "21,75 € par jour jusqu’au 4 janvier")).toBe(true);
    // TalkBack reads the figure in words (10-accessibility § Money), as the
    // other rows do, not the formatted amount.
    expect(
      plain(String(byId(tree, "checkin-month")[0]?.props.accessibilityLabel)),
    ).toBe(
      "Reste à dépenser en décembre, 500 euros 45. 21 euros 75 par jour jusqu’au 4 janvier.",
    );
  });

  it("Hors plan à ranger: the hint, Pharmacie and Boulangerie, each with two chips and _Autre…_", () => {
    expect(hasText(tree, "Donne-leur une ligne si tu veux.")).toBe(true);
    const rows = byId(tree, "transaction-row");
    expect(
      rows.map((r) => tree.nodes.find((n) => n.parent === r.id)?.text),
    ).toEqual(["Pharmacie", "Boulangerie"]);
    expect(hasText(tree, "Mercredi 9 décembre")).toBe(true);
    expect(hasText(tree, "Samedi 12 décembre, Espèces")).toBe(true);
    expect(byId(tree, "checkin-chip")).toHaveLength(4);
    expect(byId(tree, "checkin-other")).toHaveLength(2);
    expect(hasText(tree, "Autre…")).toBe(true);
  });

  it("La semaine prochaine: Netflix and Prêt étudiant", () => {
    const names = byId(tree, "upcoming-row").map(
      (r) => tree.nodes.find((n) => n.parent === r.id)?.text,
    );
    expect(names.sort()).toEqual(["Netflix", "Prêt étudiant"]);
  });

  it("the balance step: Solde dans Pocket 1 395,16 €, the field, _C’est le bon_ and _Corriger_ (nothing typed: disabled)", () => {
    expect(hasText(tree, "Solde dans Pocket")).toBe(true);
    expect(hasText(tree, "1 395,16 €")).toBe(true);
    expect(
      tree.nodes.find(
        (n) =>
          typeof n.props.accessibilityLabel === "string" &&
          n.props.accessibilityLabel.startsWith("Solde dans Pocket"),
      )?.props.accessibilityLabel,
    ).toBe("Solde dans Pocket, 1395 euros 16");
    expect(hasText(tree, "Solde affiché par ta banque")).toBe(true);
    expect(hasText(tree, "C’est le bon")).toBe(true);
    expect(byId(tree, "checkin-same")[0]?.props.disabled).toBe(false);
    expect(byId(tree, "checkin-correct")[0]?.props.disabled).toBe(true);
  });

  it("_Terminer_, the primary button", () => {
    const finish = byId(tree, "checkin-finish")[0];
    expect(finish?.props.variant).toBe("primary");
    expect(
      plain(tree.nodes.find((n) => n.parent === finish?.id)?.text ?? ""),
    ).toBe("Terminer");
  });

  it("the late change on novembre is a note", () => {
    expect(
      hasText(
        tree,
        "Novembre modifié après clôture : −12 € reportés sur décembre.",
      ),
    ).toBe(true);
  });
});

describe("the actions", () => {
  it("a chip assigns its line to that expense; _Autre…_ opens the picker for it", () => {
    const { tree, on, review } = page();
    const [pharmacie] = review.unplanned;
    press(byId(tree, "checkin-chip")[0]);
    expect(on.assign).toHaveBeenCalledWith(
      pharmacie,
      expect.objectContaining({ kind: "spending" }),
    );
    press(byId(tree, "checkin-other")[1]);
    expect(on.other).toHaveBeenCalledWith(review.unplanned[1]);
  });

  it("a row opens its transaction; a weekly line its activity; an upcoming row its editor", () => {
    const { tree, on, review } = page();
    press(byId(tree, "transaction-row")[0]);
    expect(on.openTransaction).toHaveBeenCalledWith(review.unplanned[0]?.id);
    press(byId(tree, "line-row")[0]);
    expect(on.openLine).toHaveBeenCalledWith(X.lines.courses);
    press(byId(tree, "upcoming-row")[0]);
    expect(on.openEditor).toHaveBeenCalled();
  });

  it("_Terminer_ and ✕", () => {
    const { tree, on } = page();
    press(byId(tree, "checkin-finish")[0]);
    expect(on.finish).toHaveBeenCalled();
    const screen = byId(tree, "screen")[0];
    if (!screen) throw new Error("no screen");
    (screen.props.onBack as () => void)();
    expect(on.leave).toHaveBeenCalled();
    expect(on.finish).toHaveBeenCalledTimes(1);
  });

  it("_C’est le bon_; a typed balance shows the adjustment and enables _Corriger_", () => {
    const { tree, on } = page({ typed: 138276 });
    expect(hasText(tree, "Ajustement de −12,40 €")).toBe(true);
    const correct = byId(tree, "checkin-correct")[0];
    expect(correct?.props.disabled).toBe(false);
    press(correct);
    expect(on.correct).toHaveBeenCalled();
    press(byId(tree, "checkin-same")[0]);
    expect(on.same).toHaveBeenCalled();
  });
});

describe("the states", () => {
  it("a chip tapped: _Rangée dans Courses_ with _Annuler_ in place of the chips", () => {
    const { review } = page();
    const id = review.unplanned[0]?.id as Id;
    const { tree, on } = page({
      assigned: { [id]: { lineName: "Courses", canUndo: true } },
    });
    expect(hasText(tree, "Rangée dans Courses")).toBe(true);
    expect(byId(tree, "checkin-chip")).toHaveLength(2);
    press(byId(tree, "checkin-undo")[0]);
    expect(on.undo).toHaveBeenCalledWith(id);
  });

  it("nothing spent: _Rien dépensé cette semaine._ in place of the total", () => {
    const { tree } = page({ spent: 0 });
    expect(hasText(tree, "Rien dépensé cette semaine.")).toBe(true);
    expect(byId(tree, "checkin-total")).toHaveLength(0);
  });

  it("no hors plan: _Rien à ranger cette semaine._", () => {
    const { tree } = page({ noUnplanned: true });
    expect(hasText(tree, "Rien à ranger cette semaine.")).toBe(true);
    expect(hasText(tree, "Donne-leur une ligne si tu veux.")).toBe(false);
    expect(byId(tree, "transaction-row")).toHaveLength(0);
  });

  it("nothing due next week: _Rien de prévu la semaine prochaine._", () => {
    const { tree } = page({ noneDue: true });
    expect(hasText(tree, "Rien de prévu la semaine prochaine.")).toBe(true);
  });

  it("already done: _Fait dimanche à 19:05_ under the title, _Fermer_", () => {
    const { tree, on } = page({ doneAt: "2026-12-13T18:05:00.000Z" });
    expect(hasText(tree, "Fait dimanche à 19:05")).toBe(true);
    const button = byId(tree, "checkin-finish")[0];
    expect(tree.nodes.find((n) => n.parent === button?.id)?.text).toBe(
      "Fermer",
    );
    press(button);
    expect(on.finish).toHaveBeenCalled();
  });

  it("the balance step is a command on the phone: never _Disponible en ligne_ (local-first)", () => {
    const { tree } = page();
    expect(hasText(tree, "Disponible en ligne")).toBe(false);
    expect(byId(tree, "checkin-bank-balance")[0]?.props.disabled).toBe(false);
    expect(byId(tree, "checkin-same")[0]?.props.disabled).toBe(false);
    expect(byId(tree, "checkin-chip")).toHaveLength(4);
  });

  it("checked: the section collapses to _Solde vérifié_", () => {
    const { tree } = page({ checked: true });
    expect(hasText(tree, "Solde vérifié")).toBe(true);
    expect(byId(tree, "checkin-balance")).toHaveLength(0);
  });

  it("no weekly lines: the total stays, no line rows", () => {
    const data = phone((b) => {
      b.lines = b.lines.map((l) =>
        l.id === X.lines.courses ? { ...l, frequency: "monthly" } : l,
      );
    });
    const { tree } = page({ data });
    expect(byId(tree, "line-row")).toHaveLength(0);
    expect(byId(tree, "checkin-total")).toHaveLength(1);
  });
});

it("allows retry after failure and confirms and leaves only once for a rapid double tap", async () => {
  const { router } = await import("expo-router");
  const { writes } = await import("../home/writes");
  const { haptic } = await import("../system/haptics");
  const write = vi.mocked(writes.markCheckInDone);
  write
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ queuedOffline: true });
  const finish = byId(
    render(<CheckInScreen week={SUNDAY} />),
    "checkin-finish",
  )[0];
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    press(finish);
    press(finish);
    await Promise.resolve();
    expect(write).toHaveBeenCalledTimes(1);
    expect(haptic).not.toHaveBeenCalled();
    expect(router.back).not.toHaveBeenCalled();
    press(finish);
    await Promise.resolve();
    expect(write).toHaveBeenCalledTimes(2);
    expect(haptic).toHaveBeenCalledExactlyOnceWith("confirm");
    expect(router.back).toHaveBeenCalledTimes(1);
  } finally {
    log.mockRestore();
  }
});
