// _Tester un achat_ on the phone (home redesign H3): nothing is kept until
// one of its two buttons, and each runs once for one opening.
import type { IsoDate, MonthKey } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { type ReactNode, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { changeDiscovery, readDiscovery } from "../discover/device-record";
import { emptyStore, type WorldStore, worldStore } from "./test-store";

type Props = Record<string, unknown>;
const at = vi.hoisted(() => ({
  world: null as WorldStore | null,
  went: [] as unknown[],
  said: [] as { message: string; action?: { onPress: () => void } }[],
  closed: 0,
  body: null as Props | null,
  actions: null as Props | null,
  keys: null as Props | null,
  /** Every answer drawn. */
  views: [] as unknown[],
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("expo-router", () => ({
  router: { push: (to: unknown) => at.went.push(to) },
}));
vi.mock("expo-network", () => ({ useNetworkState: () => ({}) }));
vi.mock("@/data/local-store/device", () => ({
  localController: () => at.world?.controller,
  setLocalSession: () => {},
}));
vi.mock("@/data/today", async (real) => ({
  ...(await real<typeof import("@/data/today")>()),
  deviceToday: () => "2026-12-10",
}));
vi.mock("../objects", () => ({
  PurchaseBody: (p: Props) => {
    at.body = p;
    at.views.push(p.view);
    return null;
  },
  PurchaseActions: (p: Props) => {
    at.actions = p;
    return null;
  },
}));
vi.mock("../add/Keypad", () => ({ KeyFace: () => null, BackKey: () => null }));
vi.mock("../system/useReducedMotion", () => ({ useReducedMotion: () => true }));
vi.mock("../theme", () => ({ useTheme: () => ({}) }));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/Reveal", () => ({ Reveal: () => null }));
vi.mock("../system/FormError", () => ({ FormError: () => null }));
vi.mock("../system/FormSheet", () => ({
  FormSheet: (p: {
    onClose: () => void;
    action: (close: () => void) => ReactNode;
    keypad: (bottom: number) => { props: Props };
    children: ReactNode;
  }) => {
    at.keys = p.keypad(0).props;
    return [p.children, p.action(p.onClose)];
  },
}));
vi.mock("../system/AddButtonSecond", async () => {
  const { sessionStore } = await import("../session-store");
  return { testPurchase: sessionStore(null) };
});
vi.mock("../system/snackbar", () => ({
  useSnackbar: () =>
    useState({
      show: (s: (typeof at.said)[number]) => at.said.push(s),
    })[0],
}));

const { PurchaseHost } = await import("./PurchaseSheet");
const { writes } = await import("./writes");
const { testPurchase } = await import("../system/AddButtonSecond");
const { focusedTab } = await import("../bars/chrome-store");
const { homeMonth } = await import("./purchase");
const { onceForm, purchasePrefill, threeForm } = await import(
  "../plan/purchase-prefill"
);
const { emptyInstalmentForm } = await import("../plan/instalment-form");
const { validateLineForm } = await import("../plan/line-form");

const plain = (s: unknown) => String(s).replace(/[  ]/g, " ");
const DEC = "2026-12" as MonthKey;
const rows = () =>
  (at.world?.store.state.all("transaction") ?? []).filter(
    (t) => t.deletedAt === null,
  );
const run = (name: string, ...args: unknown[]) =>
  live(() => {
    const all = { ...at.body, ...at.actions } as Record<
      string,
      (...a: unknown[]) => void
    >;
    all[name]?.(...args);
  });
/** Waits for what a write brings, however slow the Mac is. */
const until = (check: () => void) =>
  live(() => vi.waitFor(check, { timeout: 4_000 }));

const type = (key: string) =>
  live(() => {
    const onKey = at.keys?.onKey as ((k: string) => void) | undefined;
    onKey?.(key);
  });

async function opened(amount: number) {
  const root = await mount(<PurchaseHost />);
  await live(() => testPurchase.get()?.());
  for (const digit of String(amount / 100)) await type(digit);
  return root;
}

beforeEach(async () => {
  at.world = await worldStore("2026-12-10" as IsoDate);
  at.went.length = 0;
  at.said.length = 0;
  at.body = null;
  at.actions = null;
  at.views.length = 0;
  focusedTab.set("index");
  homeMonth.set(DEC);
  purchasePrefill.done();
});

describe("_Tester un achat_", () => {
  it("is offered with a budget only", async () => {
    const root = await mount(<PurchaseHost />);
    expect(testPurchase.get()).not.toBeNull();
    await root.unmount();
    expect(testPurchase.get()).toBeNull();
    at.world = await emptyStore("2026-12-10" as IsoDate);
    const none = await mount(<PurchaseHost />);
    expect(testPurchase.get()).toBeNull();
    await none.unmount();
  });

  it("_C’est déjà acheté_, pressed twice, logs once, hors plan; _Annuler_ takes it back", async () => {
    const before = rows().length;
    const root = await opened(55000);
    const onBought = at.actions?.onBought as () => void;
    await live(() => {
      onBought();
      onBought();
    });
    await until(() => expect(at.said).toHaveLength(1));
    expect(rows()).toHaveLength(before + 1);
    expect(rows().find((t) => t.amount === 55000)).toMatchObject({
      type: "expense",
      lineId: null,
      date: "2026-12-10",
      accountId: X.accounts.compteCourant,
    });
    expect(at.said.map((s) => plain(s.message))).toEqual(["550 € hors plan"]);
    at.said[0]?.action?.onPress();
    await until(() => expect(rows()).toHaveLength(before));
    expect(rows()).toHaveLength(before);
    await root.unmount();
  });

  it("a paste types in the amount; a refused one buys and plans nothing until an edit (KD3)", async () => {
    const before = rows().length;
    const root = await opened(12);
    // What `AmountEntry` does with a paste of _550_.
    await run("onKey", "clear");
    for (const key of ["5", "5", "0"]) await run("onKey", key);
    expect(at.body?.text).toBe("550");
    await run("onRefused", "Un montant, comme 12,50");
    expect(at.body?.refused).toBe("Un montant, comme 12,50");
    expect(at.actions?.view).toMatchObject({ ready: false });
    await run("onBought");
    await run("onAdd");
    // Nothing to wait for: time for a write that shouldn't come.
    await live(() => new Promise((r) => setTimeout(r, 40)));
    expect(rows()).toHaveLength(before);
    expect(at.went).toEqual([]);
    await type("back");
    expect(at.body?.refused).toBeNull();
    expect(at.actions?.view).toMatchObject({ ready: true });
    await root.unmount();
  });

  it("the answer stays what it was while the purchase is saved", async () => {
    const root = await opened(55000);
    const answer = at.body?.view;
    at.views.length = 0;
    await run("onBought");
    await until(() => expect(at.said).toHaveLength(1));
    expect(at.views.length).toBeGreaterThan(0);
    for (const view of at.views) expect(view).toEqual(answer);
    await root.unmount();
  });

  it("a refused _Annuler_ says so", async () => {
    const root = await opened(55000);
    await run("onBought");
    await until(() => expect(at.said).toHaveLength(1));
    const refuse = vi
      .spyOn(writes, "deleteTransaction")
      .mockRejectedValueOnce(new Error("no"));
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    at.said[0]?.action?.onPress();
    await until(() => expect(at.said).toHaveLength(2));
    expect(at.said).toHaveLength(2);
    refuse.mockRestore();
    await root.unmount();
  });

  it("_Ajouter au plan_ opens the line's form: the price, once, this month", async () => {
    const root = await opened(55000);
    await run("onAdd");
    expect(at.went).toEqual([
      { pathname: "/plan/line/[id]", params: { id: "new" } },
    ]);
    const fill = purchasePrefill.get("once");
    expect(purchasePrefill.get("three")).toBeNull();
    if (!fill) throw new Error("no prefill");
    const form = onceForm(fill);
    expect(form).toMatchObject({
      amount: 55000,
      kind: "spending",
      frequency: "once",
      startMonth: DEC,
      name: "",
    });
    expect(rows().some((t) => t.amount === 55000)).toBe(false);
    await root.unmount();
  });

  it("_En 3 fois_ opens the instalments, three from this month; away from now it starts on _En janvier_", async () => {
    homeMonth.set("2027-01" as MonthKey);
    const root = await opened(55000);
    await run("onWhen", "three");
    await run("onAdd");
    expect(at.went).toEqual(["/plan/instalment/new"]);
    const fill = purchasePrefill.get("three");
    if (!fill) throw new Error("no prefill");
    expect(
      threeForm(
        emptyInstalmentForm({ current: DEC, defaultAccountId: null }),
        fill,
      ),
    ).toMatchObject({
      total: 55000,
      count: "3",
      firstMonth: DEC,
      dueDay: "10",
      accountId: X.accounts.compteCourant,
    });
    await root.unmount();

    const again = await opened(55000);
    await run("onAdd");
    expect(purchasePrefill.get("once")?.month).toBe("2027-01");
    await again.unmount();
  });

  it("the form then asks for a name and a group", () => {
    const checked = validateLineForm(
      onceForm({ kind: "once", amount: 55000, month: DEC, accountId: null }),
    );
    expect(checked).toMatchObject({
      errors: { name: expect.any(String), groupId: expect.any(String) },
    });
  });
});

it("an amount that has its answer is a purchase tested", async () => {
  changeDiscovery((r) => ({ ...r, tried: [] }));
  const root = await mount(<PurchaseHost />);
  await live(() => testPurchase.get()?.());
  expect(readDiscovery().tried).toEqual([]);
  await type("5");
  await until(() => expect(readDiscovery().tried).toEqual(["test"]));
  await root.unmount();
});
