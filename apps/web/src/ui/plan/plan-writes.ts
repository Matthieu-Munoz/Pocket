// Plan's two editors' saves. A new line or group gets its id when its editor
// opens; a press of _Enregistrer_ whose answer was lost (the leader tab went
// away after the store applied it) leaves that id in the store. `line.create`
// and `group.create` are idempotent on a held id and return the row as it is,
// so the second press goes through `createOrPatch`: it patches the row with
// the form as it is now, and no edit made between the two presses is dropped.
import type { Group, Id, LocalState, MonthKey } from "@pocket/shared";
import { createOrPatch } from "./create-or-patch";
import type { GroupLook } from "./group-style";
import type { LineBody } from "./line-form";
import type { Run } from "./local-data";

export type PlanWriter = { run: Run; state: () => LocalState };

/** Saves the line editor's form: `lineId` null for a new line made as `id`. */
export function saveLine(
  writer: PlanWriter,
  save: {
    lineId: Id | null;
    id: Id;
    body: LineBody;
    scope?: { month: MonthKey; only: boolean };
  },
) {
  const { run, state } = writer;
  const { id, body } = save;
  if (save.lineId)
    return run({
      type: "line.patch",
      id: save.lineId,
      body,
      ...(save.scope ? { scope: save.scope } : {}),
    });
  return createOrPatch({
    id,
    list: async () => state().all("line"),
    create: () => run({ type: "line.create", body: { ...body, id } }),
    patch: () => run({ type: "line.patch", id, body }),
  });
}

/** Saves the group editor's look: `groupId` null for a new group made as `id`. */
export function saveGroup(
  writer: PlanWriter,
  save: { groupId: Id | null; id: Id; look: GroupLook },
): Promise<Group> {
  const { run, state } = writer;
  const { id, look } = save;
  if (save.groupId)
    return run({ type: "group.patch", id: save.groupId, body: look });
  return createOrPatch({
    id,
    list: async () => state().all("group"),
    create: () => run({ type: "group.create", body: { id, ...look } }),
    patch: () => run({ type: "group.patch", id, body: look }),
  });
}
