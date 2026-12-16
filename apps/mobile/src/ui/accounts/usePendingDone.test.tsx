import type { Id } from "@pocket/shared";
import { motion } from "@pocket/tokens";
import { afterEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import type { PendingItem } from "./comptes-model";
import { usePendingDone } from "./usePendingDone";

const mock = vi.hoisted(() => ({
  save: vi.fn(),
  undo: vi.fn(),
  cue: vi.fn(),
  message: vi.fn(),
  reduced: false,
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("../activity/copy", () => ({ ACTIVITY_COPY: { undo: "Annuler" } }));
vi.mock("../plan/pocket-store", () => ({
  localApi: { transfersDone: mock.save, transactionsDelete: mock.undo },
}));
vi.mock("../system/haptics", () => ({ haptic: mock.cue }));
vi.mock("../system/snackbar", () => ({
  useSnackbar: () => ({ show: mock.message }),
}));
vi.mock("../system/useReducedMotion", () => ({
  useReducedMotion: () => mock.reduced,
}));
vi.mock("../settle", () => ({
  settle: (
    p: Promise<unknown>,
    handlers: {
      done?: (v: unknown) => void;
      failed?: () => void;
      always?: () => void;
    } = {},
  ) => p.then(handlers.done, handlers.failed).finally(handlers.always),
}));
const id = "transfer" as Id;
let actions: ReturnType<typeof usePendingDone>;
function Host({ rows = [] }: { rows?: PendingItem[] } = {}) {
  actions = usePendingDone(rows);
  return null;
}
afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});
it.each([false, true])(
  "writes once immediately, without a premature reward (reduced %s)",
  async (reduced) => {
    vi.useFakeTimers();
    mock.reduced = reduced;
    const write = Promise.withResolvers<unknown>();
    mock.save.mockReturnValue(write.promise);
    const view = await mount(<Host />);
    try {
      await live(() => {
        actions.done(id);
        actions.done(id);
      });
      expect(mock.save).toHaveBeenCalledTimes(1);
      expect(mock.cue).not.toHaveBeenCalled();
      expect(actions.confirming.has(id)).toBe(false);
      await live(() => write.resolve({ transaction: { id: "saved" } }));
      expect(mock.cue).toHaveBeenCalledTimes(1);
      expect(mock.message).toHaveBeenCalledTimes(1);
      mock.undo.mockResolvedValue(undefined);
      await live(() => mock.message.mock.calls[0]?.[0].action.onPress());
      expect(actions.confirming.has(id)).toBe(false);
      expect(mock.undo).toHaveBeenCalledWith({ params: { id: "saved" } });
    } finally {
      await view.unmount();
    }
    expect(vi.getTimerCount()).toBe(0);
  },
);
it("can retry a refusal and a navigation cannot swallow a pending write", async () => {
  mock.reduced = false;
  mock.save
    .mockRejectedValueOnce(new Error())
    .mockReturnValueOnce(new Promise(() => {}));
  const view = await mount(<Host />);
  await live(() => actions.done(id));
  expect(mock.cue).not.toHaveBeenCalled();
  await live(() => actions.done(id));
  await view.unmount();
  expect(mock.save).toHaveBeenCalledTimes(2);
});

it("keeps the original position through a store refresh, then drops the inert row", async () => {
  vi.useFakeTimers();
  const row = { id } as PendingItem;
  const first = { id: "first" } as PendingItem;
  const write = Promise.withResolvers<unknown>();
  mock.save.mockReturnValue(write.promise);
  const view = await mount(<Host rows={[first, row]} />);
  try {
    await live(() => actions.done(id));
    await view.rerender(<Host rows={[first]} />);
    expect(actions.rows).toEqual([first, row]);
    expect(actions.busy.has(id)).toBe(true);
    expect(actions.confirming.has(id)).toBe(false);
    await live(() => write.resolve({ transaction: { id: "saved" } }));
    expect(actions.confirming.has(id)).toBe(true);
    await live(() =>
      vi.advanceTimersByTime(motion.web.effectsDefault.duration),
    );
    expect(actions.rows).toEqual([first, row]);
    await live(() => vi.advanceTimersByTime(motion.web.exit.duration));
    expect(actions.rows).toEqual([first]);
    expect(actions.busy.has(id)).toBe(false);
  } finally {
    await view.unmount();
  }
});
