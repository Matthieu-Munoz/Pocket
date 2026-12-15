// Lines (the service `lines.ts`), on the local state. Deleting a line keeps
// its transactions, which then read as _hors plan_ (the foreign key's `set
// null` becomes a tolerant read, design §7.3), and tombstones its overrides
// (the cascade). Archiving only sets `archivedAt`.
import { type Line, type LineCreate, lineSchema } from "../domain/lines";
import type { Id } from "../domain/primitives";
import type { LocalState } from "../local/types";
import {
  check,
  Draft,
  done,
  inListOrder,
  invalid,
  isRefusal,
  nextSortOrder,
  notFound,
  type Refusal,
} from "../views/support";
import { placeAgain } from "./account-month";
import { ledgerCalendar } from "./late-changes";
import type { CommandHandlers, Ok, RecordWrite } from "./types";

export const lineWrite = (row: Line): RecordWrite => ({
  kind: "line",
  id: row.id,
  data: row,
});

const KIND_RANK: Record<Line["kind"], number> = {
  income: 0,
  bill: 1,
  savings: 2,
  spending: 3,
};

/** plan.md's default order within a group: kind, then due day (none last), then name. */
export function compareDefaultOrder(
  a: Pick<Line, "kind" | "dueDay" | "name">,
  b: Pick<Line, "kind" | "dueDay" | "name">,
): number {
  return (
    KIND_RANK[a.kind] - KIND_RANK[b.kind] ||
    (a.dueDay ?? 32) - (b.dueDay ?? 32) ||
    a.name.localeCompare(b.name, "fr", { sensitivity: "base" })
  );
}

/**
 * The references a line holds, checked as the table's foreign keys were: an
 * unknown group, pot or account is a 404; a `loanAccountId` that isn't a
 * loan is a 400 (hardening plan, Decisions). Only given fields are checked.
 */
export function checkLineRefs(
  state: LocalState,
  refs: Partial<
    Pick<
      Line,
      | "groupId"
      | "potId"
      | "paidFromPotId"
      | "defaultAccountId"
      | "loanAccountId"
    >
  >,
): Refusal | null {
  if (refs.groupId && !state.get("group", refs.groupId)) return notFound();
  if (refs.loanAccountId) {
    const loan = state.get("account", refs.loanAccountId);
    if (!loan) return notFound();
    if (loan.kind !== "loan") return invalid();
  }
  if (refs.potId && !state.get("pot", refs.potId)) return notFound();
  if (refs.paidFromPotId && !state.get("pot", refs.paidFromPotId)) {
    return notFound();
  }
  if (refs.defaultAccountId && !state.get("account", refs.defaultAccountId)) {
    return notFound();
  }
  return null;
}

/** The sortOrder a new line takes in its group, making room for it (the lines from there on move down one). */
function defaultPlace(
  draft: Draft,
  groupId: Id,
  line: Pick<Line, "kind" | "dueDay" | "name">,
  now: string,
): number {
  const siblings = inListOrder(
    draft.all("line").filter((l) => l.groupId === groupId),
  );
  const next = siblings.find((s) => compareDefaultOrder(line, s) < 0);
  if (!next) return nextSortOrder(siblings);
  for (const s of siblings) {
    if (s.sortOrder >= next.sortOrder) {
      draft.put("line", { ...s, sortOrder: s.sortOrder + 1, updatedAt: now });
    }
  }
  return next.sortOrder;
}

/** Puts a checked line in its group's default place (or `sortOrder`): 404 for an unknown reference. */
export function insertLine(
  draft: Draft,
  body: LineCreate,
  ctx: { now: string; newId: () => Id },
): Line | Refusal {
  const refused = checkLineRefs(draft, body);
  if (refused) return refused;
  const { id, sortOrder, ...fields } = body;
  const row: Line = {
    ...fields,
    id: id ?? ctx.newId(),
    sortOrder: sortOrder ?? defaultPlace(draft, body.groupId, body, ctx.now),
    archivedAt: null,
    createdAt: ctx.now,
    updatedAt: ctx.now,
  };
  return draft.put("line", row);
}

/** The line archived now; one already archived stays as it is (its first archive time kept). */
export function archivedLine(line: Line, now: string): Line {
  if (line.archivedAt !== null) return line;
  return { ...line, archivedAt: now, updatedAt: now };
}

export const lineCommands: CommandHandlers<
  | "line.create"
  | "line.patch"
  | "line.delete"
  | "line.archive"
  | "line.unarchive"
> = {
  /** Without `sortOrder` the line takes the default place in its group. */
  "line.create": (state, { body }, ctx) => {
    if (body.id) {
      const stored = state.get("line", body.id);
      if (stored) return done([], stored);
    }
    const draft = new Draft(state, ctx.now);
    const row = insertLine(draft, body, ctx);
    if (isRefusal(row)) return row;
    return done(draft.writes(), row);
  },

  /**
   * Merges the patch into the stored line and checks the result with
   * `lineSchema`. A line moved to another group goes last there unless
   * `sortOrder` is given; switching to or from weekly drops its overrides. A
   * new default account brings its month: the line's open rows are placed
   * again (`placeAgain`).
   */
  "line.patch": (state, { id, body: patch }, ctx) => {
    const stored = state.get("line", id);
    if (!stored) return notFound();
    if (Object.keys(patch).length === 0) return done([], stored);
    // Only a weekly line has a day: one moved away from weekly loses it,
    // unless the patch names a day (then the merged check refuses it).
    const set = { ...patch };
    const frequency = patch.frequency ?? stored.frequency;
    if (
      frequency !== "weekly" &&
      patch.weekDay === undefined &&
      stored.weekDay !== null
    ) {
      set.weekDay = null;
    }
    const merged = check(lineSchema, { ...stored, ...set });
    if (isRefusal(merged)) return merged;
    const refused = checkLineRefs(state, patch);
    if (refused) return refused;
    if (
      patch.groupId !== undefined &&
      patch.groupId !== stored.groupId &&
      patch.sortOrder === undefined
    ) {
      set.sortOrder = nextSortOrder(
        state.all("line").filter((l) => l.groupId === patch.groupId),
      );
    }
    const writes: RecordWrite[] = [];
    // An override means an extra on a weekly line and a replacement on any
    // other: switching to or from weekly changes what each one means.
    if (
      patch.frequency !== undefined &&
      (patch.frequency === "weekly") !== (stored.frequency === "weekly")
    ) {
      for (const o of state.all("lineOverride")) {
        if (o.lineId === id) {
          writes.push({ kind: "lineOverride", id: o.id, data: null });
        }
      }
    }
    const row: Line = { ...stored, ...set, updatedAt: ctx.now };
    if (row.defaultAccountId !== stored.defaultAccountId) {
      const before = ledgerCalendar(state);
      const lines = before.lines.map((l) => (l.id === id ? row : l));
      writes.push(...placeAgain(state, before, { ...before, lines }, ctx));
    }
    return done([lineWrite(row), ...writes], row);
  },

  /** Its transactions stay (read hors plan); its overrides are tombstoned with it. */
  "line.delete": (state, { id }) => {
    if (!state.get("line", id)) return notFound();
    const writes: RecordWrite[] = [{ kind: "line", id, data: null }];
    for (const o of state.all("lineOverride")) {
      if (o.lineId === id) {
        writes.push({ kind: "lineOverride", id: o.id, data: null });
      }
    }
    return done<Ok>(writes, { ok: true });
  },

  "line.archive": (state, { id }, ctx) => {
    const current = state.get("line", id);
    if (!current) return notFound();
    const row = archivedLine(current, ctx.now);
    return done(row === current ? [] : [lineWrite(row)], row);
  },

  "line.unarchive": (state, { id }, ctx) => {
    const current = state.get("line", id);
    if (!current) return notFound();
    if (current.archivedAt === null) return done([], current);
    const row: Line = { ...current, archivedAt: null, updatedAt: ctx.now };
    return done([lineWrite(row)], row);
  },
};
