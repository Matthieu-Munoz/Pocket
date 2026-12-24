// Lines (the service `lines.ts`), on the local state. Deleting a line keeps
// its transactions, which then read as _hors plan_ (the foreign key's `set
// null` becomes a tolerant read, design §7.3), and tombstones its overrides
// (the cascade). Archiving only sets `archivedAt`.
import { CONFLICT_MESSAGES, monthClosedMessage } from "../api/errors";
import {
  isUndated,
  type Line,
  type LineCreate,
  lineCreateSchema,
  lineSchema,
} from "../domain/lines";
import type { Id, MonthKey } from "../domain/primitives";
import { addMonths } from "../engine/calendar";
import { liveClose } from "../engine/close";
import { lineProgress } from "../engine/month";
import {
  plannedAmount,
  plannedIn,
  planOverrideAmount,
} from "../engine/schedule";
import { idFor } from "../local/ids";
import type { LocalState } from "../local/types";
import { isGroupIcon } from "../ui/group-icons";
import { undatedWaiting } from "../ui/undated";
import { monthInputWithRules } from "../views/month-input";
import {
  check,
  conflict,
  Draft,
  done,
  inListOrder,
  invalid,
  isRefusal,
  nextSortOrder,
  notFound,
  type Refusal,
  rulesOf,
} from "../views/support";
import { placeAgain } from "./account-month";
import { ledgerCalendar } from "./late-changes";
import { overrideOf, overrideRow } from "./overrides";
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

/**
 * D14's rules on a line's own fields: an icon from the curated list; the
 * surprises flag only on a monthly spending line with no rollover (400), and
 * on one live line at most (409); _Sans date fixe_ only where it means
 * something (`isUndated`, 400). `line` is the line as it would be stored.
 */
export function surprisesLineRefusal(
  state: LocalState,
  line: Pick<
    Line,
    "id" | "kind" | "frequency" | "rollover" | "archivedAt" | "icon"
  > & { catchesUnplanned?: boolean; undated?: boolean },
): Refusal | null {
  if (line.icon != null && !isGroupIcon(line.icon)) return invalid();
  if (line.undated && !isUndated(line)) return invalid();
  if (!line.catchesUnplanned || line.archivedAt !== null) return null;
  if (line.kind !== "spending" || line.frequency !== "monthly" || line.rollover)
    return invalid();
  const other = state
    .all("line")
    .find(
      (l) => l.id !== line.id && l.catchesUnplanned && l.archivedAt === null,
    );
  return other ? conflict(CONFLICT_MESSAGES.surprisesLineExists) : null;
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
  // Kept only when on: every other line stays as an older app writes it.
  const { id, sortOrder, undated, ...rest } = body;
  const fields = { ...rest, ...(undated && { undated }) };
  const rules = surprisesLineRefusal(draft, {
    ...fields,
    id: id ?? ("" as Id),
    archivedAt: null,
  });
  if (rules) return rules;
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

// Preserve earlier open months using ordinary overrides. The store applies
// them with the patch in one transaction. Explicit later exceptions survive.
function scopedAmount(
  state: LocalState,
  stored: Line,
  draft: Line,
  scope: {
    month: MonthKey;
    only: boolean;
    restoreOverride?: number;
    keepEarlier?: { month: MonthKey; amount: number }[];
  },
  now: string,
): RecordWrite[] | Refusal {
  const { month, only, restoreOverride } = scope;
  if (
    (restoreOverride !== undefined || scope.keepEarlier !== undefined) &&
    (only || !stored.catchesUnplanned || !draft.catchesUnplanned)
  )
    return invalid();
  const rules = rulesOf(state);
  const first = rules[0]?.fromMonth;
  if (
    !first ||
    month < first ||
    draft.frequency !== stored.frequency ||
    !["monthly", "weekly"].includes(draft.frequency) ||
    stored.instalmentCount ||
    stored.archivedAt
  )
    return invalid();
  const input = monthInputWithRules(state, rules, month);
  if (
    liveClose(input.closes, month) ||
    (only && !plannedIn(draft, month, input))
  )
    return invalid();
  const writes: RecordWrite[] = [];
  const set = (key: MonthKey, amount: number | null) => {
    const prev = overrideOf(state, stored.id, key);
    if (amount === null) {
      if (prev) writes.push({ kind: "lineOverride", id: prev.id, data: null });
    } else if (prev?.amount !== amount) {
      const data = overrideRow(
        state,
        { lineId: stored.id, month: key, amount },
        now,
      );
      writes.push({ kind: "lineOverride", id: data.id, data });
    }
  };
  if (only) {
    set(month, planOverrideAmount(input, draft));
    return writes;
  }
  set(month, restoreOverride ?? null);
  if (stored.amount === draft.amount && stored.endMonth === draft.endMonth)
    return writes;
  for (
    // biome-ignore lint/complexity/useMathMinMax: ISO month keys compare as strings.
    let m = first > stored.startMonth ? first : stored.startMonth;
    m < month;
    m = addMonths(m, 1)
  ) {
    if (liveClose(input.closes, m)) continue;
    if (scope.keepEarlier) {
      // Remove only the amounts this write had to preserve. Keep an
      // explicit earlier override or a subsequent different edit.
      const created = draft.endMonth && m > draft.endMonth ? 0 : draft.amount;
      if (overrideOf(state, stored.id, m)?.amount === created)
        set(m, scope.keepEarlier.find((o) => o.month === m)?.amount ?? null);
      continue;
    }
    if (!plannedIn(stored, m, input)) {
      // Restarting an expired surprises line must not budget the gap
      // between its previous end and the requested start.
      if (
        stored.catchesUnplanned &&
        stored.endMonth &&
        stored.endMonth < m &&
        plannedIn(draft, m, input)
      )
        set(m, 0);
      continue;
    }
    const before = plannedAmount(stored, m, input);
    const after = plannedAmount(draft, m, { ...input, overrides: [] });
    if (draft.frequency === "weekly")
      set(m, before === after ? null : before - after);
    else if (before !== after) set(m, before);
  }
  return writes;
}

export const lineCommands: CommandHandlers<
  | "line.create"
  | "line.patch"
  | "line.delete"
  | "line.archive"
  | "line.unarchive"
  | "line.postpone"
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
  "line.patch": (state, { id, body: patch, scope }, ctx) => {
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
    if (set.undated === false && !stored.undated) delete set.undated;
    // A line that becomes something else (weekly, a bill) is no longer a
    // purchase with no date, unless the patch says it is (then refused).
    if (
      stored.undated &&
      patch.undated === undefined &&
      !isUndated({ ...stored, ...set })
    ) {
      set.undated = false;
    }
    const merged = check(lineSchema, { ...stored, ...set });
    if (isRefusal(merged)) return merged;
    const refused =
      checkLineRefs(state, patch) ?? surprisesLineRefusal(state, merged);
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
    if (scope) {
      if (patch.amount === undefined) return invalid();
      const scoped = scopedAmount(state, stored, merged, scope, ctx.now);
      if (!Array.isArray(scoped)) return scoped;
      writes.push(...scoped);
      if (scope.only) {
        set.amount = stored.amount;
        if (
          Object.entries(set).every(([k, v]) => stored[k as keyof Line] === v)
        )
          return done(writes, stored);
      }
    }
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
    const refused = surprisesLineRefusal(state, row);
    if (refused) return refused;
    return done([lineWrite(row)], row);
  },

  /**
   * _Déplacer en janvier_ on a purchase with no date not made yet. A one-time
   * line changes its month, with the amount it had there; any other skips the
   * month (an override 0) and leaves a one-time copy in the next one, unless
   * the line is already planned there. Ordinary records, so an older app reads
   * them, and `planRestoreOf` undoes it. The copy's id is a natural key: two
   * devices moving the same purchase make one.
   */
  "line.postpone": (state, { id, month }, ctx) => {
    const line = state.get("line", id);
    if (!line) return notFound();
    const rules = rulesOf(state);
    if (rules.length === 0 || !isUndated(line)) return invalid();
    const input = monthInputWithRules(state, rules, month);
    if (liveClose(input.closes, month))
      return conflict(monthClosedMessage(month));
    const waiting = undatedWaiting(input, lineProgress(input, ctx.today)).find(
      (w) => w.lineId === id,
    );
    if (!waiting) return conflict(CONFLICT_MESSAGES.changedDue);
    const to = addMonths(month, 1);
    const draft = new Draft(state, ctx.now);
    const own = overrideOf(state, id, month);
    if (line.frequency === "once") {
      if (own) draft.remove("lineOverride", own.id);
      const there = overrideOf(state, id, to);
      if (own)
        draft.put(
          "lineOverride",
          overrideRow(
            draft,
            { lineId: id, month: to, amount: own.amount },
            ctx.now,
          ),
        );
      else if (there) draft.remove("lineOverride", there.id);
      draft.put("line", {
        ...line,
        anchorMonth: to,
        startMonth: to,
        endMonth: null,
        updatedAt: ctx.now,
      });
      return done(draft.writes(), { lineId: id, month: to });
    }
    draft.put(
      "lineOverride",
      overrideRow(draft, { lineId: id, month, amount: 0 }, ctx.now),
    );
    if (waiting.moveTo === null)
      return done(draft.writes(), { lineId: id, month: to });
    const copyId = idFor("line", [id, to, "moved"]);
    const body = check(lineCreateSchema, {
      id: state.record("line", copyId) ? ctx.newId() : copyId,
      groupId: line.groupId,
      name: line.name,
      kind: line.kind,
      icon: line.icon ?? null,
      amount: waiting.planned,
      frequency: "once",
      anchorMonth: to,
      startMonth: to,
      defaultAccountId: line.defaultAccountId,
      undated: true,
    });
    if (isRefusal(body)) return body;
    const copy = insertLine(draft, body, ctx);
    if (isRefusal(copy)) return copy;
    return done(draft.writes(), { lineId: copy.id, month: to });
  },
};
