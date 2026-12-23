// _Annuler_ after a plan save (actions round, contracts): puts back the lines,
// month amounts, groups and pots a save wrote, as they were. `line.patch` with
// _Dès_ rewrites several months, an instalment or a set-aside makes several
// records: none of it can be put back by hand.
//
// All or nothing: refused when any of those records changed since, when a
// month was closed or reopened, or when something now uses what would go.
import { CONFLICT_MESSAGES } from "../api/errors";
import { recordSchemas } from "../local/records";
import type { LocalState, RecordKind } from "../local/types";
import { conflict, done } from "../views/support";
import { closedMonthsOf, transactionRowOf } from "./late-changes";
import { checkLineRefs, surprisesLineRefusal } from "./lines";
import { LedgerWrites, ledgerWithWrites, rowWrite } from "./transactions";
import type {
  CommandHandlers,
  CommandInput,
  CommandOf,
  Ok,
  RecordWrite,
} from "./types";

type Row = CommandOf<"plan.restore">["rows"][number];
const KINDS = ["line", "lineOverride", "group", "pot", "transaction"] as const;
const isKind = (kind: RecordKind): kind is Row["kind"] =>
  (KINDS as readonly string[]).includes(kind);

/** A live row, or an operation's row even deleted (its save may re-date it). */
const rowOf = (state: LocalState, kind: Row["kind"], id: Row["id"]) =>
  kind === "transaction"
    ? transactionRowOf(state.record("transaction", id))
    : state.get(kind, id);

/** Parsed, so a default added since or a key's order never reads as a change. */
const written = (kind: Row["kind"], data: unknown) =>
  data === null ? "" : JSON.stringify(recordSchemas[kind].parse(data));

/**
 * The command that undoes a save, from the state it ran on and its outcome's
 * `writes`; null when there is nothing to undo, or when the save wrote more
 * than the plan. Read `before` in the store's `beforeRun`, which runs in its
 * queue: read earlier, it could miss a change that landed in between.
 */
export function planRestoreOf(
  before: LocalState,
  writes: readonly RecordWrite[],
): Extract<CommandInput, { type: "plan.restore" }> | null {
  // The last write of a record is the one the store keeps.
  const last = new LedgerWrites();
  last.put(...writes);
  const rows: Row[] = [];
  for (const w of last.list()) {
    if (!isKind(w.kind)) return null;
    const was = rowOf(before, w.kind, w.id);
    // An operation is never taken away by undoing a plan.
    if (w.kind === "transaction" && (!was || !w.data)) return null;
    rows.push({ kind: w.kind, id: w.id, before: was, after: w.data } as Row);
  }
  return rows.length
    ? { type: "plan.restore", closed: closedMonthsOf(before), rows }
    : null;
}

const sameMonths = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((m) => b.includes(m));

/** Whether something left points at a record that isn't there (any more). */
function leavesAGap(after: LocalState, rows: readonly Row[]): boolean {
  const gone = new Set(rows.filter((r) => !r.before).map((r) => r.id));
  if (!gone.size) return false;
  const uses = (...ids: (string | null)[]) =>
    ids.some((id) => id !== null && gone.has(id as Row["id"]));
  return (
    after.all("line").some((l) => uses(l.groupId, l.potId, l.paidFromPotId)) ||
    after.all("lineOverride").some((o) => uses(o.lineId)) ||
    after.records("transaction").some((r) => {
      const t = transactionRowOf(r);
      return t && uses(t.lineId, t.potId, t.toPotId, t.paidFromPotId);
    }) ||
    after.all("pendingTransfer").some((p) => uses(p.fromPotId, p.toPotId))
  );
}

export const planRestoreCommands: CommandHandlers<"plan.restore"> = {
  "plan.restore": (state, { closed, rows }, ctx) => {
    const changed = conflict(CONFLICT_MESSAGES.changedRecord);
    if (!sameMonths(closed, closedMonthsOf(state))) return changed;
    for (const { kind, id, after } of rows)
      if (written(kind, rowOf(state, kind, id)) !== written(kind, after))
        return changed;

    const writes = rows.map((row): RecordWrite => {
      if (!row.before) return { kind: row.kind, id: row.id, data: null };
      const data = { ...row.before, updatedAt: ctx.now };
      return row.kind === "transaction"
        ? rowWrite("transaction", data as typeof row.before)
        : ({ kind: row.kind, id: row.id, data } as RecordWrite);
    });
    const next = ledgerWithWrites(state, writes, ctx);
    if (leavesAGap(next, rows)) return changed;
    for (const { kind, id } of rows) {
      const line = kind === "line" ? next.get("line", id) : null;
      if (!line) continue;
      if (checkLineRefs(next, line)) return changed;
      const refused = surprisesLineRefusal(next, line);
      if (refused) return refused;
    }
    return done<Ok>(writes, { ok: true });
  },
};
