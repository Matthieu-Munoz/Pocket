import type { Id, Line } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { worldStore } from "../home/test-store";
import { unarchiveCommand } from "./archived-writes";
import { createLocalApi } from "./local-api";

async function example() {
  const { store, wait } = await worldStore();
  const line = (id: string) => store.state.get("line", id as Id) as Line;
  const group = (id: Id) => store.state.get("group", id);
  return { line, group, wait, api: createLocalApi(() => store) };
}

describe("unarchiveCommand", () => {
  it("brings the line back; its Annuler, the day it was archived on too", async () => {
    const { api, line, group, wait } = await example();
    const id = X.lines.sorties;
    await api.linesArchive({ params: { id } });
    const { archivedAt } = line(id);
    wait();
    const undo = await api.undoably(
      unarchiveCommand(line(id), group(line(id).groupId)),
    );
    expect(line(id).archivedAt).toBeNull();
    await undo();
    expect(line(id).archivedAt).toBe(archivedAt);
  });

  it("an archived group comes back with that line alone (B2)", async () => {
    const { api, line, group } = await example();
    const { groupId } = line(X.lines.sorties);
    await api.linesPatch({
      params: { id: X.lines.cadeaux },
      body: { groupId },
    });
    await api.groupsArchive({ params: { id: groupId } });
    const undo = await api.undoably(
      unarchiveCommand(line(X.lines.sorties), group(groupId)),
    );
    expect(line(X.lines.sorties).archivedAt).toBeNull();
    expect(group(groupId)?.archivedAt).toBeNull();
    expect(line(X.lines.cadeaux).archivedAt).not.toBeNull();
    await undo();
    expect(line(X.lines.sorties).archivedAt).not.toBeNull();
    expect(group(groupId)?.archivedAt).not.toBeNull();
  });
});
