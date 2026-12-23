import type { IsoDate, MonthKey } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { describe, expect, it } from "vitest";
import { removeLine, restoreLine } from "./archived-writes";
import { type CommandRunner, createLocalApi } from "./local-api";

const JAN = "2027-01" as MonthKey;

function example() {
  const store = new TestStore(exampleWorld, "2026-12-10" as IsoDate);
  const api = createLocalApi(
    () =>
      ({
        state: store.state,
        run: async (command: Parameters<typeof store.run>[0]) =>
          store.run(command),
      }) as unknown as CommandRunner,
  );
  const line = () => {
    const found = store.all("line").find((l) => l.name === "Loyer");
    if (!found) throw new Error("no Loyer");
    return found;
  };
  const group = () =>
    store.all("group").find((g) => g.id === line().groupId) ?? null;
  return { store, api, line, group };
}

describe("restoreLine", () => {
  it("brings the line back, and Annuler archives it again", async () => {
    const { api, line, group } = example();
    await api.linesArchive({ params: { id: line().id } });
    const undo = await restoreLine(api, line(), group());
    expect(line().archivedAt).toBeNull();
    await undo();
    expect(line().archivedAt).not.toBeNull();
    expect(group()?.archivedAt).toBeNull();
  });

  it("brings an archived group back too, and Annuler archives both", async () => {
    const { api, line, group } = example();
    await api.groupsArchive({ params: { id: line().groupId } });
    const undo = await restoreLine(api, line(), group());
    expect(group()?.archivedAt).toBeNull();
    await undo();
    expect(line().archivedAt).not.toBeNull();
    expect(group()?.archivedAt).not.toBeNull();
  });
});

describe("removeLine", () => {
  it("Annuler puts back the line, its own amounts, and the archive", async () => {
    const { store, api, line } = example();
    const { id } = line();
    await api.lineOverridesPut({
      params: { id, month: JAN },
      body: { amount: 70000 },
    });
    await api.linesArchive({ params: { id } });
    const before = line();
    const undo = await removeLine(api, before, store.all("lineOverride"));
    expect(store.all("line").some((l) => l.id === id)).toBe(false);
    await undo();
    expect(line()).toMatchObject({
      id,
      sortOrder: before.sortOrder,
      archivedAt: expect.any(String),
    });
    expect(
      store
        .all("lineOverride")
        .filter((o) => o.lineId === id)
        .map((o) => [o.month, o.amount]),
    ).toContainEqual([JAN, 70000]);
  });
});
