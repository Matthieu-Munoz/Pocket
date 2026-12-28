import {
  type ComptesView,
  comptesRead,
  COMPTES_COPY as copy,
  DISCOVERY_EMPTY,
  type DiscoverySlip,
  discoverySlip,
  type Id,
  stackSlips,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, render } from "@/test/native-host";
import { readDiscovery } from "../discover/device-record";
import {
  choose,
  drawn,
  motionOff,
  named,
  press,
  timed,
} from "../objects/testing";
import { ComptesPocket } from "./ComptesPocket";

const ui = vi.hoisted(() => ({
  open: vi.fn(),
  create: vi.fn(),
  sheet: vi.fn(),
  submit: vi.fn(),
  retry: vi.fn(),
  newPot: vi.fn(),
  /** What `useDiscoverySlip` answers, and what it was asked. */
  slip: null as DiscoverySlip | null,
  asked: {} as Record<string, unknown>,
  failure: null as {
    id: Id;
    action: "done" | "ignore";
    message: string;
  } | null,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ focused: true, chosen: true }),
  useBackNow: () => () => false,
}));
vi.mock("react-native", () =>
  import("../objects/testing").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({
  useFocusEffect: () => {},
  useIsFocused: () => true,
}));
vi.mock("react-native-reanimated", () =>
  import("../objects/testing").then((m) => m.reanimated()),
);
vi.mock("react-native-svg", async () => {
  const { svg, reactNative } = await import("../objects/testing");
  return { ...svg, Circle: reactNative.View };
});
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../system/OverflowMenu", () => ({ OverflowMenu: () => null }));
vi.mock("../system/haptics", () => ({ haptic: vi.fn() }));
vi.mock("../system/Button", async () => {
  const { reactNative } = await import("../objects/testing");
  return {
    Button: (props: Record<string, unknown>) => (
      <reactNative.Pressable
        {...props}
        accessibilityLabel={props.accessibilityLabel ?? props.label}
      />
    ),
  };
});
vi.mock("../plan/useOnline", () => ({ writeErrorMessage: () => "" }));
vi.mock("../theme", async () => {
  const { themeFor } = await import("../theme-map");
  return { useTheme: () => themeFor("light") };
});
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => motionOff.current,
}));
vi.mock("../system/InfoSheet", async () => {
  const { reactNative } = await import("../objects/testing");
  return {
    InfoSheet: ({
      title,
      children,
      onClose,
    }: {
      title: string;
      children: (close: (after: () => void) => void) => ReactNode;
      onClose: () => void;
    }) => (
      <reactNative.View accessibilityLabel={title}>
        {children((after) => {
          onClose();
          after();
        })}
      </reactNative.View>
    ),
  };
});
vi.mock("./account-sheet-save", () => ({
  usePendingTransfer: () => ({
    submit: ui.submit,
    error: ui.failure,
    retry: ui.retry,
    isBusy: () => false,
  }),
}));
vi.mock("./routes", () => ({ openAccount: ui.open, openNewPot: ui.newPot }));
vi.mock("../discover/use-discovery-slip", () => ({
  useDiscoverySlip: (asked: Record<string, unknown>) => {
    ui.asked = asked;
    return ui.slip;
  },
}));
vi.mock("../discover/slip-sheet", () => ({
  useSlipSheet: () => ({ more: ui.sheet, sheet: null }),
}));

const view = comptesRead(stateFromWorld(W), W.today);
const warning = comptesRead(
  stateFromWorld({
    ...W,
    lines: W.lines.map((l) =>
      l.id === X.lines.electricite ? { ...l, amount: 148236 } : l,
    ),
  }),
  W.today,
);
const slip = view.slips.front;
const low = warning.slips.front;
const { lead, others } = view.everyday;
if (
  slip?.key !== "transfer" ||
  !low ||
  low.key !== "low" ||
  !lead ||
  !others[0]
)
  throw Error("missing accounts");
const pending = slip;
const main = lead;
const row = others[0];
const first = low;
const id = X.pendingTransfers.voyageBilletsDeTrain;
const words = (s: typeof first | typeof pending) => `${s.title}, ${s.detail}`;
const pocket = (data: ComptesView = view) => (
  <ComptesPocket
    view={data}
    readerRef={{ current: null }}
    onCreateAccount={ui.create}
    onSheet={ui.sheet}
  />
);
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => fn());
  ui.failure = null;
  ui.slip = null;
  drawn.length = 0;
  timed.length = 0;
  motionOff.current = true;
  device.fontScale = 1;
});

it("has a single page without dots, opens each account, concludes only a group and leaves the blue inert", () => {
  const tree = render(pocket());
  expect(tree.nodes.some((n) => n.text === "Comptes")).toBe(false);
  // The foot's total keeps its U+202F in a widened span of its own (AS-01b),
  // so the figure's own words are the total without it.
  const figure = view.everyday.total?.text ?? "";
  const total = tree.text(figure.replaceAll("\u202F", ""));
  expect(total.style.fontFamily).toBe("PocketNum-SemiBold");
  expect(total.style.fontSize).toBe(14);
  expect(total.style.lineHeight).toBe(20);
  if (figure.includes("\u202F"))
    expect(
      tree.nodes.some(
        (n) =>
          n.parent === total.id &&
          n.text === "\u202F" &&
          Number(n.style.letterSpacing) > 0,
      ),
    ).toBe(true);
  expect(figure + tree.parentOf(total).text).toBe(view.everyday.conclusion);
  // TalkBack reads the total from its cents, not the shown string (AS-01b).
  const spoken = view.everyday.total?.spoken ?? "";
  expect(spoken).not.toBe("");
  expect(tree.parentOf(total).props.accessibilityLabel).toBe(
    `${spoken}${(view.everyday.conclusion ?? "").slice(figure.length)}`,
  );
  expect(
    tree.nodes.some((n) =>
      String(n.props.accessibilityLabel).includes("page 1 sur"),
    ),
  ).toBe(false);
  press(named(main.spoken));
  press(named(row.spoken));
  expect(ui.open.mock.calls).toEqual([[main.id], [row.id]]);
  const one = render(
    pocket({
      ...view,
      everyday: { lead: main, others: [], total: null, conclusion: null },
    }),
  );
  expect(one.nodes.some((n) => n.text.includes("en tout"))).toBe(false);
  expect(one.nodes.filter((n) => n.props.onPress)).toHaveLength(3);
});

it.each([1, 1.3, 2])(
  "sizes the single-amount rows and exposes their spoken balances at %s×",
  (scale) => {
    device.fontScale = scale;
    const tree = render(pocket());
    const amount = tree.text(row.today);
    expect(amount.style.fontSize).toBe(17);
    expect(named(row.spoken).accessibilityRole).toBe("button");
    const name = tree.text(row.name);
    expect(tree.parentOf(name).style.flexDirection).toBe(
      scale >= 1.3 ? "column" : "row",
    );
  },
);

it.each(["done", "ignore"] as const)(
  "holds the sheet’s %s until the native result and only moves a confirmed slip",
  async (action) => {
    motionOff.current = false;
    vi.useFakeTimers();
    const review = Promise.withResolvers<"done" | "ignore" | false>();
    ui.sheet.mockReturnValueOnce(review.promise);
    const root = await mount(pocket());
    try {
      await live(() => press(named(words(pending))));
      await root.rerender(
        pocket({
          ...view,
          slips: { ...stackSlips([]), focusId: view.slips.focusId },
        }),
      );
      expect(named(pending.spoken).loading).toBe(false);
      expect(timed).toHaveLength(0);
      await live(() => review.resolve(action));
      expect(timed).toHaveLength(action === "done" ? 1 : 0);
      expect(ui.submit).not.toHaveBeenCalled();
    } finally {
      await root.unmount();
      vi.useRealTimers();
    }
  },
);

it("offers account creation without opening a blank balance", () => {
  render(
    pocket({
      ...view,
      line: null,
      everyday: { lead: null, others: [], total: null, conclusion: null },
    }),
  );
  press(named(copy.addAccount));
  expect(ui.create).toHaveBeenCalledOnce();
  expect(ui.open).not.toHaveBeenCalled();
});

it("separates the warning’s account link and proposed transfer and opens Voir when no source exists", async () => {
  const root = await mount(pocket(warning));
  press(named(words(first)));
  expect(ui.open).toHaveBeenCalledWith(first.accountId);
  await live(() => press(named(first.spoken)));
  expect(ui.sheet).toHaveBeenCalledWith({
    kind: "transfer",
    draft: first.action,
  });
  const see = {
    ...first,
    button: "Voir",
    spoken: "Voir le compte",
    action: { kind: "account" as const, id: first.accountId },
  };
  await root.rerender(
    pocket({
      ...warning,
      slips: { ...stackSlips([see]), focusId: view.slips.focusId },
    }),
  );
  await live(() => press(named(see.spoken)));
  expect(ui.open).toHaveBeenCalledTimes(2);
  expect(ui.submit).not.toHaveBeenCalled();
  await root.unmount();
});

it("opens the pending sheet from the words, holds a single save, and checks the amount shown before confirming", async () => {
  const root = await mount(pocket());
  press(named(words(pending)));
  expect(ui.sheet).toHaveBeenCalledWith({ kind: "pending", id });
  const result = Promise.withResolvers<boolean>();
  ui.submit.mockReturnValueOnce(result.promise);
  await live(() => press(named(pending.spoken)));
  await live(() => press(named(pending.spoken)));
  expect(ui.submit).toHaveBeenCalledExactlyOnceWith(id, "done", {
    title: pending.title,
    detail: pending.detail,
  });
  expect(named(pending.spoken).loading).toBe(true);
  await live(() => result.resolve(false));
  expect(named(pending.spoken).loading).toBe(false);
  await root.unmount();
});

it("keeps a failed confirmation available and routes TalkBack ignore to the same guard", async () => {
  ui.failure = { id, action: "done", message: "Échec" };
  ui.retry.mockResolvedValueOnce(false);
  ui.submit.mockResolvedValue(false);
  const root = await mount(pocket());
  await live(() => press(named(copy.retry)));
  expect(ui.retry).toHaveBeenCalledOnce();
  await live(() => choose(named(words(pending)), copy.ignore));
  expect(ui.submit).toHaveBeenCalledExactlyOnceWith(id, "ignore", {
    title: pending.title,
    detail: pending.detail,
  });
  await root.unmount();
});

it("only retries the visible failed slip through the stack, then retires it after success", async () => {
  motionOff.current = false;
  vi.useFakeTimers();
  ui.failure = { id, action: "done", message: "Échec" };
  const result = Promise.withResolvers<boolean>();
  ui.retry.mockReturnValueOnce(result.promise);
  const other = {
    ...pending,
    id: "transfer:other",
    action: { ...pending.action, id: "other" as Id },
    title: "Autre",
    spoken: "Confirmer autre",
  };
  const screen = await mount(
    pocket({
      ...view,
      slips: { ...stackSlips([pending, other]), focusId: view.slips.focusId },
    }),
  );
  try {
    const stale = named(copy.retry);
    const namedOrOther = named(other.title);
    drawn.length = 0;
    await live(() => press(namedOrOther));
    expect(drawn.some((d) => d.props.accessibilityLabel === copy.retry)).toBe(
      false,
    );
    await live(() => press(stale));
    expect(ui.retry).not.toHaveBeenCalled();
    await live(() => press(named(pending.title)));
    await live(() => {
      press(named(copy.retry));
      press(named(copy.retry));
    });
    expect(ui.retry).toHaveBeenCalledOnce();
    expect(named(pending.spoken).loading).toBe(true);
    ui.failure = null;
    await screen.rerender(
      pocket({
        ...view,
        slips: { ...stackSlips([other]), focusId: view.slips.focusId },
      }),
    );
    expect(timed).toHaveLength(0);
    await live(() => result.resolve(true));
    expect(timed).toHaveLength(1);
    await live(() => vi.advanceTimersByTimeAsync(150));
    expect(named(other.spoken)).toBeDefined();
  } finally {
    await screen.unmount();
    vi.useRealTimers();
  }
});

it("opens all slips from the overflow count and closes that sheet before a detail opens", async () => {
  const extras = [1, 2, 3].map((i) => ({
    ...pending,
    id: `transfer:${i}`,
    title: `Virement ${i}`,
    action: { ...pending.action, id: String(i) as Id },
  }));
  const root = await mount(
    pocket({
      ...view,
      slips: {
        ...stackSlips([pending, ...extras]),
        focusId: view.slips.focusId,
      },
    }),
  );
  await live(() => press(named("et 2 autres")));
  expect(named(copy.todo)).toBeDefined();
  const button = named(/^Virement 3,/);
  await live(() => {
    press(button);
    press(button);
  });
  expect(ui.sheet).toHaveBeenCalledOnce();
  expect(ui.sheet).toHaveBeenCalledWith({ kind: "pending", id: "3" });
  await root.unmount();
});

describe("a discovery slip (onboarding round, decision 12)", () => {
  const facts = {
    setupDoneAt: "2027-01-10T09:00:00.000Z",
    expense: false,
    monthChanged: false,
    savingsAccount: true,
    pot: false,
    closedMonth: false,
  };
  const discovery = (pot: boolean) => {
    const found = discoverySlip({
      screen: "accounts",
      record: DISCOVERY_EMPTY,
      facts: { ...facts, pot },
      today: "2027-01-11" as never,
    });
    if (!found) throw Error("no slip");
    return found;
  };
  const alone = {
    ...view,
    slips: { ...stackSlips([]), focusId: view.slips.focusId },
  } as ComptesView;

  it("waits behind what there is to do, and comes to the front when chosen", async () => {
    ui.slip = discovery(true);
    const root = await mount(pocket());
    expect(ui.asked).toMatchObject({ screen: "accounts", unable: null });
    expect((ui.asked.waiting as unknown[]).length).toBe(view.slips.all.length);
    expect(named(words(pending))).toBeDefined();
    await live(() => press(named(ui.slip?.title ?? "")));
    expect(named(ui.slip.spoken)).toBeDefined();
    await root.unmount();
  });

  it("_Compris_ puts it away for good", async () => {
    ui.slip = discovery(true);
    const root = await mount(pocket(alone));
    await live(() => press(named(ui.slip?.spoken ?? "")));
    expect(readDiscovery().away).toEqual(["day"]);
    expect(ui.submit).not.toHaveBeenCalled();
    await root.unmount();
  });

  it("_Créer_ opens a new pot and leaves the slip; its words open _Plus tard_", async () => {
    ui.slip = discovery(false);
    const root = await mount(pocket(alone));
    await live(() => press(named(ui.slip?.spoken ?? "")));
    expect(ui.newPot).toHaveBeenCalledOnce();
    expect(named(ui.slip.spoken)).toBeDefined();
    await live(() => press(named(/^Un projet en tête/)));
    expect(ui.sheet).toHaveBeenCalledWith(ui.slip);
    await root.unmount();
  });

  it("doesn't teach a line that isn't there", () => {
    render(pocket({ ...alone, line: null }));
    expect(ui.asked.unable).toBe("day");
  });

  it("in the list, _Compris_'s slip comes to the front when chosen", async () => {
    ui.slip = discovery(true);
    const extras = [1, 2, 3].map((i) => ({
      ...pending,
      id: `transfer:${i}`,
      title: `Virement ${i}`,
      action: { ...pending.action, id: String(i) as Id },
    }));
    const root = await mount(
      pocket({
        ...view,
        slips: { ...stackSlips(extras), focusId: view.slips.focusId },
      }),
    );
    await live(() => press(named("et 2 autres")));
    await live(() => press(named(new RegExp(`^${ui.slip?.title},`))));
    drawn.length = 0;
    await root.rerender(
      pocket({
        ...view,
        slips: { ...stackSlips(extras), focusId: view.slips.focusId },
      }),
    );
    expect(named(ui.slip.spoken)).toBeDefined();
    await root.unmount();
  });
});
