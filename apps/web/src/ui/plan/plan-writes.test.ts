import {
  type CommandInput,
  type CommandType,
  type IsoDate,
  type MonthKey,
  newId,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { describe, expect, it } from "vitest";
import { LeaderLostError } from "@/local";
import { emptyLineForm, validateLineForm } from "./line-form";
import { commandResult, type Run } from "./local-data";
import {
  asksBeforeDelete,
  bringBackLine,
  putBackOverrides,
  saveGroup,
  saveLine,
  skipMonth,
  unarchiveLine,
} from "./plan-writes";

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

describe("the menus' writes and their Annuler", () => {
  const DEC = "2026-12" as MonthKey;
  const example = () => {
    const local = new TestStore(exampleWorld, "2026-12-10" as IsoDate);
    const run = (async <T extends CommandType>(
      command: Extract<CommandInput, { type: T }>,
    ) => commandResult(local.run(command))) as Run;
    const line = (name: string) => {
      const found = local.all("line").find((l) => l.name === name);
      if (!found) throw new Error(`No line ${name}`);
      return found;
    };
    const own = (name: string) =>
      local
        .all("lineOverride")
        .filter((o) => o.lineId === line(name).id)
        .map((o) => [o.month, o.amount]);
    return { writer: { run, state: () => local.state }, run, local, line, own };
  };

  it("Pas ce mois-ci plans 0 for the month; Annuler takes the amount away", async () => {
    const { writer, line, own } = example();
    const before = own("Loyer");
    const undo = await skipMonth(writer, {
      lineId: line("Loyer").id,
      month: DEC,
      amount: 0,
    });
    expect(own("Loyer")).toContainEqual([DEC, 0]);
    await undo();
    expect(own("Loyer")).toEqual(before);
  });

  it("Annuler puts back an amount the month already had", async () => {
    const { writer, run, line, own } = example();
    const { id } = line("Loyer");
    await putBackOverrides(run, [{ lineId: id, month: DEC, amount: 70000 }]);
    const undo = await skipMonth(writer, { lineId: id, month: DEC, amount: 0 });
    await undo();
    expect(own("Loyer")).toContainEqual([DEC, 70000]);
  });

  it("a deleted line comes back with its amounts", async () => {
    const { run, local, line, own } = example();
    const before = line("Loyer");
    const { id } = before;
    await putBackOverrides(run, [{ lineId: id, month: DEC, amount: 70000 }]);
    const overrides = local.all("lineOverride").filter((o) => o.lineId === id);
    await run({ type: "line.delete", id });
    expect(local.all("line").some((l) => l.id === id)).toBe(false);
    await bringBackLine(run, before, overrides);
    expect(line("Loyer")).toMatchObject({
      id,
      sortOrder: before.sortOrder,
      archivedAt: null,
    });
    expect(own("Loyer")).toContainEqual([DEC, 70000]);
  });

  it("deleting asks for a line with operations, and for any archived one", () => {
    const { line } = example();
    const live = line("Loyer");
    const archived = { archivedAt: "2026-10-10T08:00:00.000Z" };
    expect(asksBeforeDelete(live, 0)).toBe(false);
    expect(asksBeforeDelete(live, 1)).toBe(true);
    expect(asksBeforeDelete(archived, 0)).toBe(true);
  });

  it("restoring a line of an archived group brings both back; of a live one, the line", async () => {
    const { run, local, line } = example();
    const { id, groupId } = line("Loyer");
    const group = () => local.all("group").find((g) => g.id === groupId);
    await run({ type: "group.archive", id: groupId });
    await unarchiveLine(run, line("Loyer"), group());
    expect(line("Loyer").archivedAt).toBeNull();
    expect(group()?.archivedAt).toBeNull();

    await run({ type: "line.archive", id });
    await unarchiveLine(run, line("Loyer"), group());
    expect(line("Loyer").archivedAt).toBeNull();
  });
});
