import {
  type ComptesView,
  comptesRead,
  COMPTES_COPY as copy,
  type Id,
  stackSlips,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { device, render } from "@/test/native-host";
import { choose, drawn, motionOff, named, press } from "../objects/testing";
import { ComptesPocket } from "./ComptesPocket";

const ui = vi.hoisted(() => ({
  open: vi.fn(),
  create: vi.fn(),
  sheet: vi.fn(),
  saved: vi.fn(),
  submit: vi.fn(),
  retry: vi.fn(),
  failure: null as {
    id: Id;
    action: "done" | "ignore";
    message: string;
  } | null,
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
vi.mock("./routes", () => ({ openAccount: ui.open }));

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
    onSaved={ui.saved}
    onCreateAccount={ui.create}
    onSheet={ui.sheet}
    saved={null}
  />
);
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => fn());
  ui.failure = null;
  drawn.length = 0;
  motionOff.current = true;
  device.fontScale = 1;
});

it("has a single page without dots, opens each account, concludes only a group and leaves the blue inert", () => {
  const tree = render(pocket());
  expect(tree.nodes.some((n) => n.text === view.everyday.conclusion)).toBe(
    true,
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
  ui.submit.mockResolvedValue(false);
  const root = await mount(pocket());
  press(named(copy.retry));
  expect(ui.retry).toHaveBeenCalledOnce();
  await live(() => choose(named(words(pending)), copy.ignore));
  expect(ui.submit).toHaveBeenCalledExactlyOnceWith(id, "ignore", {
    title: pending.title,
    detail: pending.detail,
  });
  await root.unmount();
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
