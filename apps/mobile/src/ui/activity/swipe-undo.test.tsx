// A row swiped away, another screen opened before the list put its room away,
// then _Annuler_: the operation comes back with its row in view.
import type { Transaction } from "@pocket/shared";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { drawn, isDriven, phone, reset } from "@/test/motion-host";
import { flatten } from "@/test/native-host";
import { noteOwnChange } from "../own-change";

const screen = vi.hoisted(() => ({ focused: true, chosen: true }));
const local = vi.hoisted(() => ({
  undo: null as null | (() => void),
  undoes: () => Promise.resolve(),
}));
vi.mock("react-native", () =>
  import("@/test/motion-host").then((m) => m.reactNative),
);
vi.mock("react-native-reanimated", () =>
  import("@/test/motion-host").then((m) => ({
    ...m.reanimated,
    useAnimatedReaction: () => {},
    withSequence: (...v: unknown[]) => v.at(-1),
  })),
);
vi.mock("react-native-worklets", () => ({ scheduleOnRN: () => {} }));
vi.mock("react-native-gesture-handler", () => ({
  GestureDetector: ({ children }: { children: unknown }) => children,
  usePanGesture: () => ({}),
  GestureStateManager: {},
}));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => phone.reduced,
}));
vi.mock("../system/screen-shown", () => ({
  useScreenShown: () => ({ ...screen }),
  useBackNow: () => () => false,
}));
vi.mock("../system/haptics", () => ({ haptic: () => {} }));
vi.mock("../system/Icon", () => ({ Icon: () => null }));
vi.mock("../theme", () => ({ useTheme: () => ({ colors: {}, pocket: {} }) }));
vi.mock("./OperationMenu", () => ({ OperationMenu: () => null }));
vi.mock("./TransactionRow", () => ({ TransactionRow: () => null }));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({
    show: (s: { action: { onPress: () => void } }) => {
      local.undo = s.action.onPress;
    },
  }),
}));
vi.mock("./detail", () => ({
  deletedMessage: () => "",
  swipeCrossing: () => null,
}));
vi.mock("../settle", () => ({
  settle: (
    write: Promise<unknown>,
    on: { done?: () => void; failed?: () => void } = {},
  ) => void write.then(on.done, on.failed ?? (() => {})),
}));
vi.mock("../home/writes", () => ({
  writes: {
    deleteTransaction: () => Promise.resolve(),
    undoDelete: () => local.undoes(),
  },
}));

const { RowMotion } = await import("../system/RowMotion");
const { SwipeAction } = await import("./SwipeRow");
const { useDelete } = await import("./useDelete");

const tx = { id: "tx" } as Transaction;
let remove = () => {};
function List({ there }: { there: boolean }) {
  const drop = useDelete();
  return (
    <RowMotion scope="m">
      {there ? (
        <SwipeAction key="tx" onAction={(restore) => drop(tx, restore)}>
          {(away) => {
            remove = away;
            return null;
          }}
        </SwipeAction>
      ) : null}
    </RowMotion>
  );
}
/** The swiped row's own frame. */
const row = () =>
  flatten(drawn.filter((d) => d.type === "Animated.View")[1]?.props.style);

beforeEach(() => {
  vi.useFakeTimers();
  vi.advanceTimersByTime(1000);
  reset();
  Object.assign(screen, { focused: true, chosen: true });
  local.undo = null;
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
});

/** Swiped away with a detail opened over the list before the row is gone. */
async function deletedUnderADetail() {
  const root = await mount(<List there />);
  for (const d of [...drawn])
    (d.props.onLayout as undefined | ((e: object) => void))?.({
      nativeEvent: { layout: { x: 0, y: 0, width: 300, height: 56 } },
    });
  await live(() => remove());
  screen.focused = false;
  await root.rerender(<List there />);
  await live(() => vi.advanceTimersByTimeAsync(150));
  noteOwnChange();
  await root.rerender(<List there={false} />);
  await live(() => vi.advanceTimersByTimeAsync(2000));
  return root;
}

it("a row has its exit's style from its first removal on, and keeps it", async () => {
  const frame = () =>
    isDriven(
      drawn.filter((d) => d.type === "Animated.View").at(-2)?.props ?? {},
    );
  const root = await mount(<List there />);
  expect(frame()).toBe(false);
  await live(() => remove());
  expect(frame()).toBe(true);
  await live(() => vi.advanceTimersByTimeAsync(150));
  await live(() => local.undo?.());
  expect(frame()).toBe(true);
  await root.unmount();
});

it("_Annuler_ brings the row back in view", async () => {
  const root = await deletedUnderADetail();
  await live(() => local.undo?.());
  noteOwnChange();
  await root.rerender(<List there />);
  screen.focused = true;
  drawn.length = 0;
  await root.rerender(<List there />);
  await live(() => vi.advanceTimersByTimeAsync(2000));
  expect(row()).toMatchObject({ opacity: 1 });
  expect(row().height).toBeUndefined();
  await root.unmount();
});

it("a refused _Annuler_ leaves it away", async () => {
  local.undoes = () => Promise.reject(new Error("refusé"));
  const root = await deletedUnderADetail();
  drawn.length = 0;
  await live(() => local.undo?.());
  await root.rerender(<List there={false} />);
  expect(row()).toMatchObject({ opacity: 0, height: 0 });
  local.undoes = () => Promise.resolve();
  await root.unmount();
});
