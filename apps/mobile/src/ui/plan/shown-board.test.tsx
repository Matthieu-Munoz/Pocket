// Whose change a new board is (motion round, M4), over the real store: what
// the person does here moves, even when it shows only once an editor has
// gone; what a sync brings only fades.

import {
  type Cents,
  type IsoDate,
  type MonthKey,
  planBoard,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { useMemo } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { live, mount } from "@/test/live-render";
import { type WorldStore, worldStore } from "../home/test-store";

const at = vi.hoisted(() => ({ world: null as WorldStore | null }));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("@/data/local-store/device", () => ({
  localController: () => at.world?.controller,
}));

const { usePlanInput, noteSaved } = await import("./board-data");
const { localApi } = await import("./pocket-store");
const { useShownBoard } = await import("./shown-board");

const DEC = "2026-12" as MonthKey;
const today = "2026-12-10" as IsoDate;
type Seen = { amount: number | undefined; own: boolean; saved: string | null };
let seen: Seen;

function Plan({ focused = true, chosen = true }) {
  const input = usePlanInput(W.rules, today, DEC);
  const board = useMemo(
    () => (input ? planBoard(input, today) : null),
    [input],
  );
  const shown = useShownBoard(board, DEC, { focused, chosen });
  seen = {
    amount: (shown.board?.sections ?? [])
      .flatMap((s) => s.clusters)
      .flatMap((c) => c.rows)
      .find((r) => r.line.id === line)?.line.amount,
    own: shown.own,
    saved: shown.saved?.id ?? null,
  };
  return null;
}

/** Longer than a change is "now" (`own-change`). */
const later = () => live(() => new Promise((r) => setTimeout(r, 130)));
const line = X.lines.cadeaux;
const plan = (amount: number) =>
  localApi.linesPatch({
    params: { id: line },
    body: { amount: amount as Cents },
  });
/** As a pull does it: the screens are told, no `beforeEmit`. */
const pulled = () =>
  at.world?.store.run({
    type: "line.patch",
    id: line,
    body: { amount: 7000 as Cents },
  });

beforeEach(async () => {
  at.world = await worldStore(today);
  await new Promise((r) => setTimeout(r, 130));
});

it("a tap on the board and its undo are the person's own", async () => {
  const root = await mount(<Plan />);
  const before = seen.amount ?? 0;
  expect(seen.own).toBe(false);
  await live(() => plan(9000));
  expect(seen).toMatchObject({ amount: 9000, own: true });
  await later();
  await live(() => plan(before));
  expect(seen).toMatchObject({ amount: before, own: true });
  await root.unmount();
});

it("a pull isn't, even after an own change", async () => {
  const root = await mount(<Plan />);
  await live(() => plan(9000));
  expect(seen.own).toBe(true);
  await later();
  await live(pulled);
  expect(seen).toMatchObject({ amount: 7000, own: false });
  await root.unmount();
});

it("a refused write changes nothing, nor whose the next change is", async () => {
  const root = await mount(<Plan />);
  const before = seen.amount;
  await live(() =>
    localApi
      .linesArchive({ params: { id: "01939a00-0000-7000-8000-0000000000aa" } })
      .catch(() => {}),
  );
  expect(seen).toMatchObject({ amount: before, own: false });
  await live(pulled);
  expect(seen.own).toBe(false);
  await root.unmount();
});

it("a save under an editor shows on return, long after, still the person's own, once", async () => {
  const root = await mount(<Plan focused={false} />);
  await live(() => plan(9000));
  noteSaved(line);
  await later();
  expect(seen.amount).not.toBe(9000);
  await root.rerender(<Plan />);
  expect(seen).toMatchObject({ amount: 9000, own: true, saved: line });
  // Away and back with nothing done: nothing is left to move.
  await root.rerender(<Plan focused={false} />);
  await root.rerender(<Plan />);
  expect(seen).toMatchObject({ own: false, saved: null });
  await root.unmount();
});

it("a pull under an editor is a pull on return", async () => {
  const root = await mount(<Plan focused={false} />);
  await live(pulled);
  await root.rerender(<Plan />);
  expect(seen).toMatchObject({ amount: 7000, own: false });
  await root.unmount();
});

it("what is done on another tab is simply there", async () => {
  const root = await mount(<Plan focused={false} chosen={false} />);
  await live(() => plan(9000));
  expect(seen.amount).toBe(9000);
  await root.rerender(<Plan />);
  expect(seen.own).toBe(false);
  await root.unmount();
});
