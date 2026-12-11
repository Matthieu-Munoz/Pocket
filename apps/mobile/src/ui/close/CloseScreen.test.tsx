// `/close/[month]` on Android, each state (month-close.md § States; Phase 5
// plan, Task MC3): loading, not found, month not over, an earlier month open,
// the read-only summary (late change first, where the leftover went, the
// lines), the steps of an open month (the step indicator, step 1's due items
// with the remaining note), step 3's leftover (positive, zero, a previous
// close's done transfer, the choice error, offline) and the bottom button
// (_Continuer_, _Clôturer novembre_, disabled offline with _Disponible en
// ligne_). On the example world, today 10 December 2026.
import { closePreview, type Id, type MonthKey } from "@pocket/shared";
import { motion, type } from "@pocket/tokens";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { monthInputFor } from "@/data/month-input";
import { bootstrapFixture, date, ids, month } from "@/data/test-fixtures";
import type { LocalData } from "@/data/view";
import { render, type Tree } from "@/test/native-host";

const local = vi.hoisted(() => ({
  online: true,
  show: vi.fn<(r: { message: string }) => void>(),
  sync: { state: "idle", queued: 0, failed: 0 } as {
    state: string;
    queued: number;
    failed: number;
    storageTrouble?: boolean;
  },
}));

vi.mock("react-native", async () => {
  const m = await import("@/test/native-host");
  return {
    ...m.reactNative,
    ActivityIndicator: () => m.View({ testID: "loading-indicator" }),
    BackHandler: { addEventListener: () => ({ remove() {} }) },
  };
});
vi.mock("react-native-reanimated", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    default: { View, Text },
    ReduceMotion: { Never: "never" },
    useSharedValue: (value: unknown) => ({ value }),
    withSpring: (value: unknown) => value,
  };
});
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
// The over tag's module draws its hatch with SVG (round 2, item 7).
vi.mock("react-native-svg", async () => {
  const { View } = await import("@/test/native-host");
  const part = () => (p: { children?: ReactNode }) => <View>{p.children}</View>;
  return {
    default: part(),
    Defs: part(),
    Pattern: part(),
    Rect: part(),
  };
});
// Compose's dialog as host nodes: its slots in order, each text button a
// Pressable whose `onPress` is the button's `onClick`.
vi.mock("@expo/ui/jetpack-compose", async () => {
  const { View, Text, Pressable } = await import("@/test/native-host");
  const slot =
    (name: string) =>
    ({ children }: { children: ReactNode }) => (
      <View testID={`dialog-${name}`}>{children}</View>
    );
  const AlertDialog = Object.assign(
    (p: { onDismissRequest: () => void; children: ReactNode }) => (
      <View testID="alert-dialog" onDismissRequest={p.onDismissRequest}>
        {p.children}
      </View>
    ),
    {
      Title: slot("title"),
      Text: slot("text"),
      ConfirmButton: slot("confirm"),
      DismissButton: slot("dismiss"),
    },
  );
  return {
    AlertDialog,
    Text: ({ children }: { children: ReactNode }) => <Text>{children}</Text>,
    TextButton: (p: { onClick: () => void; children: ReactNode }) => (
      <Pressable onPress={p.onClick}>{p.children}</Pressable>
    ),
  };
});
vi.mock("expo-router", () => ({
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    navigate: vi.fn(),
    canGoBack: () => true,
  },
  useFocusEffect: () => {},
}));
vi.mock("@/data/accounts", () => ({ useAccounts: () => ({ pots: [] }) }));
vi.mock("@/data/local", () => ({
  useLocalData: () => ({ data: null, loading: true, error: null }),
}));
vi.mock("@/data/mutations", () => ({
  closeMonth: vi.fn(),
  reopenMonth: vi.fn(),
  retryFailed: vi.fn(() => Promise.resolve()),
  retryStorage: vi.fn(() => Promise.resolve()),
  skipDue: vi.fn(),
  undoSkip: vi.fn(),
  validateDue: vi.fn(),
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("@/data/sync", () => ({
  useSyncStatus: () => local.sync,
  syncNow: vi.fn(() => Promise.resolve()),
  retrySync: vi.fn(() => Promise.resolve()),
}));
vi.mock("../plan/useOnline", () => ({ useOnline: () => local.online }));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: local.show }),
}));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => false,
}));
// The menu's items as Pressables (open or not: the test presses them).
vi.mock("../plan/OverflowMenu", async () => {
  const { View, Text, Pressable } = await import("@/test/native-host");
  return {
    BAR_MENU_ANCHOR: {},
    OverflowMenu: (p: {
      groups: { label: string; onPress: () => void }[][];
    }) => (
      <View testID="overflow-menu">
        {p.groups.flat().map((item) => (
          <Pressable key={item.label} testID="menu-item" onPress={item.onPress}>
            <Text>{item.label}</Text>
          </Pressable>
        ))}
      </View>
    ),
  };
});
vi.mock("../system/PocketHost", async () => {
  const { View } = await import("@/test/native-host");
  return {
    PocketHost: ({ children }: { children: ReactNode }) => (
      <View testID="pocket-host">{children}</View>
    ),
  };
});
vi.mock("../home/HomeSheets", () => ({ ValidateSheet: () => null }));
vi.mock("../system/Icon", async () => {
  const { View } = await import("@/test/native-host");
  return {
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});
vi.mock("../system/IconButton", async () => {
  const { View } = await import("@/test/native-host");
  return {
    IconButton: ({ label }: { label: string }) => (
      <View testID="icon-button" accessibilityLabel={label} />
    ),
  };
});
vi.mock("../plan/GroupAvatar", () => ({ GroupAvatar: () => null }));
vi.mock("../home/HomeRows", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    UpcomingRow: ({ row }: { row: { line: { name: string } } }) => (
      <View testID="upcoming-row">
        <Text>{row.line.name}</Text>
      </View>
    ),
  };
});
vi.mock("../plan/FormError", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    FormError: ({ message }: { message: string | null }) =>
      message ? (
        <View testID="form-error">
          <Text>{message}</Text>
        </View>
      ) : null,
  };
});
vi.mock("../system/RadioGroup", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    RadioGroup: (p: {
      legend: string;
      value: string | null;
      errorText: string | null;
      variant?: string;
      options: {
        value: string;
        label: string;
        description: string;
        disabled?: boolean;
        content?: ReactNode;
      }[];
    }) => (
      <View
        testID="radio-group"
        accessibilityLabel={p.legend}
        value={p.value}
        variant={p.variant}
      >
        {p.options.map((o) => (
          <View key={o.value} testID={`radio-${o.value}`} disabled={o.disabled}>
            <Text>{o.label}</Text>
            <Text>{o.description}</Text>
            {/* A card's content shows inside it once chosen. */}
            {p.value === o.value ? o.content : null}
          </View>
        ))}
        {p.errorText ? <Text testID="radio-error">{p.errorText}</Text> : null}
      </View>
    ),
  };
});
vi.mock("../system/SelectField", async () => {
  const { View } = await import("@/test/native-host");
  return {
    SelectField: (p: { value: string | null }) => (
      <View testID="pot-select" value={p.value} />
    ),
  };
});
vi.mock("../system/Screen", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    Screen: (p: {
      title?: string;
      titleContent?: ReactNode;
      actions?: ReactNode;
      navIcon?: string;
      children: ReactNode;
    }) => (
      <View testID="screen" navIcon={p.navIcon ?? "back"}>
        {p.title ? <Text testID="screen-title">{p.title}</Text> : null}
        {p.titleContent}
        {p.actions}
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
      testID?: string;
    }) => (
      <Pressable testID={p.testID} disabled={p.disabled} onPress={p.onPress}>
        <Text>{p.label}</Text>
      </Pressable>
    ),
  };
});
vi.mock("../pocket/EmptyState", async () => {
  const { View, Text } = await import("@/test/native-host");
  return {
    EmptyState: (p: { icon: string; title: string; action?: ReactNode }) => (
      <View testID={`empty-${p.icon}`}>
        <Text>{p.title}</Text>
        {p.action}
      </View>
    ),
  };
});
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { CloseStateView, CloseStepBar, LeftoverStepContent, ReopenDialog } =
  await import("./CloseScreen");
const mutations = await import("@/data/mutations");
const { closeScreenState, leftoverView } = await import("./close-model");
const { themeFor, withOpacity } = await import("../theme-map");

const TODAY = date("2026-12-10");
const NOV = month("2026-11");
const OCT = month("2026-10");

/** French spaces as plain ones, to compare. */
const plain = (s: string) => s.replace(/[  ]/g, " ");
const texts = (tree: Tree) => tree.nodes.map((n) => plain(n.text));
const hasText = (tree: Tree, text: string) => texts(tree).includes(text);
const byId = (tree: Tree, id: string) =>
  tree.nodes.find((n) => n.props.testID === id);

const seed = () => bootstrapFixture() as LocalData;

/** The seed with these months reopened: their carries gone. */
function reopened(...months: MonthKey[]): LocalData {
  const b = seed();
  b.closes = b.closes.map((c) =>
    months.includes(c.month)
      ? { ...c, reopenedAt: "2026-12-09T09:00:00.000Z" }
      : c,
  );
  b.carried = b.carried.filter((c) => !months.includes(c.fromMonth));
  return b;
}

function screen(data: LocalData | null, param: string): Tree {
  const state = closeScreenState(data, param, TODAY);
  return render(<CloseStateView state={state} data={data} param={param} />);
}

describe("the route's states", () => {
  beforeEach(() => {
    local.online = true;
  });

  it("loading: the indicator under _Clôture de novembre_, no action", () => {
    const tree = screen(null, NOV);
    expect(tree.text("Clôture de novembre").props.testID).toBe("screen-title");
    expect(byId(tree, "loading-indicator")).toBeDefined();
    expect(byId(tree, "close-submit")).toBeUndefined();
  });

  it("not a month, or before the first one: not found", () => {
    expect(byId(screen(seed(), "2026-05"), "empty-search_off")).toBeDefined();
    expect(byId(screen(seed(), "novembre"), "empty-search_off")).toBeDefined();
  });

  it("month not over: _Décembre se termine le 4 janvier._, no close action", () => {
    const tree = screen(seed(), "2026-12");
    expect(hasText(tree, "Décembre se termine le 4 janvier.")).toBe(true);
    expect(byId(tree, "close-submit")).toBeUndefined();
  });

  it("an earlier month open: _Clôture d’abord octobre._ with _Clôturer octobre_", () => {
    const tree = screen(reopened(OCT, NOV), NOV);
    expect(hasText(tree, "Clôture d’abord octobre.")).toBe(true);
    expect(byId(tree, "close-first")).toBeDefined();
    expect(hasText(tree, "Clôturer octobre")).toBe(true);
  });

  it("closed: the summary, the late change first, the leftover and where it went, the lines, _Rouvrir_ in the overflow", () => {
    const tree = screen(seed(), NOV);
    expect(hasText(tree, "Novembre")).toBe(true);
    expect(hasText(tree, "Clôturé le 5 déc.")).toBe(true);
    const late = byId(tree, "close-late-change");
    expect(late).toBeDefined();
    expect(hasText(tree, "Modifié après clôture : −12 €")).toBe(true);
    expect(byId(tree, "icon-edit_calendar")).toBeDefined();
    // The late change comes before the leftover.
    const leftover = byId(tree, "close-summary-leftover");
    expect(leftover && late && late.id < leftover.id).toBe(true);
    expect(plain(leftover?.text ?? "")).toBe("126,40 €");
    expect(hasText(tree, "Mis dans la poche Voyage")).toBe(true);
    expect(hasText(tree, "Hors plan")).toBe(true);
    // C1: the screen's one big figure, step 3's block (amount.display), its
    // sentence under it, one focus stop.
    expect(leftover?.style).toMatchObject({
      fontFamily: "PocketNum-SemiBold",
      fontSize: type.amount.display.fontSize,
    });
    const block = tree.parentOf(leftover as never);
    expect(block.props.accessible).toBe(true);
    expect(plain(String(block.props.accessibilityLabel))).toBe(
      "Reste du mois de novembre : 126 euros 40. Mis dans la poche Voyage.",
    );
    // C3: Hors plan reads like the kinds, and the table ends with its
    // equation, which makes the leftover.
    expect(hasText(tree, "rien de prévu")).toBe(true);
    const equation = byId(tree, "close-equation");
    expect(plain(String(equation?.props.accessibilityLabel))).toMatch(
      /^Revenus 2580 euros, moins charges .*, reste du mois 126 euros 40\.$/,
    );
    expect(equation && leftover && leftover.id < equation.id).toBe(true);
    expect(hasText(tree, "30 € reportés sur décembre")).toBe(true);
    expect(byId(tree, "icon-button")?.props.accessibilityLabel).toBe(
      "Plus d’actions pour novembre",
    );
    // Read-only: no step button.
    expect(byId(tree, "close-submit")).toBeUndefined();
    expect(byId(tree, "close-continue")).toBeUndefined();
  });

  it("a line over its plan: Home's `+3,20 €` tag after _prévu 68 €_, the words in ink (round 2, item 7)", () => {
    const tree = screen(seed(), NOV);
    expect(hasText(tree, "+3,20 €")).toBe(true);
    const words = tree.nodes.find(
      (n) => plain(n.text) === "3,20 € de plus que prévu",
    );
    const over = themeFor("light").pocket.over;
    const color = (n: Tree["nodes"][number] | undefined) => n?.style.color;
    expect(color(words)).toBe(over);
    const under = tree.nodes.find(
      (n) => plain(n.text) === "8,70 € de moins que prévu",
    );
    expect(color(under)).toBe(themeFor("light").colors.onSurfaceVariant);
    // Not spoken on its own: the row's label says the difference.
    const row = byId(tree, `close-line-${ids.lines.electricite}`);
    expect(String(row?.props.accessibilityLabel)).toContain("3 euros 20");
    expect(String(row?.props.accessibilityLabel)).not.toContain("+");
  });

  it("a close's transfer ignored: the choice stays and the note says the money stayed on the account (round 2, item 9)", () => {
    const data = seed();
    data.pendingTransfers = data.pendingTransfers.map((p) =>
      p.sourceMonth === NOV && p.kind === "leftoverToPot"
        ? {
            ...p,
            doneAt: null,
            transferTransactionId: null,
            deletedAt: "2026-12-08T10:00:00.000Z",
          }
        : p,
    );
    const tree = screen(data, NOV);
    expect(hasText(tree, "Mis dans la poche Voyage")).toBe(true);
    const note = byId(tree, "close-summary-ignored");
    const said =
      "Mis dans la poche Voyage, virement ignoré : l’argent est resté sur le compte courant.";
    expect(plain(note?.text ?? "")).toBe(said);
    expect(plain(byId(tree, "close-summary-leftover")?.text ?? "")).toBe(
      "126,40 €",
    );
    // Without the ignore: no note.
    expect(byId(screen(seed(), NOV), "close-summary-ignored")).toBeUndefined();
  });

  it("_Modifié après clôture_ opens Activity on _Ajoutée après clôture_ (decision 1)", async () => {
    const tree = screen(seed(), NOV);
    const late = byId(tree, "close-late-change");
    expect(late?.props.accessibilityRole).toBe("button");
    // TalkBack hears where it goes (09-content: _Voir les opérations_,
    // _Ajoutée après clôture_).
    expect(late?.props.accessibilityHint).toBe(
      "Voir les opérations ajoutées après clôture",
    );
    const open = late?.props.onPress as () => void;
    open();
    const { router } = await import("expo-router");
    // Pushed over the summary: Back returns to it (gate 5c).
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/after-close/[month]",
      params: { month: NOV },
    });
    expect(router.navigate).not.toHaveBeenCalledWith("/activity");
  });

  it("the summary's tappable rows draw the pressed state layer like the app's other rows", () => {
    const tree = screen(seed(), NOV);
    const ripple = {
      color: withOpacity(
        themeFor("light").colors.onSurface,
        motion.stateLayer.pressed,
      ),
    };
    const rows = tree.nodes.filter((n) =>
      String(n.props.testID).startsWith("close-line-"),
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row.props.android_ripple).toEqual(ripple);
    expect(byId(tree, "close-unplanned")?.props.android_ripple).toEqual(ripple);
    const all = byId(tree, "close-all-lines");
    expect(all).toBeDefined();
    expect(all?.props.android_ripple).toEqual(ripple);
  });

  it("open: the first step under _Clôture de novembre_, _Étape 1 sur n_, the close icon, _Continuer_", () => {
    const data = reopened(NOV);
    const state = closeScreenState(data, NOV, TODAY);
    if (state.kind !== "open") throw new Error(state.kind);
    const due = state.preview.unresolved.length;
    const tree = screen(data, NOV);
    expect(hasText(tree, "Clôture de novembre")).toBe(true);
    expect(hasText(tree, due > 0 ? "Étape 1 sur 3" : "Étape 1 sur 2")).toBe(
      true,
    );
    expect(
      plain(String(byId(tree, "close-bar-title")?.props.accessibilityLabel)),
    ).toBe(
      due > 0
        ? "Clôture de novembre, Étape 1 sur 3 : Toujours à valider"
        : "Clôture de novembre, Étape 1 sur 2 : Lignes",
    );
    expect(byId(tree, "screen")?.props.navIcon).toBe("close");
    expect(byId(tree, "close-continue")).toBeDefined();
    expect(byId(tree, "close-submit")).toBeUndefined();
  });

  it("the first step shows at once: no entering animation is registered for it (gate 5c's blank step 1)", () => {
    const state = closeScreenState(reopened(NOV), NOV, TODAY);
    if (state.kind !== "open") throw new Error(state.kind);
    const tree = render(
      <CloseStateView state={state} data={reopened(NOV)} param={NOV} />,
    );
    const step = byId(tree, "close-step");
    expect(step).toBeDefined();
    expect(step?.props.entering).toBeUndefined();
  });

  it("step 1 with due items: each with _Pas ce mois-ci_ and _Valider_, one sentence up front and nothing under _Continuer_ (C5)", () => {
    // Novembre reopened with Électricité's validation removed: it's due again.
    const data = reopened(NOV);
    const input = monthInputFor(data, NOV, TODAY);
    if (!input) throw new Error("no input");
    const before = closePreview(input, []).unresolved.length;
    const elec = data.lines.find((l) => l.name === "Électricité");
    if (!elec) throw new Error("no Électricité");
    data.transactions = data.transactions.filter(
      (t) =>
        !(
          t.lineId === elec.id &&
          t.date >= "2026-11-05" &&
          t.date <= "2026-12-04"
        ),
    );
    const state = closeScreenState(data, NOV, TODAY);
    if (state.kind !== "open") throw new Error(state.kind);
    const n = state.preview.unresolved.length;
    expect(n).toBeGreaterThanOrEqual(Math.max(before, 1));
    const tree = render(
      <CloseStateView state={state} data={data} param={NOV} />,
    );
    expect(hasText(tree, "Étape 1 sur 3")).toBe(true);
    expect(hasText(tree, "Toujours à valider")).toBe(true);
    expect(
      hasText(
        tree,
        n === 1
          ? "Pas encore confirmé. Si tu clôtures sans le valider, il compte pour 0 €."
          : "Pas encore confirmés. Si tu clôtures sans les valider, ils comptent pour 0 €.",
      ),
    ).toBe(true);
    expect(
      hasText(tree, "Ces éléments comptent encore au montant prévu."),
    ).toBe(false);
    expect(
      tree.nodes.filter((x) => x.props.testID === "close-due-row"),
    ).toHaveLength(n);
    // The row brings its own 16 dp inset: it bleeds back to the screen edge
    // so its avatar lines up with the step heading.
    const bleeds = tree.nodes.filter(
      (x) => x.props.testID === "close-due-bleed",
    );
    expect(bleeds).toHaveLength(n);
    for (const b of bleeds) expect(b.style.marginHorizontal).toBe(-16);
    expect(hasText(tree, "Électricité")).toBe(true);
    expect(hasText(tree, "Pas ce mois-ci")).toBe(true);
    expect(hasText(tree, "Valider")).toBe(true);
    // C5: no second line under _Continuer_ saying the opposite.
    expect(byId(tree, "close-remaining")).toBeUndefined();
    expect(texts(tree).some((t) => t.includes("restant"))).toBe(false);
  });

  // patterns.md § Month close: ops still queued when the flow opens.
  const linesFirst = (data: LocalData) => {
    const state = closeScreenState(data, NOV, TODAY);
    if (state.kind !== "open") throw new Error(state.kind);
    return { ...state, preview: { ...state.preview, unresolved: [] } };
  };

  it("ops still queued: step 2 shows _2 opérations pas encore envoyées seront comptées à l’envoi._", () => {
    local.sync = { state: "offline", queued: 1, failed: 1 };
    const data = reopened(NOV);
    const tree = render(
      <CloseStateView state={linesFirst(data)} data={data} param={NOV} />,
    );
    expect(hasText(tree, "Lignes")).toBe(true);
    expect(plain(byId(tree, "close-unsent")?.text ?? "")).toBe(
      "2 opérations pas encore envoyées seront comptées à l’envoi.",
    );
    local.sync = { state: "idle", queued: 0, failed: 0 };
  });

  it("queued only: no _Réessayer_ (the queue goes by itself)", () => {
    local.sync = { state: "sending", queued: 2, failed: 0 };
    const data = reopened(NOV);
    const tree = render(
      <CloseStateView state={linesFirst(data)} data={data} param={NOV} />,
    );
    expect(byId(tree, "close-unsent-retry")).toBeUndefined();
    local.sync = { state: "idle", queued: 0, failed: 0 };
  });

  it("a failed op waiting: the note's _Réessayer_ retries it, as the sync sheet does (decision 2)", async () => {
    local.sync = { state: "failed", queued: 0, failed: 1 };
    const data = reopened(NOV);
    const failedId = data.transactions[0]?.id as Id;
    data.delivery = { [failedId]: "failed" };
    const tree = render(
      <CloseStateView state={linesFirst(data)} data={data} param={NOV} />,
    );
    const retry = byId(tree, "close-unsent-retry");
    expect(retry).toBeDefined();
    expect(hasText(tree, "Réessayer")).toBe(true);
    const again = retry?.props.onPress as () => void;
    again();
    await new Promise((r) => setTimeout(r, 0));
    const sync = await import("@/data/sync");
    expect(mutations.retryFailed).toHaveBeenCalledWith(failedId);
    expect(sync.retrySync).toHaveBeenCalled();
    expect(mutations.retryStorage).not.toHaveBeenCalled();
    local.sync = { state: "idle", queued: 0, failed: 0 };
  });

  it("the phone's storage in trouble: _Réessayer_ retries the storage first, as the sync sheet does", async () => {
    local.sync = {
      state: "failed",
      queued: 2,
      failed: 0,
      storageTrouble: true,
    };
    const data = reopened(NOV);
    const order: string[] = [];
    vi.mocked(mutations.retryStorage).mockImplementationOnce(async () => {
      order.push("storage");
    });
    const sync = await import("@/data/sync");
    vi.mocked(sync.retrySync).mockImplementationOnce(async () => {
      order.push("sync");
    });
    const tree = render(
      <CloseStateView state={linesFirst(data)} data={data} param={NOV} />,
    );
    const again = byId(tree, "close-unsent-retry")?.props.onPress as () => void;
    again();
    await new Promise((r) => setTimeout(r, 0));
    expect(order).toEqual(["storage", "sync"]);
    local.sync = { state: "idle", queued: 0, failed: 0 };
  });

  it("nothing queued: no note in step 2", () => {
    local.sync = { state: "idle", queued: 0, failed: 0 };
    const data = reopened(NOV);
    const tree = render(
      <CloseStateView state={linesFirst(data)} data={data} param={NOV} />,
    );
    expect(byId(tree, "close-unsent")).toBeUndefined();
  });
});

describe("step 3: Reste du mois", () => {
  const view = (data: LocalData) => {
    const state = closeScreenState(data, NOV, TODAY);
    if (state.kind !== "open") throw new Error(state.kind);
    return leftoverView(state.preview, {
      pots: data.pots,
      lines: data.lines,
      closes: data.closes,
    });
  };
  const step = (
    v: ReturnType<typeof view>,
    over: Partial<{
      online: boolean;
      choice: "pot" | "carry" | null;
      potId: Id | null;
      potNote: string | null;
      error: string | null;
    }> = {},
  ) =>
    render(
      <LeftoverStepContent
        view={v}
        online={over.online ?? true}
        choice={over.choice ?? null}
        potId={over.potId ?? null}
        potNote={over.potNote ?? null}
        error={over.error ?? null}
        closing={false}
        onChoice={() => {}}
        onPot={() => {}}
      />,
    );

  it("the figure in ink, how it's computed, the choice with nothing chosen", () => {
    const v = { ...view(reopened(NOV)), already: null };
    const tree = step(v);
    const figure = byId(tree, "close-leftover");
    expect(plain(figure?.text ?? "")).toBe(plain(v.text));
    expect(tree.parentOf(figure as never).props.accessibilityLabel).toBe(
      v.spoken,
    );
    expect(hasText(tree, "Reste du mois")).toBe(true);
    expect(hasText(tree, plain(v.explanation))).toBe(true);
    if (v.options.length > 0) {
      expect(byId(tree, "radio-group")?.props.value).toBeNull();
      expect(byId(tree, "radio-group")?.props.accessibilityLabel).toBe(
        v.titleSpoken,
      );
      expect(byId(tree, "pot-select")).toBeUndefined();
    }
    expect(byId(tree, "form-error")).toBeUndefined();
  });

  it("a positive leftover: _Mettre dans une poche_ first, then _Garder pour décembre_; the pot select once a pot is chosen", () => {
    const v = view(reopened(NOV));
    const positive = {
      ...v,
      toChoose: 12640,
      title: "Que faire des 126,40 € ?",
      titleSpoken: "Que faire des 126 euros 40 ?",
      options: [
        {
          value: "pot" as const,
          label: "Mettre dans une poche",
          description: "Un virement à faire du compte courant vers la poche.",
          disabled: false,
          note: null,
        },
        {
          value: "carry" as const,
          label: "Garder pour décembre",
          description: "126,40 € de plus à dépenser en décembre.",
          disabled: false,
          note: null,
        },
      ],
      pots: [{ id: "p" as Id, name: "Voyage" }],
      noPots: false,
    };
    const tree = step(positive, {
      choice: "pot",
      potId: "p" as Id,
      potNote: "Voyage : 1 800,00 € sur 3 000 €",
    });
    const labels = tree.nodes
      .filter((n) => String(n.props.testID).startsWith("radio-"))
      .map((n) => n.props.testID);
    expect(labels).toEqual(["radio-group", "radio-pot", "radio-carry"]);
    // Outlined cards, the pot select inside the chosen one (month-close.md step 3).
    expect(byId(tree, "radio-group")?.props.variant).toBe("card");
    const select = byId(tree, "pot-select");
    const potCard = byId(tree, "radio-pot");
    const carryCard = byId(tree, "radio-carry");
    expect(select?.props.value).toBe("p");
    const inside = (n?: { id: number }) => n?.id ?? -1;
    expect(inside(select) > inside(potCard)).toBe(true);
    expect(inside(select) < inside(carryCard)).toBe(true);
    expect(plain(byId(tree, "leftover-pot-note")?.text ?? "")).toBe(
      "Voyage : 1 800,00 € sur 3 000 €",
    );
  });

  it("no choice made: _Choisis quoi faire du reste_ on the group", () => {
    const v = view(reopened(NOV));
    if (v.options.length === 0) return;
    const tree = step(v, { error: "Choisis quoi faire du reste" });
    expect(byId(tree, "radio-error")?.text).toBe("Choisis quoi faire du reste");
  });

  it("zero: _Rien à reporter._ and no choice", () => {
    const v = view(reopened(NOV));
    const zero = {
      ...v,
      toChoose: 0,
      title: "Rien à reporter.",
      titleSpoken: "Rien à reporter.",
      options: [],
    };
    const tree = step(zero);
    expect(byId(tree, "close-nothing")?.text).toBe("Rien à reporter.");
    expect(byId(tree, "radio-group")).toBeUndefined();
  });

  it("a reclose after a done transfer shows _Déjà mis dans la poche Voyage : 126,40 €_", () => {
    const v = {
      ...view(reopened(NOV)),
      already: "Déjà mis dans la poche Voyage : 126,40 €",
    };
    expect(plain(byId(step(v), "close-already")?.text ?? "")).toBe(
      "Déjà mis dans la poche Voyage : 126,40 €",
    );
  });

  it("offline: _Pas de connexion. La clôture se fera en ligne._ above the figure", () => {
    const tree = step(view(reopened(NOV)), { online: false });
    expect(
      hasText(tree, "Pas de connexion. La clôture se fera en ligne."),
    ).toBe(true);
  });
});

describe("the bottom button", () => {
  const bar = (over: Partial<Parameters<typeof CloseStepBar>[0]>) =>
    render(
      <CloseStepBar
        last={false}
        closeLabel="Clôturer novembre"
        online
        closing={false}
        onContinue={() => {}}
        onClose={() => {}}
        {...over}
      />,
    );

  it("a step before the last: _Continuer_, always enabled, with no line under it (C5)", () => {
    const tree = bar({ online: false });
    expect(byId(tree, "close-continue")?.props.disabled).toBeUndefined();
    expect(byId(tree, "close-remaining")).toBeUndefined();
    expect(byId(tree, "close-online-only")).toBeUndefined();
  });

  it("the last step online: _Clôturer novembre_ enabled, no note", () => {
    const tree = bar({ last: true });
    expect(hasText(tree, "Clôturer novembre")).toBe(true);
    expect(byId(tree, "close-submit")?.props.disabled).toBe(false);
    expect(byId(tree, "close-online-only")).toBeUndefined();
  });

  it("the last step offline: disabled with _Disponible en ligne_", () => {
    const tree = bar({ last: true, online: false });
    expect(byId(tree, "close-submit")?.props.disabled).toBe(true);
    expect(byId(tree, "close-online-only")?.text).toBe("Disponible en ligne");
  });

  it("the last step with ops still unsent: disabled, waiting for them, with their note", () => {
    const unsent =
      "2 opérations pas encore envoyées seront comptées à l’envoi.";
    const tree = bar({ last: true, unsent });
    expect(byId(tree, "close-submit")?.props.disabled).toBe(true);
    expect(byId(tree, "close-unsent")?.text).toBe(unsent);
    expect(byId(tree, "close-online-only")).toBeUndefined();
    // Offline says so first.
    const offline = bar({ last: true, online: false, unsent });
    expect(byId(offline, "close-online-only")?.text).toBe(
      "Disponible en ligne",
    );
  });

  it("a step before the last with ops unsent: _Continuer_ stays enabled", () => {
    const tree = bar({
      unsent: "1 opération pas encore envoyée sera comptée à l’envoi.",
    });
    expect(byId(tree, "close-continue")?.props.disabled).toBeUndefined();
  });
});

describe("the summary's reopen", () => {
  beforeEach(() => {
    local.online = true;
    local.show.mockReset();
    vi.mocked(mutations.reopenMonth).mockReset();
  });

  /** Presses the Pressable around the Text `label`. */
  const press = (tree: Tree, label: string) => {
    const node = tree.parentOf(tree.text(label));
    expect(node.type).toBe("Pressable");
    (node.props.onPress as () => void)();
  };

  it("the overflow holds _Rouvrir_; the dialog doesn't show until asked", () => {
    const tree = screen(seed(), NOV);
    const items = tree.nodes.filter((n) => n.props.testID === "menu-item");
    expect(items).toHaveLength(1);
    expect(hasText(tree, "Rouvrir")).toBe(true);
    expect(byId(tree, "alert-dialog")).toBeUndefined();
    // _Rouvrir_ opens the dialog: no snackbar, nothing sent yet.
    press(tree, "Rouvrir");
    expect(local.show).not.toHaveBeenCalled();
    expect(mutations.reopenMonth).not.toHaveBeenCalled();
  });

  it("a later month closed: _Rouvre d’abord novembre._ in the overflow, said as a snackbar, nothing sent", () => {
    const tree = screen(seed(), OCT);
    press(tree, "Rouvre d’abord novembre.");
    expect(local.show).toHaveBeenCalledWith({
      message: "Rouvre d’abord novembre.",
    });
    expect(mutations.reopenMonth).not.toHaveBeenCalled();
  });

  it("the dialog: _Rouvrir novembre ?_, its body, _Rouvrir_ reopens and _Annuler_ doesn't", () => {
    const onReopen = vi.fn();
    const onCancel = vi.fn();
    const tree = render(
      <ReopenDialog month={NOV} onReopen={onReopen} onCancel={onCancel} />,
    );
    expect(texts(tree)).toContain("Rouvrir novembre ?");
    expect(texts(tree)).toContain(
      "Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé.",
    );
    press(tree, "Rouvrir");
    expect(onReopen).toHaveBeenCalledOnce();
    expect(onCancel).not.toHaveBeenCalled();
    press(tree, "Annuler");
    expect(onCancel).toHaveBeenCalledOnce();
    expect(byId(tree, "alert-dialog")?.props.onDismissRequest).toBe(onCancel);
  });
});
