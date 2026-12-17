import { expect, it } from "vitest";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import {
  type ComptesSelection,
  comptesPage,
  comptesRead,
  pathScale,
  potTrial,
  readingAt,
  stepReading,
  transferPreview,
  transferRead,
} from "../index";
import { TestStore } from "./testing";

it("lets either app read the low point, preview a transfer, save once and undo on the same ledger", () => {
  const store = new TestStore(
    {
      ...W,
      lines: W.lines.map((l) =>
        l.id === X.lines.electricite ? { ...l, amount: 148236 } : l,
      ),
    },
    W.today,
  );
  const choice: ComptesSelection = {
    kind: "account",
    id: X.accounts.compteCourant,
  };
  const before = comptesRead(store.state, W.today, choice);
  const { line } = before;
  const warning = before.slips.front;
  if (!line || warning?.key !== "low" || warning.action.kind !== "transfer")
    throw Error("missing warning");
  const points = pathScale(line.points, {
    width: 300,
    height: 116,
    sameDay: "align",
  }).points;
  const index = stepReading(line.points, line.todayIndex, "next");
  const dot = points[index];
  if (!dot) throw Error("missing dot");
  expect(readingAt(points, dot.x, dot.y)).toBe(index);
  expect(line.points[index]?.balance).toBe(-1);
  const id = store.ctx.newId();
  const preview = transferRead(store.state, store.ctx, id, warning.action);
  expect(transferPreview(store.state, W.today, id, warning.action)).toEqual(
    preview,
  );
  if (!preview.ok) throw Error("missing preview");
  expect(preview.missing).toBe(0);
  expect(preview.bankReminder).toBe("Fais-le à ta banque, puis note-le ici.");
  expect(store.state.get("transaction", id)).toBeNull();
  expect(store.run(preview.command)).not.toHaveProperty("error");
  expect(
    transferRead(store.state, store.ctx, id, warning.action),
  ).toMatchObject({ ok: false, alreadySubmitted: true });
  const after = comptesRead(store.state, W.today, choice);
  expect(after.line?.end.balance).toBe(preview.end);
  expect(after.warnings).toHaveLength(0);
  expect(after.badge).toEqual(before.badge);
  expect(store.run(preview.undo)).not.toHaveProperty("error");
  const undone = comptesRead(store.state, W.today, choice);
  expect(undone.warnings).toEqual(before.warnings);
  expect(undone.line?.end.balance).toBe(line.end.balance);
});

it("opens the leader by default on wide screens and isolates a pot trial from both saved figures", () => {
  const store = new TestStore(W, W.today);
  const read = comptesPage(store.state, W.today, "lead");
  expect(read.view.detail).toMatchObject({
    kind: "account",
    account: { id: read.view.everyday.lead?.id },
  });
  expect(read.bundle.pending).toHaveLength(read.view.badge.count);
  expect(comptesPage(store.state, W.today).view.detail).toBeNull();
  const { view, input } = comptesPage(store.state, W.today, {
    kind: "pot",
    id: X.pots.voyage,
  });
  if (view.detail?.kind !== "pot") throw Error("missing detail");
  const tile = view.detail.pot;
  const draft = potTrial(input, W.today, tile.id, 23000);
  expect(draft?.editor?.change?.keep).toBe("Garder 230 €");
  expect(draft?.balance).toBe(tile.balance);
  expect(tile.editor?.amount).toBe(20000);
  expect(potTrial({ ...input, pots: [] }, W.today, tile.id, 23000)).toBeNull();
});
