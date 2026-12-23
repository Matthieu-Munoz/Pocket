import type { Id } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { expect, it } from "vitest";
import { archiveAgain, requireWrite } from "./comptes-write";
import { saveTrial } from "./save-trial";

function setup() {
  const store = new TestStore(W, W.today);
  const id = X.pots.voyage;
  const line = store.state
    .all("line")
    .find((l) => l.potId === id && l.kind === "savings");
  if (!line) throw Error("missing savings line");
  const save = (after?: () => void, pot: Id = id) =>
    saveTrial(
      () => store.state,
      W.today,
      pot,
      line.id,
      23000,
      async (cmd) => {
        store.ok(cmd);
        after?.();
      },
    );
  const edit = () =>
    store.ok({ type: "line.patch", id: line.id, body: { amount: 30000 } });
  return { store, line, save, edit };
}
it("requires a real local write for any undoable archive or ignore", () => {
  expect(() => requireWrite({ writes: [] }, "gone")).toThrow("gone");
  expect(() => requireWrite({ writes: [{}] }, "gone")).not.toThrow();
});
it("restores only the exact payment previously saved", async () => {
  const { store, line, save } = setup();
  const receipt = await save();
  expect(store.get("line", line.id)?.amount).toBe(23000);
  await receipt.undo();
  expect(store.get("line", line.id)?.amount).toBe(20000);
});
it("never restores over a subsequent payment, even if its value changed back", async () => {
  const { store, line, save, edit } = setup();
  const receipt = await save();
  edit();
  await expect(receipt.undo()).rejects.toThrow("changé");
  store.ok({ type: "line.patch", id: line.id, body: { amount: 23000 } });
  await expect(receipt.undo()).rejects.toThrow("changé");
  expect(store.get("line", line.id)?.amount).toBe(23000);
});
it("does not claim a save superseded by a remote payment in flight", async () => {
  const { store, line, save, edit } = setup();
  await expect(save(edit)).rejects.toThrow("changé");
  expect(store.get("line", line.id)?.amount).toBe(30000);
});
it("Annuler after Désarchiver archives again, unless the pot has changed since", async () => {
  const { store } = setup();
  const id = X.pots.voyage;
  const undo = () =>
    archiveAgain(
      () => store.state,
      [{ kind: "pot", id }],
      async (cmd) => store.ok(cmd),
    );
  await undo()();
  expect(store.get("pot", id)?.archivedAt).not.toBeNull();
  store.ok({ type: "pot.unarchive", id });
  const late = undo();
  store.ok({ type: "pot.patch", id, body: { name: "Lisbonne" } });
  await expect(late()).rejects.toThrow("changé");
  expect(store.get("pot", id)?.archivedAt).toBeNull();
});
