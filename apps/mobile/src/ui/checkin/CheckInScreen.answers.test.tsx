// Point de la semaine's answers, live (D14; cloture-point lock › Point de la
// semaine; checkin.md): a tile files the purchase, _Laisser hors plan_ keeps
// it out (remembered), _Oui_ checks the balance; each with _Annuler_ in its
// snackbar. The last answer, or _Plus tard_, marks the week done
// (`check-in.finish.terminer-the-weekly-review`: CONFIRM and the stroke; no
// _Terminer_). The slip falls, the pocket moves up into its place
// (`close.step.continue-or-return-through-the-review`). A refused write
// keeps the slip. Sunday 13 December 2026 on the example world.
import type { Id, PointBundle, Transaction } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { motion } from "@pocket/tokens";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bootstrapFixture, date, month, tid } from "@/data/test-fixtures";
import type { LocalData } from "@/data/view";
import { live, mount } from "@/test/live-render";
import { drawn } from "../objects/testing";

type Props = Record<string, unknown>;
type Snack = {
  message: string;
  action?: { label: string; onPress: () => void };
};
const local = vi.hoisted(() => ({
  reduced: false,
  shows: [] as Snack[],
  /** The snackbar on screen: the app's own, it outlives the page. */
  up: null as Snack | null,
  moves: [] as { to: unknown; duration?: number; delay?: number }[],
  ends: [] as ((finished: boolean) => void)[],
  felt: [] as string[],
  sheet: null as Props | null,
  appState: null as null | ((state: string) => void),
  focused: true,
  went: [] as unknown[],
  bars: [] as Props[],
  tickets: null as Props | null,
  menu: null as Props | null,
  deleted: [] as unknown[],
}));

vi.mock("react-native", async () => ({
  ...(await import("../objects/testing")).reactNative,
  AppState: {
    addEventListener: (_: string, listener: (state: string) => void) => {
      local.appState = listener;
      return { remove() {} };
    },
  },
}));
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
    push: (to: unknown) => local.went.push(to),
    replace: vi.fn(),
    back: vi.fn(),
    navigate: vi.fn(),
    canGoBack: () => true,
  },
  useFocusEffect: () => {},
  useIsFocused: () => local.focused,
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
    assignLine: vi.fn(async () => ({ previous: { lineId: null } })),
    undoAssign: vi.fn(async () => ({})),
    keepUnplanned: vi.fn(async () => {}),
    unkeepUnplanned: vi.fn(async () => {}),
    correctBalance: vi.fn(async () => ({ transactionId: "tx-fix" })),
    deleteTransaction: vi.fn(async () => {}),
    markCheckInDone: vi.fn(async () => ({ queuedOffline: false })),
  },
}));
vi.mock("@/data/today", async (actual) => ({
  ...(await actual<typeof import("@/data/today")>()),
  deviceToday: () => "2026-12-13",
}));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({
    show: (s: Snack) => {
      local.shows.push(s);
      local.up = s;
    },
    dismiss: () => {
      local.up = null;
    },
  }),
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
vi.mock("../system/PocketHost", () => ({
  PocketHost: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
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
    Screen: (p: {
      navIcon?: string;
      titleContent?: { props: { subtitle?: string } };
      children: ReactNode;
    }) => (
      <RN.View
        testID="screen"
        navIcon={p.navIcon ?? "back"}
        subtitle={p.titleContent?.props.subtitle}
      >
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
vi.mock("../activity/OperationMenu", () => ({
  OperationMenu: (p: Props) => {
    local.menu = p;
    return null;
  },
}));
vi.mock("../activity/SwipeRow", () => ({ ROW_MENU: {} }));
vi.mock("../activity/useDelete", () => ({
  useDelete: () => (tx: Transaction) => local.deleted.push(tx.id),
}));
vi.mock("../objects/Dashes", () => ({ Dashes: () => null }));
vi.mock("../close/AmountSheet", () => ({
  AmountSheet: (p: Props) => {
    local.sheet = p;
    return null;
  },
}));
vi.mock("../plan/pocket-store", () => ({}));
vi.mock("../plan/useOnline", () => ({
  writeErrorMessage: (e: unknown) => String(e),
}));
vi.mock("../objects/Ticket", () => ({
  Tickets: (p: Props) => {
    local.tickets = p;
    return null;
  },
}));
vi.mock("../objects/SpendingBar", () => ({
  SpendingBar: (p: Props) => {
    local.bars.push(p);
    return null;
  },
}));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});

const { PointPage } = await import("./CheckInScreen");
const { writes } = await import("../home/writes");
const { sharedMonth } = await import("../shared-month");
const { noteSaved, takeSaved } = await import("../plan/board-data");
const DROP_MS = motion.budget.slipFall;
const LIFT_MS = motion.budget.slipLift;
const STROKE_MS = motion.budget.pending;
const STROKE_DELAY_MS = motion.duration.potProjection;

globalThis.requestAnimationFrame ??= ((cb: () => void) =>
  setTimeout(cb, 0)) as unknown as typeof requestAnimationFrame;
globalThis.cancelAnimationFrame ??= ((id: number) =>
  clearTimeout(id)) as unknown as typeof cancelAnimationFrame;

const SUNDAY = date("2026-12-13");
const DEC = month("2026-12");
const plain = (s: unknown) => String(s ?? "").replace(/[  ]/g, " ");
function words(children: unknown): string {
  if (typeof children === "string" || typeof children === "number")
    return String(children);
  if (Array.isArray(children)) return children.map(words).join("");
  if (children && typeof children === "object" && "props" in children)
    return words((children as { props: Props }).props.children);
  return "";
}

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
const PHARMACIE = expense(1, {
  amount: 740,
  date: date("2026-12-09"),
  name: "Pharmacie",
});
const DATA = (() => {
  const b = bootstrapFixture() as LocalData;
  b.transactions = [...b.transactions, PHARMACIE];
  return b;
})();
const COURSES = X.lines.courses as Id;
const ACCOUNT = X.accounts.compteCourant as Id;
const PURCHASE = {
  kind: "purchase" as const,
  transaction: PHARMACIE,
  month: DEC,
  chips: [{ lineId: COURSES, left: 7820, delta: 740 }],
};
const BALANCE = {
  kind: "balance" as const,
  accountId: ACCOUNT,
  balance: -4520,
};
const days = [7, 8, 9, 10, 11, 12, 13].map((d) => ({
  date: date(`2026-12-${String(d).padStart(2, "0")}`),
  spent: d === 9 ? 740 : 0,
  unfiled: d === 9 ? 740 : 0,
  transactionIds: d === 9 ? [PHARMACIE.id] : [],
}));

function bundle(
  slips: NonNullable<PointBundle>["slips"],
  done = false,
): NonNullable<PointBundle> {
  return {
    done,
    days,
    forecast: 41240,
    perDay: 1875,
    slips,
    review: {
      week: { start: date("2026-12-07"), end: SUNDAY },
      weeklyLines: [],
      spent: 740,
      unplanned: [PHARMACIE],
      dueNextWeek: [],
      balanceCheck: { accountId: ACCOUNT, balance: -4520 },
      monthReminder: {
        month: DEC,
        leftToSpend: 41240,
        forecast: 41240,
        perDay: 1875,
        monthEnd: date("2027-01-04"),
      },
      lateChanges: [],
      straddle: null,
      firstWeek: null,
      doneAt: done ? "2026-12-13T18:05:00.000Z" : null,
    },
  } as NonNullable<PointBundle>;
}

async function page(state: NonNullable<PointBundle>, data = DATA) {
  let now = state;
  const el = () => <PointPage bundle={now} data={data} day={SUNDAY} />;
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
    becomes: (next: NonNullable<PointBundle>) => {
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
  local.up = null;
  local.moves.length = 0;
  local.ends.length = 0;
  local.felt.length = 0;
  local.sheet = null;
  local.appState = null;
  local.focused = true;
  local.went.length = 0;
  local.bars.length = 0;
  local.tickets = null;
  local.menu = null;
  local.deleted.length = 0;
  sharedMonth.set(null);
  takeSaved();
  vi.clearAllMocks();
});

describe("a purchase", () => {
  it("a tile files it in the line; _Annuler_ takes it back; the week isn't done yet", async () => {
    const p = await page(bundle([PURCHASE, BALANCE]));
    await p.press("point-chip");
    expect(writes.assignLine).toHaveBeenCalledWith(PHARMACIE.id, COURSES);
    expect(snack()?.action?.label).toBe("Annuler");
    await live(() => snack()?.action?.onPress());
    expect(writes.undoAssign).toHaveBeenCalledWith(PHARMACIE.id, {
      lineId: null,
    });
    expect(writes.markCheckInDone).not.toHaveBeenCalled();
    expect(timed(DROP_MS)).toHaveLength(1);
    await p.unmount();
  });

  it("_Laisser hors plan_ keeps it out, remembered; _Annuler_ forgets it", async () => {
    const p = await page(bundle([PURCHASE, BALANCE]));
    await p.press("point-keep");
    expect(writes.keepUnplanned).toHaveBeenCalledWith(PHARMACIE.id);
    expect(snack()?.action?.label).toBe("Annuler");
    await live(() => snack()?.action?.onPress());
    expect(writes.unkeepUnplanned).toHaveBeenCalledWith(PHARMACIE.id);
    await p.unmount();
  });

  it("a refused write keeps the slip, still, and says why", async () => {
    vi.mocked(writes.keepUnplanned).mockRejectedValueOnce(new Error("refusé"));
    const p = await page(bundle([PURCHASE, BALANCE]));
    await p.press("point-keep");
    expect(snack()?.message).toBe("Error: refusé");
    expect(local.felt).toEqual(["reject"]);
    expect(timed(DROP_MS)).toHaveLength(0);
    expect(await p.front()).toContain("Pharmacie");
    await p.unmount();
  });
});

describe("the balance, last", () => {
  it("_Oui_ checks it and finishes the week: no _Terminer_, the stroke, the pocket moves up", async () => {
    const p = await page(bundle([BALANCE]));
    await layout(p, 420);
    await p.press("slip-primary");
    expect(writes.correctBalance).toHaveBeenCalledWith(ACCOUNT, -4520);
    await land();
    expect(await p.byId("pocket-stroke")).toBeDefined();
    expect(timed(STROKE_MS).at(-1)?.delay).toBe(STROKE_DELAY_MS);
    await layout(p, 20);
    expect(timed(LIFT_MS)).toHaveLength(1);
    expect((await p.text()).some((t) => /Terminer/.test(t))).toBe(false);
    await p.unmount();
  });

  it("_Plus tard_ finishes the week without checking", async () => {
    const p = await page(bundle([BALANCE]));
    await p.press("slip-third");
    expect(writes.correctBalance).not.toHaveBeenCalled();
    await p.unmount();
    expect(writes.markCheckInDone).toHaveBeenCalledWith(SUNDAY);
  });

  it("_Non, corriger_ asks for any balance, below zero included", async () => {
    const p = await page(bundle([BALANCE]));
    await p.press("slip-second");
    expect(local.sheet).toMatchObject({ start: -4520, sign: "any" });
    // TalkBack hears one signed amount, named by the sheet's title (D15),
    // not a second, formatted one.
    expect(local.sheet?.label).toBe("Ta banque affiche");
    // What Pocket holds, shown and spoken above the amount, as on web.
    expect(local.sheet?.note).toEqual({
      text: "Dans Pocket\u00a0: −45,20\u00a0€",
      spoken: "Dans Pocket\u00a0: moins 45 euros 20",
    });
    await live(() => (local.sheet?.onDone as (c: number) => unknown)?.(0));
    expect(writes.correctBalance).toHaveBeenCalledWith(ACCOUNT, 0);
    await p.unmount();
    expect(writes.markCheckInDone).toHaveBeenCalledWith(SUNDAY);
  });

  it("reduced motion: the week finishes at once, the stroke drawn still", async () => {
    local.reduced = true;
    const p = await page(bundle([BALANCE]));
    await p.press("slip-primary");
    expect(await p.byId("pocket-stroke")).toBeDefined();
    expect(
      [DROP_MS, LIFT_MS, STROKE_MS, motion.budget.plan].flatMap(timed),
    ).toEqual([]);
    await p.unmount();
  });
});

describe("the week is done once its last answer can't be taken back", () => {
  it("the page says it is done at once; it is written when the page is left, once", async () => {
    const p = await page(bundle([BALANCE]));
    await p.press("slip-primary");
    await land();
    expect((await p.byId("screen"))?.navIcon).toBe("back");
    expect((await p.byId("screen"))?.subtitle).toMatch(/^Fait dimanche à /);
    expect(local.felt).toEqual(["confirm"]);
    expect(writes.markCheckInDone).not.toHaveBeenCalled();
    await p.unmount();
    expect(writes.markCheckInDone).toHaveBeenCalledTimes(1);
  });

  it("_Annuler_ on the last answer brings its question back, and the week stays open", async () => {
    const p = await page(bundle([BALANCE]));
    await p.press("slip-second");
    await live(() =>
      (local.sheet as { onDone: (c: number) => void }).onDone(0),
    );
    await land();
    expect(await p.front()).toEqual([]);
    await live(() => snack()?.action?.onPress());
    await live(() => new Promise((r) => setTimeout(r, 0)));
    expect(writes.deleteTransaction).toHaveBeenCalledWith("tx-fix");
    expect(await p.front()).toContain("Oui");
    expect((await p.byId("screen"))?.navIcon).toBe("close");
    expect(await p.byId("pocket-stroke")).toBeUndefined();
    await p.unmount();
    expect(writes.markCheckInDone).not.toHaveBeenCalled();
  });

  it("a balance found right can be asked again too", async () => {
    vi.mocked(writes.correctBalance).mockResolvedValueOnce({
      transactionId: null,
      queuedOffline: false,
    });
    const p = await page(bundle([BALANCE]));
    await p.press("slip-primary");
    await land();
    expect(snack()).toMatchObject({
      message: "Solde vérifié",
      action: { label: "Annuler" },
    });
    await live(() => snack()?.action?.onPress());
    await live(() => new Promise((r) => setTimeout(r, 0)));
    expect(await p.front()).toContain("Oui");
    await p.unmount();
  });

  it("the last purchase, undone: its slip is back", async () => {
    const p = await page(bundle([PURCHASE]));
    await p.press("point-keep");
    await p.becomes(bundle([]));
    await land();
    expect((await p.byId("screen"))?.navIcon).toBe("back");
    await live(() => snack()?.action?.onPress());
    await p.becomes(bundle([PURCHASE]));
    expect(await p.front()).toContain("Pharmacie");
    await p.unmount();
    expect(writes.markCheckInDone).not.toHaveBeenCalled();
  });

  it("the app put away: written then, a screen over it changes nothing", async () => {
    const p = await page(bundle([BALANCE]));
    await p.press("slip-third");
    await land();
    await live(() => local.appState?.("inactive"));
    expect(writes.markCheckInDone).not.toHaveBeenCalled();
    await live(() => local.appState?.("background"));
    expect(writes.markCheckInDone).toHaveBeenCalledTimes(1);
    await p.becomes(bundle([], true));
    await p.unmount();
    expect(writes.markCheckInDone).toHaveBeenCalledTimes(1);
  });

  it("left right after the last answer: its _Annuler_ goes with the page", async () => {
    const p = await page(bundle([PURCHASE]));
    await p.press("point-keep");
    await p.becomes(bundle([]));
    await land();
    expect(local.up?.action?.label).toBe("Annuler");
    const fading = local.up;
    await p.unmount();
    expect(writes.markCheckInDone).toHaveBeenCalledTimes(1);
    expect(local.up).toBeNull();
    // Pressed as it fades: the week is done, its question couldn't return.
    await live(() => fading?.action?.onPress());
    expect(writes.unkeepUnplanned).not.toHaveBeenCalled();
  });

  it("left while the last answer is still being saved: the week is written once it is", async () => {
    let saved = () => {};
    vi.mocked(writes.keepUnplanned).mockImplementationOnce(
      () =>
        new Promise((r) => {
          saved = () => r(undefined as never);
        }),
    );
    const p = await page(bundle([PURCHASE]));
    await p.press("point-keep");
    await p.unmount();
    expect(writes.markCheckInDone).not.toHaveBeenCalled();
    await live(() => saved());
    await live(() => new Promise((r) => setTimeout(r, 0)));
    expect(writes.markCheckInDone).toHaveBeenCalledTimes(1);
    expect(local.up).toBeNull();
  });

  it("the app put away within its 8 seconds: no _Annuler_ on coming back", async () => {
    const p = await page(bundle([PURCHASE]));
    await p.press("point-keep");
    await p.becomes(bundle([]));
    await land();
    const fading = local.up;
    await live(() => local.appState?.("background"));
    expect(writes.markCheckInDone).toHaveBeenCalledTimes(1);
    expect(local.up).toBeNull();
    await live(() => fading?.action?.onPress());
    expect(writes.unkeepUnplanned).not.toHaveBeenCalled();
    await p.unmount();
  });

  it("left with a question still open: the answer's _Annuler_ stays, and works", async () => {
    const p = await page(bundle([PURCHASE, BALANCE]));
    await p.press("point-keep");
    await p.becomes(bundle([BALANCE]));
    await land();
    await p.unmount();
    expect(writes.markCheckInDone).not.toHaveBeenCalled();
    await live(() => local.up?.action?.onPress());
    expect(writes.unkeepUnplanned).toHaveBeenCalledWith(PHARMACIE.id);
  });

  it("the week refused: it says why, and the answer can be taken back again", async () => {
    vi.mocked(writes.markCheckInDone).mockRejectedValueOnce(
      new Error("refusé"),
    );
    const p = await page(bundle([PURCHASE]));
    await p.press("point-keep");
    await p.becomes(bundle([]));
    await land();
    const kept = local.up;
    await live(() => local.appState?.("background"));
    await live(() => new Promise((r) => setTimeout(r, 0)));
    expect(local.up?.message).toBe("Error: refusé");
    await live(() => kept?.action?.onPress());
    expect(writes.unkeepUnplanned).toHaveBeenCalledWith(PHARMACIE.id);
    await p.unmount();
  });

  it("nothing to ask on arrival: leaving writes nothing", async () => {
    const p = await page(bundle([]));
    await p.unmount();
    expect(writes.markCheckInDone).not.toHaveBeenCalled();
  });
});

describe("what the page names opens", () => {
  const named = async (
    p: Awaited<ReturnType<typeof page>>,
    label: string | RegExp,
  ) => {
    const found = (await p.look()).findLast(
      (d) =>
        d.props.onPress !== undefined &&
        plain(d.props.accessibilityLabel).match(label),
    );
    if (!found) throw new Error(`nothing to press: ${label}`);
    await live(() => (found.props.onPress as () => void)());
  };
  const PHARMACIE_SCREEN = {
    pathname: "/transaction/[id]",
    params: { id: PHARMACIE.id },
  };

  it("the slip's purchase, and a day's: their operation", async () => {
    const p = await page(bundle([PURCHASE, BALANCE]));
    await named(p, /^Pharmacie, 7 euros 40, Mercredi 9, pas dans ton plan$/);
    expect(local.went).toEqual([PHARMACIE_SCREEN]);
    // Sunday to Wednesday, a day at a time.
    for (let n = 0; n < 5; n++) {
      const days = (await p.byId("point-days")) as {
        onAccessibilityAction: (e: unknown) => void;
      };
      await live(() =>
        days.onAccessibilityAction({
          nativeEvent: { actionName: "decrement" },
        }),
      );
    }
    await named(p, /^Pharmacie, à ranger, 7 euros 40$/);
    expect(local.went).toEqual([PHARMACIE_SCREEN, PHARMACIE_SCREEN]);
    await p.unmount();
  });

  it("a day's purchase held, or TalkBack's _Plus d’actions_: its operation's menu", async () => {
    const p = await page(bundle([PURCHASE]));
    for (let n = 0; n < 5; n++) {
      const days = (await p.byId("point-days")) as {
        onAccessibilityAction: (e: unknown) => void;
      };
      await live(() =>
        days.onAccessibilityAction({
          nativeEvent: { actionName: "decrement" },
        }),
      );
    }
    const row = async () =>
      (await p.look()).findLast(
        (d) =>
          d.props.onPress !== undefined &&
          plain(d.props.accessibilityLabel) ===
            "Pharmacie, à ranger, 7 euros 40",
      )?.props as {
        onLongPress: () => void;
        accessibilityActions: { name: string; label: string }[];
        onAccessibilityAction: (e: unknown) => void;
      };
    const held = await row();
    await live(() => held.onLongPress());
    expect(local.felt).toContain("longPress");
    expect(local.menu).toMatchObject({ id: PHARMACIE.id });
    expect(local.went).toEqual([]);
    await live(() => (local.menu?.onClose as (() => void) | undefined)?.());
    local.menu = null;
    await p.look();
    expect(local.menu).toBeNull();
    const more = await row();
    expect(more.accessibilityActions).toHaveLength(1);
    expect(more.accessibilityActions[0]?.label).toBe("Plus d’actions");
    await live(() =>
      more.onAccessibilityAction({
        nativeEvent: { actionName: more.accessibilityActions[0]?.name },
      }),
    );
    // Deleted there, it offers _Annuler_; the week it settled is done.
    const menu = local.menu as Props | null;
    await live(() => (menu?.onDelete as (() => void) | undefined)?.());
    expect(local.deleted).toEqual([PHARMACIE.id]);
    await p.becomes(bundle([]));
    expect((await p.byId("screen"))?.navIcon).toBe("back");
    await p.unmount();
    expect(writes.markCheckInDone).toHaveBeenCalledTimes(1);
  });

  it("filed from its operation, the last purchase finishes the week too", async () => {
    const p = await page(bundle([PURCHASE]));
    await named(p, /^Pharmacie, 7 euros 40/);
    await p.becomes(bundle([]));
    expect((await p.byId("screen"))?.navIcon).toBe("back");
    await p.unmount();
    expect(writes.markCheckInDone).toHaveBeenCalledTimes(1);
  });

  it("a weekly bar: _Opérations_, on its month", async () => {
    const b = bundle([BALANCE]);
    b.review.weeklyLines = [{ lineId: COURSES, planned: 3500, spent: 3450 }];
    const p = await page(b);
    await p.look();
    const bar = local.bars.at(-1) as {
      view: { panel: { actions: { kind: string; label: string }[] } };
      onAction: (a: unknown) => void;
    };
    expect(bar.view.panel.actions.map((a) => a.label)).toEqual(["Opérations"]);
    bar.onAction(bar.view.panel.actions[0]);
    expect(local.went).toEqual([
      { pathname: "/line/[id]", params: { id: COURSES, month: DEC } },
    ]);
    await p.unmount();
  });

  it("next week's ticket: its line, on the payment's month", async () => {
    sharedMonth.set(month("2026-11"));
    const b = bundle([BALANCE]);
    b.review.dueNextWeek = [
      {
        lineId: X.lines.loyer as Id,
        kind: "bill",
        month: month("2027-01"),
        dueDate: date("2026-12-16"),
        planned: 75000,
        actual: null,
        status: "upcoming",
        automatic: true,
        transactionId: null,
      },
    ];
    const p = await page(b);
    await p.look();
    const view = local.tickets as {
      view: { days: { tickets: unknown[] }[] };
      onTicket: (t: unknown) => void;
    };
    view.onTicket(view.view.days[0]?.tickets[0]);
    expect(sharedMonth.get()).toBe("2027-01");
    expect(local.went).toEqual([
      { pathname: "/plan/line/[id]", params: { id: X.lines.loyer } },
    ]);
    await p.unmount();
  });

  it("a month that ended in the week: _Clôturer novembre_", async () => {
    const none = await page(bundle([BALANCE]));
    expect((await none.text()).some((t) => /est terminé/.test(t))).toBe(false);
    await none.unmount();
    const open = {
      ...DATA,
      closes: DATA.closes.filter((c) => c.month !== "2026-11"),
    };
    const b = bundle([BALANCE]);
    b.review.week = { start: date("2026-11-30"), end: date("2026-12-06") };
    const p = await page(b, open);
    expect(await p.text()).toContain("Novembre est terminé.");
    await named(p, /^Clôturer novembre$/);
    expect(local.went).toEqual([
      { pathname: "/close/[month]", params: { month: "2026-11" } },
    ]);
    await p.unmount();
  });
});

describe("_Nouvelle ligne_ (owner, 23 December)", () => {
  const NEW = tid("new-line") as Id;
  const withNew = {
    ...PURCHASE,
    chips: [...PURCHASE.chips, { lineId: NEW, left: 5000, delta: 740 }],
  };
  /** The form covers the page, then it is back on it. */
  const formClosed = async (
    p: Awaited<ReturnType<typeof page>>,
    after: NonNullable<PointBundle>,
  ) => {
    local.focused = false;
    await live(() => p.look());
    await p.becomes(after);
    local.focused = true;
    await live(() => p.look());
    await live(() => new Promise((r) => setTimeout(r, 0)));
  };

  it("the last tile opens the form on the purchase's month; the line made gets the purchase", async () => {
    sharedMonth.set(month("2026-11"));
    const p = await page(bundle([PURCHASE, BALANCE]));
    await p.press("point-new-line");
    expect(sharedMonth.get()).toBe(DEC);
    expect(local.went).toEqual([
      { pathname: "/plan/line/[id]", params: { id: "new", kind: "spending" } },
    ]);
    noteSaved(NEW);
    await formClosed(p, bundle([withNew, BALANCE]));
    expect(writes.assignLine).toHaveBeenCalledWith(PHARMACIE.id, NEW);
    // Plan still has its outline to show.
    expect(takeSaved()).toBe(NEW);
    await p.unmount();
  });

  it("left without saving, or made for something else: the question stays", async () => {
    noteSaved("saved-before");
    const p = await page(bundle([PURCHASE, BALANCE]));
    await p.press("point-new-line");
    await formClosed(p, bundle([PURCHASE, BALANCE]));
    await p.press("point-new-line");
    noteSaved(tid("a-bill"));
    await formClosed(p, bundle([PURCHASE, BALANCE]));
    expect(writes.assignLine).not.toHaveBeenCalled();
    expect(await p.front()).toContain("Pharmacie");
    await p.unmount();
  });
});
