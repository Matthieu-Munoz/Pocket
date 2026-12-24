// _Annuler_ after a plan save, over the phone's real store.
import {
  type Cents,
  type Id,
  type Line,
  type MonthKey,
  newId,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { worldStore } from "../home/test-store";
import { ownChangeNow } from "../own-change";
import { createLocalApi } from "./local-api";

const JAN = "2027-01" as MonthKey;

async function example() {
  const world = await worldStore();
  const { store } = world;
  const plan = () =>
    JSON.stringify(
      (["line", "lineOverride", "group", "pot"] as const).map((kind) =>
        store.state
          .all(kind)
          .map(({ updatedAt: _, ...row }: { updatedAt?: unknown }) => row),
      ),
    );
  const line = (id: string) => store.state.get("line", id as Id) as Line;
  return { ...world, plan, line, api: createLocalApi(() => store) };
}

describe("undoably", () => {
  it("puts back a line's amount from a month on, its months with their own too", async () => {
    const { api, plan, line, wait, store } = await example();
    await api.lineOverridesPut({
      params: { id: X.lines.cadeaux, month: "2027-02" as MonthKey },
      body: { amount: 9000 as Cents },
    });
    const before = plan();
    wait();
    const undo = await api.undoably<"line.patch">({
      type: "line.patch",
      id: X.lines.cadeaux as Id,
      body: { amount: 15000 as Cents },
      scope: { month: JAN, only: false },
    });
    expect(plan()).not.toBe(before);
    expect(line(X.lines.cadeaux).amount).toBe(15000);
    // The board moves: it is the person's own.
    let own = false;
    const off = store.subscribe(() => {
      own = ownChangeNow();
    });
    await undo();
    off();
    expect(own).toBe(true);
    expect(plan()).toBe(before);
  });

  it("is refused, whole, once the line changed again", async () => {
    const { api, line } = await example();
    const undo = await api.undoably<"line.patch">({
      type: "line.patch",
      id: X.lines.cadeaux as Id,
      body: { amount: 15000 as Cents },
      scope: { month: JAN, only: false },
    });
    await api.linesPatch({
      params: { id: X.lines.cadeaux },
      body: { name: "Cadeaux de Noël" },
    });
    await expect(undo()).rejects.toThrow();
    expect(line(X.lines.cadeaux)).toMatchObject({
      name: "Cadeaux de Noël",
      amount: 15000,
    });
  });

  it("copies the plan in the store's turn, after a write queued before it", async () => {
    const { api, line } = await example();
    const first = api.linesPatch({
      params: { id: X.lines.cadeaux },
      body: { name: "Fêtes" },
    });
    const undo = await api.undoably<"line.delete">({
      type: "line.delete",
      id: X.lines.cadeaux as Id,
    });
    await first;
    expect(line(X.lines.cadeaux)).toBeNull();
    await undo();
    expect(line(X.lines.cadeaux).name).toBe("Fêtes");
  });

  it("a refusal throws, as every write does", async () => {
    const { api } = await example();
    await expect(
      api.undoably<"line.archive">({ type: "line.archive", id: newId() }),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});
