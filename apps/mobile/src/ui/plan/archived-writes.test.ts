import type { IsoDate } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { describe, expect, it } from "vitest";
import { restoreLine } from "./archived-writes";
import { type CommandRunner, createLocalApi } from "./local-api";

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
  it("brings the line back", async () => {
    const { api, line, group } = example();
    await api.linesArchive({ params: { id: line().id } });
    await restoreLine(api, line(), group());
    expect(line().archivedAt).toBeNull();
  });

  it("brings an archived group back too", async () => {
    const { api, line, group } = example();
    await api.groupsArchive({ params: { id: line().groupId } });
    await restoreLine(api, line(), group());
    expect(line().archivedAt).toBeNull();
    expect(group()?.archivedAt).toBeNull();
  });
});
