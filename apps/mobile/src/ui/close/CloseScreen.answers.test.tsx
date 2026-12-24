// Clôture's answers, live (D14; month-close.md § As locked; cloture-point
// lock › Both): each answer writes, shows its snackbar with _Annuler_, and
// the slip goes in (`close.step.continue-or-return-through-the-review`: it
// falls 260 ms, the pocket moves up 350 ms into its place, the next slip
// rises 300 ms); the last one draws the stroke
// (`close.close.cloturer-the-budget-month`). A refused write keeps the slip.
// _Clôturer_ without a choice says why and moves TalkBack to the first pot.
// Reduced motion: everything in place at once. No _Terminer_.
import {
  ApiError,
  CONFLICT_MESSAGES,
  type DueSkipRequest,
  type Id,
} from "@pocket/shared";
import { exampleNovembreTransactions } from "@pocket/shared/fixtures/example-world";
import { motion, space } from "@pocket/tokens";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapFixture, date, month } from "@/data/test-fixtures";
import type { LocalData } from "@/data/view";
import { live, mount } from "@/test/live-render";
import { drawn, focused, spokenOut } from "../objects/testing";

type Props = Record<string, unknown>;
type Snack = {
  message: string;
  action?: { label: string; onPress: () => void };
};
const local = vi.hoisted(() => ({
  reduced: false,
  shows: [] as Snack[],
  /** Every timed move, with its duration and its delay. */
  moves: [] as { to: unknown; duration?: number; delay?: number }[],
  /** The moves' end callbacks, run by `land()`. */
  ends: [] as ((finished: boolean) => void)[],
  felt: [] as string[],
  trials: [] as ({ ms: number; own: boolean } | undefined)[],
  sheet: null as Props | null,
  undo: vi.fn(async () => {}),
}));

vi.mock("react-native", () =>
  import("../objects/testing").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", async () => {
  const m = await (await import("../objects/testing")).reanimated();
  return {
    ...m,
    withTiming: (
      to: unknown,
      cfg?: { duration?: number },
      end?: (finished: boolean) => void,
    ) => {
      local.moves.push({ to, duration: cfg?.duration });
      if (end) local.ends.push(end);
      return to;
    },
    withDelay: (delay: number, to: unknown) => {
      const last = local.moves[local.moves.length - 1];
      if (last) last.delay = delay;
      return to;
    },
  };
});
vi.mock("react-native-worklets", () => ({
  scheduleOnRN: (fn: (...a: unknown[]) => void, ...a: unknown[]) => fn(...a),
}));
vi.mock("react-native-svg", () =>
  import("../objects/testing").then((m) => m.svg),
);
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
vi.mock("@expo/ui/jetpack-compose", () => ({ LoadingIndicator: () => null }));
vi.mock("expo-router", () => ({
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    navigate: vi.fn(),
    canGoBack: () => true,
  },
  useFocusEffect: () => {},
  useIsFocused: () => true,
}));
vi.mock("@/data/local-store", () => ({
  useRelaySync: () => ({
    state: "idle",
    outbox: 0,
    quarantine: 0,
    lastSyncedAt: null,
    error: null,
  }),
  syncLocalNow: vi.fn(() => Promise.resolve()),
}));
vi.mock("../home/store-data", () => ({
  useStoreData: () => ({ data: null, loading: true, error: null }),
  useTodayStore: () => ({ data: null, failed: false }),
}));
vi.mock("../home/writes", () => ({
  writes: {
    closeMonth: vi.fn(async () => ({ pendingTransfer: null })),
    reopenMonth: vi.fn(async () => ({})),
    skipDue: vi.fn(async (body: DueSkipRequest) => ({
      previous: null,
      override: { ...body, amount: 0 },
    })),
    undoSkip: vi.fn(async () => ({})),
    validateDue: vi.fn(async () => ({ transactionId: "tx-paid" })),
    undoValidate: vi.fn(async () => ({})),
    markTransferDone: vi.fn(),
    undoTransferDone: vi.fn(),
    caughtUp: vi.fn(async () => true),
    postpone: vi.fn(async () => ({
      result: { month: "2026-12" },
      undo: local.undo,
    })),
    skipUndated: vi.fn(async () => ({ result: {}, undo: local.undo })),
  },
}));
vi.mock("@/data/today", async (actual) => ({
  ...(await actual<typeof import("@/data/today")>()),
  deviceToday: () => "2026-12-10",
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: (s: Snack) => local.shows.push(s) }),
}));
vi.mock("../system/haptics", () => ({
  haptic: (kind: string) => local.felt.push(kind),
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => local.reduced,
}));
vi.mock("../system/OverflowMenu", () => ({
  BAR_MENU_ANCHOR: {},
  OverflowMenu: () => null,
}));
vi.mock("../system/PocketHost", () => ({
  PocketHost: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/Icon", async () => {
  const { reactNative: RN } = await import("../objects/testing");
  return { Icon: ({ name }: { name: string }) => <RN.View testID={name} /> };
});
vi.mock("../system/IconButton", async () => {
  const { reactNative: RN } = await import("../objects/testing");
  return {
    IconButton: (p: Props) => (
      <RN.Pressable
        testID={p.testID}
        accessibilityLabel={p.label}
        onPress={p.onPress}
        disabled={p.disabled}
      />
    ),
  };
});
// TalkBack's focus lands on what the ref holds: the element's label here.
vi.mock("../system/RingPressable", async () => {
  const { useImperativeHandle } = await import("react");
  const { reactNative: RN } = await import("../objects/testing");
  return {
    RingPressable: ({
      ref,
      ...p
    }: Props & { ref?: import("react").Ref<unknown> }) => {
      useImperativeHandle(ref, () => ({ label: p.accessibilityLabel }));
      return <RN.Pressable {...p} />;
    },
  };
});
vi.mock("../system/Checkbox", async () => {
  const { reactNative: RN } = await import("../objects/testing");
  return {
    Checkbox: (p: {
      accessibilityLabel: string;
      checked: boolean;
      onChange: (on: boolean) => void;
      trailing?: ReactNode;
    }) => (
      <RN.Pressable
        testID="checkbox"
        accessibilityLabel={p.accessibilityLabel}
        checked={p.checked}
        onPress={() => p.onChange(!p.checked)}
      >
        {p.trailing}
      </RN.Pressable>
    ),
  };
});
vi.mock("../system/Button", async () => {
  const { reactNative: RN } = await import("../objects/testing");
  return {
    Button: (p: Props & { label: string }) => (
      <RN.Pressable
        testID={p.testID}
        disabled={p.disabled}
        onPress={p.onPress}
        accessibilityLabel={p.accessibilityLabel ?? p.label}
      >
        <RN.Text>{p.label}</RN.Text>
      </RN.Pressable>
    ),
  };
});
vi.mock("../system/Screen", async () => {
  const { reactNative: RN } = await import("../objects/testing");
  return {
    Screen: (p: { navIcon?: string; children: ReactNode }) => (
      <RN.View testID="screen" navIcon={p.navIcon ?? "back"}>
        {p.children}
      </RN.View>
    ),
    ScreenScrollView: ({ children }: { children: ReactNode }) => children,
  };
});
vi.mock("../objects/Pocket", async () => {
  const { reactNative: RN } = await import("../objects/testing");
  return {
    Pocket: (p: { pages: { key: string; content: ReactNode }[] }) => (
      <RN.View testID="pocket">
        {p.pages.map((x) => (
          <RN.View key={x.key}>{x.content}</RN.View>
        ))}
      </RN.View>
    ),
  };
});
vi.mock("../objects/FilledPocket", () => ({
  FilledPocketArt: (p: { trial?: { ms: number; own: boolean } }) => {
    local.trials.push(p.trial);
    return null;
  },
}));
vi.mock("../objects/Dashes", () => ({ Dashes: () => null }));
vi.mock("./PaidSheet", () => ({
  PaidSheet: (p: Props) => {
    local.sheet = p;
    return null;
  },
}));
vi.mock("./AmountSheet", () => ({
  AmountSheet: (p: Props) => {
    local.sheet = p;
    return null;
  },
}));
vi.mock("../plan/useOnline", () => ({
  writeErrorMessage: (e: unknown) => String(e),
}));
vi.mock("@/ui/system/ConfirmDialog", () => ({ ConfirmDialog: () => null }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { CloseStateView } = await import("./CloseScreen");
const { writes } = await import("../home/writes");
const { router } = await import("expo-router");
const { noteOwnChange, ownChangeNow } = await import("../own-change");
const DROP_MS = motion.budget.slipFall;
const LIFT_MS = motion.budget.slipLift;
const RISE_MS = motion.budget.pending;
const STROKE_MS = motion.budget.pending;
const STROKE_DELAY_MS = motion.duration.potProjection;
const LEVEL_MS = motion.budget.plan;

globalThis.requestAnimationFrame ??= ((cb: () => void) =>
  setTimeout(cb, 0)) as unknown as typeof requestAnimationFrame;
globalThis.cancelAnimationFrame ??= ((id: number) =>
  clearTimeout(id)) as unknown as typeof cancelAnimationFrame;

const NOV = month("2026-11");
const plain = (s: unknown) => String(s ?? "").replace(/[  ]/g, " ");
function words(children: unknown): string {
  if (typeof children === "string" || typeof children === "number")
    return String(children);
  if (Array.isArray(children)) return children.map(words).join("");
  if (children && typeof children === "object" && "props" in children)
    return words((children as { props: Props }).props.children);
  return "";
}

function seed(): LocalData {
  const b = bootstrapFixture() as LocalData;
  b.closes = b.closes.map((c) =>
    c.month === NOV ? { ...c, reopenedAt: "2026-12-09T09:00:00.000Z" } : c,
  );
  b.carried = b.carried.filter((c) => c.fromMonth !== NOV);
  return b;
}
const DATA = seed();
const BILLS = DATA.lines.filter((l) => l.kind === "bill");
const due = (lineId: Id, planned: number) => ({
  lineId,
  kind: "bill",
  month: NOV,
  dueDate: date("2026-11-10"),
  planned,
  actual: null,
  status: "due",
  automatic: false,
  transactionId: null,
});

/** Novembre open, as the store reads it: 126,40 € left. */
function open(unresolved: unknown[] = []) {
  const pot = DATA.pots[0];
  if (!pot) throw new Error("no pot");
  return {
    kind: "open" as const,
    firstMonth: false,
    pots: [
      {
        id: pot.id,
        name: pot.name,
        balance: 167360,
        available: 167360,
        targetAmount: 300000,
      },
    ],
    preview: {
      month: NOV,
      range: { start: date("2026-11-05"), end: date("2026-12-04"), days: 30 },
      income: 258000,
      carriedIn: 0,
      bills: 119168,
      savings: 32917,
      spending: 39070,
      unplanned: 51205,
      unplannedCount: 6,
      leftToSpend: 15640,
      rolloverCarried: 3000,
      leftover: 12640,
      planned: {
        income: 258000,
        bills: 118848,
        savings: 32917,
        spending: 47500,
      },
      lines: [],
      unresolved,
      closeFirst: null,
      alreadySent: null,
      lateChange: 0,
    },
  };
}
/** Novembre once closed into the first pot (the store's answer). */
function closed() {
  const o = open();
  return {
    kind: "closed" as const,
    pots: o.pots,
    close: {
      month: NOV,
      closedAt: "2026-12-10T10:00:00.000Z",
      leftoverChoice: { kind: "pot", potId: o.pots[0]?.id },
      snapshot: { ...o.preview, unresolved: undefined },
      effects: { skippedLineIds: [] },
    },
    transfers: [],
    split: null,
  };
}

async function page(state: unknown, data: LocalData = DATA) {
  let now = state;
  const el = () => (
    <CloseStateView state={now as never} data={data} param={NOV} />
  );
  const root = await mount(el());
  const look = async () => {
    drawn.length = 0;
    await root.rerender(el());
    return [...drawn];
  };
  const byId = async (id: string) =>
    (await look()).findLast((d) => d.props.testID === id)?.props;
  const text = async () =>
    (await look())
      .filter((d) => d.type === "Text")
      .map((d) => plain(words(d.props.children)));
  /** The words on the front slip (drawn after it, before the pocket). */
  const front = async () => {
    const all = await look();
    const from = all.findIndex((d) => d.props.testID === "slip-front");
    if (from < 0) return [];
    const to = all.findIndex((d, i) => i > from && d.props.testID === "pocket");
    return all
      .slice(from, to < 0 ? undefined : to)
      .filter((d) => d.type === "Text")
      .map((d) => plain(words(d.props.children)));
  };
  const press = async (id: string, nth = -1) => {
    const all = (await look()).filter((d) => d.props.testID === id);
    const found = nth < 0 ? all[all.length + nth] : all[nth];
    if (!found) throw new Error(`nothing to press: ${id}`);
    await live(() => (found.props.onPress as () => void)());
    await live(() => new Promise((r) => setTimeout(r, 0)));
  };
  return {
    look,
    byId,
    text,
    front,
    press,
    /** The store moves on: the page reads `next`. */
    becomes: (next: unknown) => {
      now = next;
      return look();
    },
    unmount: () => root.unmount(),
  };
}
/** The slips' place, as Android lays it out. */
async function layout(p: Awaited<ReturnType<typeof page>>, height: number) {
  const place = await p.byId("slips-place");
  if (!place) throw new Error("no place for the slips");
  await live(() =>
    (place.onLayout as (e: unknown) => void)({
      nativeEvent: { layout: { height } },
    }),
  );
}
/** The moves now running reach their end. */
const land = () =>
  live(() => {
    for (const end of local.ends.splice(0)) end(true);
  });
const timed = (ms: number) => local.moves.filter((m) => m.duration === ms);
const snack = () => local.shows[local.shows.length - 1];

beforeEach(() => {
  local.reduced = false;
  local.shows.length = 0;
  local.moves.length = 0;
  local.ends.length = 0;
  local.felt.length = 0;
  local.sheet = null;
  focused.length = 0;
  spokenOut.length = 0;
  vi.clearAllMocks();
});

describe("one bill", () => {
  const bill = BILLS[0];
  if (!bill) throw new Error("no bill");
  const one = () => open([due(bill.id, 6800)]);

  it("_Valider_ pays it; _Annuler_ undoes the payment; the slip falls, the pocket moves up, the leftover rises", async () => {
    const p = await page(one());
    await layout(p, 640);
    await p.press("slip-primary");
    expect(writes.validateDue).toHaveBeenCalledWith(
      expect.objectContaining({ lineId: bill.id, month: NOV, amount: 6800 }),
    );
    expect(snack()?.action?.label).toBe("Annuler");
    expect(local.felt).toEqual(["confirm"]);
    await live(() => snack()?.action?.onPress());
    expect(writes.undoValidate).toHaveBeenCalledWith("tx-paid");
    // The slip falls by its height.
    expect(timed(DROP_MS)).toHaveLength(1);
    await p.becomes(open());
    await land();
    // The leftover's slip rises; the pocket moves up into the bill's place.
    expect(timed(RISE_MS).length).toBeGreaterThan(0);
    await layout(p, 360);
    expect(timed(LIFT_MS)).toHaveLength(1);
    expect(await p.front()).toContain("Où vont les 126,40 € ?");
    await p.unmount();
  });

  // For one frame the pocket was at its new place, then came back down to
  // move up (seen in Point on the emulator, 23 December).
  it("the slip gone, a room as tall holds the page until the lift closes it", async () => {
    const p = await page(one());
    const room = async () => flatStyle(await p.byId("slips-room")).height;
    await layout(p, 640);
    expect(await room()).toBeUndefined();
    await p.press("slip-primary");
    await p.becomes(open());
    await land();
    // The commit without the slip, before Android says how tall it is.
    expect(await room()).toBe(640);
    expect(timed(LIFT_MS)).toHaveLength(0);
    await layout(p, 360);
    expect(timed(LIFT_MS)).toEqual([expect.objectContaining({ to: 360 })]);
    await land();
    expect(await room()).toBeUndefined();
    await p.unmount();
  });

  // The pots' slip is taller than a bill's: the pocket went down in one frame.
  it("the next slip taller, the pocket goes down onto its height, not at once", async () => {
    const p = await page(one());
    await layout(p, 640);
    await p.press("slip-primary");
    await p.becomes(open());
    await land();
    // Until the lift runs only the room gives the place its height.
    expect(flatStyle(await p.byId("slips-place")).position).toBe("absolute");
    expect(flatStyle(await p.byId("slips-room")).height).toBe(640);
    await layout(p, 1000);
    expect(timed(LIFT_MS)).toEqual([expect.objectContaining({ to: 1000 })]);
    await land();
    expect(flatStyle(await p.byId("slips-place")).position).toBeUndefined();
    expect(await p.byId("slips-room")).toBeUndefined();
    await p.unmount();
  });

  it("_Pas payée en novembre_ skips it; _Annuler_ puts it back", async () => {
    const p = await page(one());
    await p.press("slip-third");
    expect(writes.skipDue).toHaveBeenCalledWith({
      lineId: bill.id,
      month: NOV,
    });
    await live(() => snack()?.action?.onPress());
    expect(writes.undoSkip).toHaveBeenCalledWith({
      previous: null,
      override: { lineId: bill.id, month: NOV, amount: 0 },
    });
    // No money moved: nothing to confirm in the hand.
    expect(local.felt).toEqual([]);
    await p.unmount();
  });

  it("reports a refused Undo after another change to the skipped bill", async () => {
    const p = await page(one());
    await p.press("slip-third");
    vi.mocked(writes.undoSkip).mockRejectedValueOnce(new Error("refusé"));
    await live(() => snack()?.action?.onPress());
    expect(snack()?.message).toBe("Error: refusé");
    await p.unmount();
  });

  it("_Autre montant_ pays what is typed", async () => {
    const p = await page(one());
    await p.press("slip-second");
    expect(local.sheet?.start).toBe(6800);
    await live(() =>
      (local.sheet?.onPaid as (p: unknown) => unknown)?.({
        amount: 7120,
        date: local.sheet?.date,
        accountId: local.sheet?.accountId,
      }),
    );
    expect(writes.validateDue).toHaveBeenCalledWith(
      expect.objectContaining({ lineId: bill.id, amount: 7120 }),
    );
    await p.unmount();
  });

  it("_Autre montant_ says when and from where it was paid (HZ-53)", async () => {
    const p = await page(one());
    await p.press("slip-second");
    const other = DATA.accounts.find(
      (a) =>
        a.archivedAt === null &&
        a.kind !== "loan" &&
        a.id !== local.sheet?.accountId,
    );
    if (!other) throw new Error("no second account");
    expect(local.sheet).toMatchObject({ date: "2026-11-10", start: 6800 });
    await live(() =>
      (local.sheet?.onPaid as (p: unknown) => unknown)?.({
        amount: 7120,
        date: "2026-11-12",
        accountId: other.id,
      }),
    );
    expect(writes.validateDue).toHaveBeenCalledWith({
      lineId: bill.id,
      month: NOV,
      amount: 7120,
      date: "2026-11-12",
      accountId: other.id,
    });
    await p.unmount();
  });

  it("a refused write keeps the slip, still, and says why", async () => {
    vi.mocked(writes.validateDue).mockRejectedValueOnce(new Error("refusé"));
    const p = await page(one());
    await p.press("slip-primary");
    expect(snack()?.message).toBe("Error: refusé");
    expect(local.felt).toEqual(["reject"]);
    expect(timed(DROP_MS)).toHaveLength(0);
    expect(await p.front()).toContain("Valider 68 €");
    await p.unmount();
  });

  it("reduced motion: the slip goes at once, nothing moves", async () => {
    local.reduced = true;
    const p = await page(one());
    await layout(p, 640);
    await p.press("slip-primary");
    await p.becomes(open());
    await layout(p, 360);
    expect(
      [DROP_MS, LIFT_MS, STROKE_MS, motion.budget.plan].flatMap(timed),
    ).toEqual([]);
    expect(await p.front()).toContain("Où vont les 126,40 € ?");
    await p.unmount();
  });
});

describe("a purchase with no date, not made", () => {
  const like = DATA.lines.find((l) => l.kind === "spending");
  if (!like) throw new Error("no line");
  const line = {
    ...like,
    id: "0193a5b2-7c00-7000-8000-00000000cc21" as Id,
    name: "Barbier",
    amount: 2500,
    frequency: "once" as const,
    weekDay: null,
    rollover: false,
    anchorMonth: NOV,
    startMonth: NOV,
    endMonth: null,
    undated: true,
  };
  const withLine = (over = {}) => ({
    ...DATA,
    lines: [...DATA.lines, { ...line, ...over }],
  });
  const waiting = () => {
    const o = open();
    return {
      ...o,
      preview: { ...o.preview, undone: [{ lineId: line.id, planned: 2500 }] },
    };
  };

  it("is asked about: noted, moved or left out", async () => {
    const p = await page(waiting(), withLine());
    expect(await p.front()).toEqual([
      "Barbier",
      "25 € prévus, pas encore fait",
      "Noter l’achat",
      "Déplacer en décembre",
      "Pas ce mois-ci",
    ]);
    await p.press("slip-primary");
    expect(router.navigate).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ line: line.id, date: "2026-12-04" }),
      }),
    );
    await p.unmount();
  });

  it("moved, or left out: its snackbar takes it back", async () => {
    for (const [button, write, message] of [
      ["slip-second", writes.postpone, "Déplacé en décembre"],
      ["slip-third", writes.skipUndated, "Retiré de ce mois-ci"],
    ] as const) {
      local.undo.mockClear();
      const p = await page(waiting(), withLine());
      await layout(p, 400);
      await p.press(button);
      expect(write).toHaveBeenCalledWith(line.id, NOV);
      expect(snack()?.message).toBe(message);
      await live(() => snack()?.action?.onPress());
      expect(local.undo).toHaveBeenCalledTimes(1);
      await p.becomes(open());
      await land();
      expect(await p.front()).toContain("Où vont les 126,40 € ?");
      await p.unmount();
    }
  });

  it("every month: nothing to move to", async () => {
    const p = await page(
      waiting(),
      withLine({ frequency: "monthly", anchorMonth: null }),
    );
    expect((await p.front()).slice(2)).toEqual([
      "Noter l’achat",
      "Pas ce mois-ci",
    ]);
    await p.unmount();
  });
});

describe("several bills", () => {
  const [a, b] = BILLS;
  if (!a || !b) throw new Error("two bills needed");

  it("validates what stays ticked, skips the rest, and _Annuler_ undoes both", async () => {
    const p = await page(open([due(a.id, 6800), due(b.id, 2999)]));
    // Untick the second.
    const boxes = (await p.look()).filter((d) => d.props.testID === "checkbox");
    await live(() => (boxes[1]?.props.onPress as () => void)?.());
    expect((await p.byId("close-bills-validate"))?.accessibilityLabel).toBe(
      "Valider celle-là",
    );
    await p.press("close-bills-validate");
    expect(writes.validateDue).toHaveBeenCalledTimes(1);
    expect(writes.validateDue).toHaveBeenCalledWith(
      expect.objectContaining({ lineId: a.id, amount: 6800 }),
    );
    expect(writes.skipDue).toHaveBeenCalledWith({ lineId: b.id, month: NOV });
    await live(() => snack()?.action?.onPress());
    await live(() => new Promise((r) => setTimeout(r, 0)));
    expect(writes.undoValidate).toHaveBeenCalledWith("tx-paid");
    expect(writes.undoSkip).toHaveBeenCalledWith({
      previous: null,
      override: { lineId: b.id, month: NOV, amount: 0 },
    });
    await p.unmount();
  });
});

describe("several bills, a write refused partway", () => {
  it("undoes what was already paid, keeps the slip and says why", async () => {
    const [a, b] = BILLS;
    if (!a || !b) throw new Error("two bills needed");
    vi.mocked(writes.validateDue)
      .mockResolvedValueOnce({ transactionId: "tx-first" } as never)
      .mockRejectedValueOnce(new Error("refusé"));
    const p = await page(open([due(a.id, 6800), due(b.id, 2999)]));
    await p.press("close-bills-validate");
    await live(() => new Promise((r) => setTimeout(r, 0)));
    expect(writes.validateDue).toHaveBeenCalledTimes(2);
    expect(writes.undoValidate).toHaveBeenCalledWith("tx-first");
    expect(snack()?.message).toBe("Error: refusé");
    expect(timed(DROP_MS)).toHaveLength(0);
    await p.unmount();
  });
});

describe("several bills, a write refused partway and its undo refused too", () => {
  it("says which bills stay validated (CLOTURE_COPY.rollbackFailed, as on web)", async () => {
    const [a, b] = BILLS;
    if (!a || !b) throw new Error("two bills needed");
    vi.mocked(writes.validateDue)
      .mockResolvedValueOnce({ transactionId: "tx-first" } as never)
      .mockRejectedValueOnce(new Error("refusé"));
    vi.mocked(writes.undoValidate).mockRejectedValueOnce(new Error("encore"));
    const p = await page(open([due(a.id, 6800), due(b.id, 2999)]));
    await p.press("close-bills-validate");
    await live(() => new Promise((r) => setTimeout(r, 0)));
    expect(writes.undoValidate).toHaveBeenCalledWith("tx-first");
    expect(snack()?.message).toBe(
      `Tout n’a pas pu être annulé\u00a0: ${a.name} reste validée.`,
    );
    expect(timed(DROP_MS)).toHaveLength(0);
    await p.unmount();
  });
});

describe("a bill with no account to pay from", () => {
  const [a, b] = BILLS;
  if (!a || !b) throw new Error("two bills needed");
  // Every account archived or a loan, no default, no line's own account.
  const none: LocalData = {
    ...DATA,
    settings: DATA.settings && { ...DATA.settings, defaultAccountId: null },
    lines: DATA.lines.map((l) => ({ ...l, defaultAccountId: null })),
    accounts: DATA.accounts.map((x) => ({
      ...x,
      archivedAt: x.archivedAt ?? "2026-12-01T09:00:00.000Z",
    })),
  } as LocalData;

  it("one bill: says why, writes nothing, the slip stays", async () => {
    const p = await page(open([due(a.id, 6800)]), none);
    await p.press("slip-primary");
    expect(writes.validateDue).not.toHaveBeenCalled();
    expect(snack()?.message).toMatch(/Ce compte n’existe plus/);
    expect(timed(DROP_MS)).toHaveLength(0);
    await p.unmount();
  });

  it("several bills: says why before writing any, nothing half done", async () => {
    const p = await page(open([due(a.id, 6800), due(b.id, 2999)]), none);
    await p.press("close-bills-validate");
    expect(writes.validateDue).not.toHaveBeenCalled();
    expect(writes.skipDue).not.toHaveBeenCalled();
    expect(snack()?.message).toMatch(/Ce compte n’existe plus/);
    expect(timed(DROP_MS)).toHaveLength(0);
    await p.unmount();
  });
});

describe("a bill whose account is archived", () => {
  const [a] = BILLS;
  if (!a) throw new Error("a bill needed");
  // The line's own account and the default are both archived; one current
  // account is still open: the bill is paid from it, never the archived one.
  const gone = DATA.accounts.find((x) => x.kind === "current");
  const other = DATA.accounts.find(
    (x) => x.kind !== "loan" && x.id !== gone?.id && x.archivedAt === null,
  );
  if (!gone || !other) throw new Error("two accounts needed");
  const data = {
    ...DATA,
    settings: DATA.settings && { ...DATA.settings, defaultAccountId: gone.id },
    lines: DATA.lines.map((l) => ({ ...l, defaultAccountId: gone.id })),
    accounts: DATA.accounts.map((x) =>
      x.id === gone.id ? { ...x, archivedAt: "2026-12-01T09:00:00.000Z" } : x,
    ),
  } as LocalData;

  it("is paid from an open account, not the archived one", async () => {
    const p = await page(open([due(a.id, 6800)]), data);
    await p.press("slip-primary");
    expect(writes.validateDue).toHaveBeenCalledWith(
      expect.objectContaining({ lineId: a.id, accountId: other.id }),
    );
    await p.unmount();
  });

  it("with no open account left: says why, writes nothing", async () => {
    const p = await page(open([due(a.id, 6800)]), {
      ...data,
      accounts: data.accounts.map((x) => ({
        ...x,
        archivedAt: x.archivedAt ?? "2026-12-01T09:00:00.000Z",
      })),
    } as LocalData);
    await p.press("slip-primary");
    expect(writes.validateDue).not.toHaveBeenCalled();
    expect(snack()?.message).toMatch(/Ce compte n’existe plus/);
    await p.unmount();
  });
});

describe("a closed month's pot, archived since", () => {
  it("still names the pot the leftover went to", async () => {
    const pot = DATA.pots[0];
    if (!pot) throw new Error("no pot");
    const archived = {
      ...DATA,
      pots: DATA.pots.map((x) =>
        x.id === pot.id ? { ...x, archivedAt: "2026-12-09T09:00:00.000Z" } : x,
      ),
    } as LocalData;
    const p = await page(closed(), archived);
    const words = (await p.text()).join(" ");
    expect(words).toContain(`ta poche ${pot.name}`);
    expect(words).not.toContain("Gardé pour");
    await p.unmount();
  });
});

describe("where the leftover goes, and _Clôturer_", () => {
  it("a paid bill moves the pocket's parts over 450 ms, at once from a sync or reduced", async () => {
    const bill = BILLS[0];
    if (!bill) throw new Error("no bill");
    const p = await page(open([due(bill.id, 6800)]));
    local.moves.length = 0;
    noteOwnChange();
    await p.becomes(open());
    expect(timed(LEVEL_MS).length).toBeGreaterThan(0);
    await p.unmount();
    await new Promise((r) => setTimeout(r, 150));
    const other = await page(open([due(bill.id, 6800)]));
    local.moves.length = 0;
    await other.becomes(open());
    expect(timed(LEVEL_MS)).toHaveLength(0);
    await other.unmount();
    local.reduced = true;
    const q = await page(open([due(bill.id, 6800)]));
    local.moves.length = 0;
    noteOwnChange();
    await q.becomes(open());
    expect(timed(LEVEL_MS)).toHaveLength(0);
    await q.unmount();
  });

  it("the share pressed is typed, at most what is left (HZ-57)", async () => {
    const p = await page(open());
    await p.press("close-pot");
    expect((await p.byId("close-share-type"))?.accessibilityLabel).toMatch(
      /, 126 euros 40, changer le montant$/,
    );
    await p.press("close-share-type");
    expect(local.sheet).toMatchObject({
      title: "Montant pour la poche",
      start: 12640,
    });
    expect(
      plain((local.sheet?.hint as (c: number | null) => string)?.(null)),
    ).toBe("sur 126,40 €");
    await live(() => (local.sheet?.onDone as (c: number) => void)?.(8500));
    expect(await p.text()).toEqual(
      expect.arrayContaining(["85 €", "41,40 € de plus"]),
    );
    await live(() => (local.sheet?.onDone as (c: number) => void)?.(99900));
    expect((await p.byId("close-share-type"))?.accessibilityLabel).toMatch(
      /126 euros 40/,
    );
    await p.unmount();
  });

  it("no pot at all: _Créer une poche_, and the one made is chosen (HZ-59)", async () => {
    const { router } = await import("expo-router");
    const none = { ...open(), pots: [] };
    const p = await page(none);
    await p.press("close-create-pot");
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/pots/new",
      params: {},
    });
    await p.becomes(open());
    await live(() => new Promise((r) => setTimeout(r, 0)));
    expect((await p.byId("close-share-type"))?.accessibilityLabel).toMatch(
      /126 euros 40/,
    );
    expect(await p.byId("close-create-pot")).toBeUndefined();
    await p.unmount();
  });

  it("without a choice: _Choisis d’abord une poche ou décembre_, said, and TalkBack on the first pot", async () => {
    const p = await page(open());
    await p.press("close-submit");
    await live(() => new Promise((r) => setTimeout(r, 0)));
    expect(writes.closeMonth).not.toHaveBeenCalled();
    expect(local.felt).toEqual(["reject"]);
    expect(spokenOut).toContain("Choisis d’abord une poche ou décembre");
    expect(
      (await p.text()).includes("Choisis d’abord une poche ou décembre"),
    ).toBe(true);
    const pot = (await p.byId("close-pot"))?.accessibilityLabel;
    expect(focused).toContainEqual([{ label: pot }, "focus"]);
    await p.unmount();
  });

  it("a pot's amount stays on one line, shrunk to fit, as Comptes' pot balance (2 288,65 € broke before its € on the emulator)", async () => {
    const p = await page(open());
    const amount = await p.byId("close-pot-amount");
    expect(amount?.numberOfLines).toBe(1);
    expect(amount?.adjustsFontSizeToFit).toBe(true);
    await p.unmount();
  });

  it("a pot moves and counts for the person's choice, over 450 ms; a sync only fades it", async () => {
    // The last test's own change is over.
    await vi.waitFor(() => expect(ownChangeNow()).toBe(false));
    const p = await page(open());
    local.trials.length = 0;
    await p.press("close-pot", 0);
    expect(local.trials).toContainEqual({
      ms: motion.budget.plan,
      own: true,
    });
    const next = open();
    const [pot] = next.pots;
    if (!pot) throw new Error("no pot");
    local.trials.length = 0;
    await p.becomes({ ...next, pots: [{ ...pot, balance: 200000 }] });
    expect(local.trials.length).toBeGreaterThan(0);
    expect(local.trials.every((t) => t?.own === false)).toBe(true);
    await p.unmount();
  });

  it("_En décembre_'s name and note sit on the card's middle line, not its top (seen on the emulator)", async () => {
    const p = await page(open());
    const flat = flatStyle(await p.byId("close-next-month"));
    // A wrapping row packs its line at the top unless the lines are centred.
    expect(flat.flexWrap).toBe("wrap");
    expect(flat.alignContent).toBe("center");
    // Wrapped at 2.0, the name and the note keep off the border.
    expect(flat.paddingVertical).toBe(space[2]);
    await p.unmount();
  });

  it("the chosen pot's name keeps its word whole at 2.0: the stepper moves under it as one group (Voy/age on the emulator)", async () => {
    const p = await page(open());
    await p.press("close-pot", 0);
    const row = flatStyle(await p.byId("close-step"));
    expect(row.flexWrap).toBe("wrap");
    const controls = await p.byId("close-step-controls");
    expect(controls).toBeDefined();
    expect(flatStyle(controls).flexDirection).toBe("row");
    await p.unmount();
  });

  it("_En décembre_ then _Clôturer_: the slip goes in, the pocket moves up into its place, the stroke is drawn", async () => {
    const p = await page(open());
    await layout(p, 520);
    await p.press("close-next-month");
    await p.press("close-submit");
    expect(writes.closeMonth).toHaveBeenCalledWith(
      NOV,
      { kind: "carry" },
      // What was reviewed: refused if it changed since.
      expect.objectContaining({
        month: NOV,
        leftover: 12640,
        rolloverCarried: 3000,
        unresolved: [],
      }),
    );
    // The choice ticks, the close confirms.
    expect(local.felt).toEqual(["segmentTick", "confirm"]);
    await p.becomes(closed());
    await land();
    // Nothing left to answer: the stroke in the slips' place.
    expect(await p.byId("pocket-stroke")).toBeDefined();
    expect(timed(STROKE_MS).at(-1)?.delay).toBe(STROKE_DELAY_MS);
    await layout(p, 20);
    expect(timed(LIFT_MS)).toHaveLength(1);
    expect(await p.text()).not.toContain("Terminer");
    await p.unmount();
  });

  it("the month changed since the review: refused, the slip says what, and the next close sends the new one", async () => {
    vi.mocked(writes.closeMonth).mockRejectedValueOnce(
      new ApiError(409, "conflict", CONFLICT_MESSAGES.changedClose),
    );
    const p = await page(open());
    await p.press("close-next-month");
    // The sync brings a purchase in before the close runs.
    const was = open();
    const now = {
      ...was,
      preview: {
        ...was.preview,
        unplanned: was.preview.unplanned + 1200,
        leftover: 11440,
      },
    };
    await p.press("close-submit");
    await p.becomes(now);
    await live(() => new Promise((r) => setTimeout(r, 0)));
    expect(snack()?.message).toBe(CONFLICT_MESSAGES.changedClose);
    expect(snack()?.action).toBeUndefined();
    const words = await p.front();
    expect(words).toContain("Ce qui a changé");
    expect(words.join("\n")).toContain("Hors plan");
    expect(words).toContain("Où vont les 114,40 € ?");
    await p.press("close-submit");
    expect(writes.closeMonth).toHaveBeenLastCalledWith(
      NOV,
      { kind: "carry" },
      expect.objectContaining({ leftover: 11440 }),
    );
    await p.unmount();
  });

  it("the relay unreachable: _Disponible en ligne_ in a snackbar, the spinner stops, no LogBox", async () => {
    vi.mocked(writes.caughtUp).mockResolvedValueOnce(false);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const logs = vi.spyOn(console, "log").mockImplementation(() => {});
    const p = await page(open());
    await p.press("close-next-month");
    await p.press("close-submit");
    await live(() => new Promise((r) => setTimeout(r, 0)));
    expect(writes.closeMonth).not.toHaveBeenCalled();
    expect(snack()?.message).toBe("Disponible en ligne");
    expect(snack()?.action).toBeUndefined();
    expect(errors).not.toHaveBeenCalled();
    expect((await p.byId("close-submit"))?.loading).toBeFalsy();
    expect(await p.byId("slip-front")).toBeDefined();
    errors.mockRestore();
    logs.mockRestore();
    await p.unmount();
  });

  // Taller than the pocket, its foot came out under it, over the pot (seen on
  // the emulator, 23 December).
  it("the slip is cut at its own foot, just under the pocket's edge", async () => {
    const p = await page(open());
    const stack = flatStyle(await p.byId("close-slips"));
    const slip = flatStyle(await p.byId("slip-front"));
    expect(stack.overflow).toBe("hidden");
    // What the slip hides under the pocket stays drawn, and takes no room.
    expect(stack.paddingBottom).toBe(-Number(slip.marginBottom));
    expect(stack.marginBottom).toBe(slip.marginBottom);
    await p.unmount();
  });

  it("the falling slip keeps its words and pots while the store already says closed", async () => {
    const p = await page(open());
    const pots = await p.look();
    const first = pots.find((d) => d.props.testID === "close-pot");
    await live(() => (first?.props.onPress as () => void)?.());
    await p.press("close-submit");
    await p.becomes(closed());
    // Still falling: what it asked stays.
    const words = await p.front();
    expect(words).toContain("Où vont les 126,40 € ?");
    expect(words).not.toContain("Il ne reste rien à répartir");
    expect(await p.byId("close-pot")).toBeDefined();
    await land();
    expect(await p.byId("slip-front")).toBeUndefined();
    await p.unmount();
  });
});

/** A drawn element's style, flattened (a Pressable's style function at rest). */
function flatStyle(props: Record<string, unknown> | undefined) {
  const raw = props?.style as unknown;
  const style =
    typeof raw === "function" ? (raw as (s: object) => unknown)({}) : raw;
  return [style]
    .flat(Number.POSITIVE_INFINITY)
    .filter(Boolean)
    .reduce<Record<string, unknown>>(
      (all, s) => Object.assign(all, s as object),
      {},
    );
}

describe("a purchase added after the close", () => {
  it("without a name is _Hors plan_, never an empty start", async () => {
    const first = DATA.transactions[0];
    if (!first) throw new Error("no transaction");
    const late = {
      ...first,
      id: "tx-late" as Id,
      lineId: null,
      name: "  ",
      description: null,
      type: "expense" as const,
      amount: 1200,
      date: date("2026-11-20"),
      countsFor: null,
      deletedAt: null,
      createdAt: "2026-12-12T10:00:00.000Z",
    };
    const p = await page(closed(), {
      ...DATA,
      carried: bootstrapFixture().carried,
      transactions: [late],
    } as LocalData);
    expect(await p.text()).toContain(
      "Hors plan, 12 €, ajoutée le 12 décembre : comptée en décembre.",
    );
    await p.unmount();
  });
});

it("opens the frozen Hors plan subtotal without the pot-paid train or the late purchase", async () => {
  const data = bootstrapFixture() as LocalData;
  data.transactions.push(...exampleNovembreTransactions);
  const close = data.closes.find((c) => c.month === NOV);
  if (!close) throw new Error("no November close");
  const p = await page({ ...closed(), close, lateChange: -1200 }, data);
  const index = (await p.look())
    .filter((d) => d.props.testID === "close-detail-row")
    .findIndex((d) =>
      String(d.props.accessibilityLabel).startsWith("Hors plan,"),
    );
  expect(index).toBeGreaterThanOrEqual(0);
  await p.press("close-detail-row", index);
  const text = await p.text();
  expect(text).toContain("− 512,05 €");
  expect(text).toContain(
    "Hors plan, 12 €, ajoutée le 8 décembre : comptée en décembre.",
  );
  expect(text).not.toContain("Billets de train");
  expect(text).not.toContain("12 €");
  expect(text).toEqual(
    expect.arrayContaining([
      "200 €",
      "120 €",
      "90 €",
      "50 €",
      "32,05 €",
      "20 €",
    ]),
  );
  await p.unmount();
});

it("a purchase outside the plan and the late one open their operation (HZ-65, HZ-66)", async () => {
  const { router } = await import("expo-router");
  const data = bootstrapFixture() as LocalData;
  data.transactions.push(...exampleNovembreTransactions);
  const close = data.closes.find((c) => c.month === NOV);
  if (!close) throw new Error("no November close");
  const p = await page({ ...closed(), close, lateChange: -1200 }, data);
  await p.press("close-late");
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: "/transaction/[id]",
    params: { id: expect.any(String) },
  });
  const rows = (await p.look()).filter(
    (d) => d.props.testID === "close-detail-row",
  );
  await p.press(
    "close-detail-row",
    rows.findIndex((d) =>
      String(d.props.accessibilityLabel).startsWith("Hors plan,"),
    ),
  );
  vi.mocked(router.push).mockClear();
  await p.press("close-purchase", 0);
  expect(router.push).toHaveBeenCalledOnce();
  await p.unmount();
});

it("the closed month's pot opens its page, unless archived since (HZ-73)", async () => {
  const { router } = await import("expo-router");
  const p = await page({ ...closed(), split: { pot: 12640, nextMonth: 0 } });
  await p.press("close-pot-page");
  expect(router.push).toHaveBeenCalledWith({
    pathname: "/pots/[id]",
    params: { id: closed().pots[0]?.id },
  });
  await p.unmount();
  const archived = {
    ...DATA,
    pots: DATA.pots.map((x) => ({ ...x, archivedAt: x.createdAt })),
  };
  const gone = await page(
    { ...closed(), split: { pot: 12640, nextMonth: 0 } },
    archived,
  );
  expect((await gone.byId("close-pot-page"))?.onPress).toBeUndefined();
  await gone.unmount();
});

it("reports the net late change when an edit prevents reconstructing the purchases", async () => {
  const data = bootstrapFixture() as LocalData;
  const close = data.closes.find((c) => c.month === NOV);
  if (!close) throw new Error("no November close");
  data.transactions.push(
    ...exampleNovembreTransactions.map((t) =>
      t.amount === 3205
        ? { ...t, amount: 3305, updatedAt: "2026-12-09T10:00:00.000Z" }
        : t,
    ),
  );
  const p = await page({ ...closed(), close, lateChange: -1300 }, data);
  expect(await p.text()).toContain("Modifié après clôture : −13 €");
  expect((await p.byId("close-late"))?.accessibilityLabel).toContain(
    "moins 13 euros",
  );
  await p.unmount();
});

describe("closed months with only part of their history", () => {
  const data = bootstrapFixture() as LocalData;
  async function summary(key: string) {
    const close = data.closes.find((c) => c.month === key);
    if (!close) throw new Error("no close");
    return page({ ...closed(), close }, data);
  }

  it("October has a static Hors plan total and chevrons only on the four expandable rows", async () => {
    const p = await summary("2026-10");
    const nodes = await p.look();
    const total = nodes.find(
      (n) => n.props.accessibilityLabel === "Hors plan, moins 351 euros 35",
    );
    expect(total?.type).toBe("View");
    expect(total?.props.accessible).toBe(true);
    expect(total?.props.onPress).toBeUndefined();
    expect(total?.props.accessibilityRole).toBeUndefined();
    expect(total?.props.accessibilityState).toBeUndefined();
    expect(nodes.filter((n) => n.props.testID === "expand_more")).toHaveLength(
      4,
    );
    expect(await p.text()).toContain("− 351,35 €");
    await p.unmount();
  });

  it("September opens its 2580 € income without counting the separate 188 € carry twice", async () => {
    const p = await summary("2026-09");
    await p.press("close-detail-row", 0);
    expect(await p.text()).toEqual(
      expect.arrayContaining([
        "+ 2 580 €",
        "Salaire",
        "2 400 €",
        "Titres-restaurant",
        "180 €",
        "Reporté d’août",
        "+ 188 €",
      ]),
    );
    expect(
      (await p.look()).some(
        (n) =>
          n.props.accessibilityLabel === "Reporté d’août, plus 188 euros" &&
          !n.props.onPress,
      ),
    ).toBe(true);
    await p.press("close-detail-row", 0);
    expect(await p.text()).not.toContain("Salaire");
    await p.unmount();
  });

  it("shows a first month's dated opening and a negative carry even without income", async () => {
    const first = {
      ...open().preview,
      income: 0,
      carriedIn: -1234,
      opening: 7500,
    };
    const p = await page(
      { ...open(), preview: first },
      {
        ...data,
        rules: [
          {
            fromMonth: NOV,
            startDay: 5,
            start: {
              day: date("2026-11-17"),
              at: "2026-11-17T10:00:00.000Z",
              opening: 7500,
              passed: [],
              later: [],
              held: [],
            },
          },
        ],
      },
    );
    expect(await p.text()).toEqual(
      expect.arrayContaining([
        "Sur tes comptes au 17 novembre",
        "+ 75 €",
        "Reporté d’octobre",
        "− 12,34 €",
      ]),
    );
    expect(await p.text()).not.toContain("Revenus");
    await p.unmount();
  });
});

it("reads the late purchase destination from its carry, falling back to the net for split carries", async () => {
  const data = bootstrapFixture() as LocalData;
  const close = data.closes.find((c) => c.month === "2026-10");
  const change = data.carried.find((c) => c.reason === "lateChange");
  const expense = data.transactions.find(
    (t) => t.amount === 1200 && t.date === "2026-12-03",
  );
  if (!close || !change || !expense)
    throw new Error("missing October test data");
  data.transactions.push({
    ...expense,
    id: "tx-october" as Id,
    date: date("2026-10-19"),
    amount: 750,
    name: "Musée",
    createdAt: "2026-12-11T12:23:00.000Z",
  });
  const state = { ...closed(), close, lateChange: -750 };
  const item = { ...change, fromMonth: close.month, amount: -750 };
  const p = await page(state, { ...data, carried: [item] });
  expect(await p.text()).toContain(
    "Musée, 7,50 €, ajoutée le 11 décembre : comptée en décembre.",
  );
  await p.unmount();
  const split = await page(state, {
    ...data,
    carried: [
      { ...item, amount: -500, intoMonth: NOV },
      { ...item, amount: -250 },
    ],
  });
  expect(await split.text()).toContain("Modifié après clôture : −7,50 €");
  await split.unmount();
  const missing = await page(state, { ...data, carried: [] });
  expect(await missing.text()).toContain("Modifié après clôture : −7,50 €");
  await missing.unmount();
});

it("opens a negative outgoing rollover to show its signed line", async () => {
  const data = bootstrapFixture() as LocalData;
  const close = data.closes.find((c) => c.month === NOV);
  if (!close) throw new Error("no November close");
  close.snapshot.rolloverCarried = -3000;
  close.snapshot.spending += 6000;
  for (const line of close.snapshot.lines)
    if (line.rolloverCarry === 3000) {
      line.actual += 6000;
      line.rolloverCarry = -3000;
    }
  const p = await page({ ...closed(), close }, data);
  const index = (await p.look())
    .filter((n) => n.props.testID === "close-detail-row")
    .findIndex((n) =>
      String(n.props.accessibilityLabel).startsWith(
        "Reporté sur décembre, plus 30 euros",
      ),
    );
  expect(index).toBeGreaterThanOrEqual(0);
  await p.press("close-detail-row", index);
  expect(await p.text()).toEqual(expect.arrayContaining(["Cadeaux", "−30 €"]));
  await p.unmount();
});
