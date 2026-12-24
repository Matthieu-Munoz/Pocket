// Plan's two editors' saves. A new line or group gets its id when its editor
// opens; a press of _Enregistrer_ whose answer was lost (the leader tab went
// away after the store applied it) leaves that id in the store. `line.create`
// and `group.create` are idempotent on a held id and return the row as it is,
// so the second press goes through `createOrPatch`: it patches the row with
// the form as it is now, and no edit made between the two presses is dropped.
import {
  type Cents,
  type CommandInput,
  type CommandType,
  type Group,
  type Id,
  type Line,
  type LocalState,
  type MonthKey,
  type PreviousOverride,
  planRestoreOf,
} from "@pocket/shared";
import { MirrorState } from "@/local/mirror";
import { createOrPatch } from "./create-or-patch";
import type { GroupLook } from "./group-style";
import type { LineBody } from "./line-form";
import type { Run } from "./local-data";
import type { Send } from "./use-send";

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

// ---- the menus' writes, each with what _Annuler_ runs ----

/** What a write answers for its snackbar's _Annuler_. */
export type Undo = () => Promise<void>;

/** Puts each month's own amount back to what it was: none before, removed. */
export async function putBackOverrides(
  run: Run,
  previous: readonly PreviousOverride[],
): Promise<void> {
  for (const { lineId, month, amount } of previous) {
    if (amount === null)
      await run({ type: "lineOverride.delete", lineId, month });
    else
      await run({ type: "lineOverride.put", lineId, month, body: { amount } });
  }
}

/** _Pas ce mois-ci_: the month's own `amount` for the line, the one that plans 0. */
export async function skipMonth(
  { run, state }: PlanWriter,
  skip: { lineId: Id; month: MonthKey; amount: Cents },
): Promise<Undo> {
  const { lineId, month, amount } = skip;
  const before = state()
    .all("lineOverride")
    .find((o) => o.lineId === lineId && o.month === month);
  await run({ type: "lineOverride.put", lineId, month, body: { amount } });
  return () =>
    putBackOverrides(run, [{ lineId, month, amount: before?.amount ?? null }]);
}

/** What `planRestoreOf` reads of the records before a write. */
const UNDONE = [
  "line",
  "lineOverride",
  "group",
  "pot",
  "transaction",
  "monthClose",
] as const;

/**
 * Runs `command`; its _Annuler_ puts back all it wrote as it was, dates
 * included, or is refused once any of it has changed (`plan.restore`). The
 * store's `state()` is live, so the records are copied before the write.
 */
export async function undoably<T extends CommandType>(
  { run, send, state }: PlanWriter & { send: Send },
  command: Extract<CommandInput, { type: T }>,
): Promise<Undo> {
  const before = new MirrorState();
  before.reset(UNDONE.flatMap((kind) => state().records(kind)));
  const { writes } = await send<T>(command);
  const restore = planRestoreOf(before, writes);
  return async () => {
    if (restore) await run<"plan.restore">(restore);
  };
}

/** An archived line back, alone; its group too when that was archived. */
export const unarchiveCommand = (line: Line, group: Group | undefined) =>
  group?.archivedAt
    ? ({ type: "group.unarchive", id: group.id, only: line.id } as const)
    : ({ type: "line.unarchive", id: line.id } as const);
