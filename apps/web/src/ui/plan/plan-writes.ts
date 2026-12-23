// Plan's two editors' saves. A new line or group gets its id when its editor
// opens; a press of _Enregistrer_ whose answer was lost (the leader tab went
// away after the store applied it) leaves that id in the store. `line.create`
// and `group.create` are idempotent on a held id and return the row as it is,
// so the second press goes through `createOrPatch`: it patches the row with
// the form as it is now, and no edit made between the two presses is dropped.
import type {
  Cents,
  Group,
  Id,
  Line,
  LineOverride,
  LocalState,
  MonthKey,
  PreviousOverride,
} from "@pocket/shared";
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

/** The line's create body, for undoing a delete (same id, same place). */
export function recreateBody(line: Line) {
  const { createdAt: _c, updatedAt: _u, archivedAt: _a, ...fields } = line;
  return fields;
}

/**
 * A deleted live line back with its months' own amounts. An archived one
 * can't come back whole: `line.archive` dates it today, and the month of that
 * date plans it again (`asksBeforeDelete`).
 */
export async function bringBackLine(
  run: Run,
  line: Line,
  overrides: readonly LineOverride[],
): Promise<void> {
  await run({ type: "line.create", body: recreateBody(line) });
  for (const { month, amount } of overrides) {
    await run({
      type: "lineOverride.put",
      lineId: line.id,
      month,
      body: { amount },
    });
  }
}

/**
 * Whether deleting the line asks first: its operations go off plan, or it is
 * archived, and no command gives back the date it was archived on (patterns §
 * Confirmations: a dialog where undo can't restore the state).
 */
export const asksBeforeDelete = (
  line: Pick<Line, "archivedAt">,
  operations: number,
): boolean => operations > 0 || line.archivedAt !== null;

/**
 * An archived line back, its group too when that was archived. Without an
 * undo, for the same reason: archiving again would date it today.
 */
export async function unarchiveLine(
  run: Run,
  line: Line,
  group: Group | undefined,
): Promise<void> {
  if (group?.archivedAt) await run({ type: "group.unarchive", id: group.id });
  await run({ type: "line.unarchive", id: line.id });
}
