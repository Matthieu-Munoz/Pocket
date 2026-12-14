import {
  type CommandInput,
  type CommandType,
  type IsoDate,
  type MonthKey,
  newId,
} from "@pocket/shared";
import { TestStore } from "@pocket/shared/views/testing";
import { describe, expect, it } from "vitest";
import { LeaderLostError } from "@/local";
import { emptyLineForm, validateLineForm } from "./line-form";
import { commandResult, type Run } from "./local-data";
import { saveGroup, saveLine } from "./plan-writes";

/**
 * The store's commands over an in-memory store. `loseNext` makes the next
 * command apply and then throw, as when the leader tab goes away before it
 * answered (`LeaderLostError`).
 */
function store() {
  const local = new TestStore(null, "2026-12-08" as IsoDate);
  let lose = false;
  const run = (async <T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ) => {
    const result = commandResult(local.run(command));
    if (lose) {
      lose = false;
      throw new LeaderLostError();
    }
    return result;
  }) as Run;
  return {
    writer: { run, state: () => local.state },
    local,
    loseNext: () => {
      lose = true;
    },
  };
}

describe("a second _Enregistrer_ after a lost answer saves the edits made since (review nit)", () => {
  it("the line editor: one line, with the amount of the second press", async () => {
    const { writer, local, loseNext } = store();
    const groupId = newId();
    local.run({
      type: "group.create",
      body: { id: groupId, name: "Maison", icon: "cottage", color: "ardoise" },
    });
    const id = newId(); // chosen when the editor opened
    const body = (amount: number) => {
      const check = validateLineForm({
        ...emptyLineForm({
          groupId,
          kind: "bill",
          startMonth: "2026-12" as MonthKey,
          defaultAccountId: null,
        }),
        name: "Internet",
        amount,
        dueDay: "5",
      });
      if (!check.ok) throw new Error("invalid form");
      return check.body;
    };

    loseNext();
    await expect(
      saveLine(writer, { lineId: null, id, body: body(2999) }),
    ).rejects.toThrow(LeaderLostError);
    const line = await saveLine(writer, { lineId: null, id, body: body(3499) });

    expect(line).toMatchObject({ id, amount: 3499 });
    expect(local.all("line")).toHaveLength(1);
    expect(local.all("line")[0]).toMatchObject({ id, amount: 3499 });
  });

  it("Plan's group editor: one group, with the name of the second press", async () => {
    const { writer, local, loseNext } = store();
    const id = newId();
    const look = (name: string) => ({
      name,
      icon: "cottage" as const,
      color: "ardoise" as const,
    });

    loseNext();
    await expect(
      saveGroup(writer, { groupId: null, id, look: look("Vacances") }),
    ).rejects.toThrow(LeaderLostError);
    await saveGroup(writer, { groupId: null, id, look: look("Voyages") });

    expect(local.all("group").map((g) => [g.id, g.name])).toEqual([
      [id, "Voyages"],
    ]);
  });

  it("an existing line or group is patched", async () => {
    const { writer, local } = store();
    const id = newId();
    await saveGroup(writer, { groupId: null, id, look: look("Maison") });
    await saveGroup(writer, { groupId: id, id, look: look("Logement") });
    expect(local.all("group").map((g) => g.name)).toEqual(["Logement"]);

    function look(name: string) {
      return { name, icon: "cottage" as const, color: "ardoise" as const };
    }
  });
});
