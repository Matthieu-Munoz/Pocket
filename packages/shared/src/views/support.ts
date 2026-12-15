// What the plan's commands and the bundles share (local-first plan, lane
// commands-plan): the service helpers (`@/server/api`, `ensureSettings`,
// `listRules`) moved onto a `LocalState`, and the command outcomes. Pure.
import type { z } from "zod";
import { ERROR_MESSAGES } from "../api/errors";
import { withStart } from "../commands/late-changes";
import type {
  CommandContext,
  CommandErrorCode,
  CommandOutcome,
  Note,
  RecordWrite,
} from "../commands/types";
import type { Id } from "../domain/primitives";
import { DEFAULT_REMINDERS, type Settings } from "../domain/settings";
import type { MonthStartRule } from "../engine/calendar";
import { idFor } from "../local/ids";
import type { DataOf } from "../local/records";
import type { LocalRecord, LocalState, RecordKind } from "../local/types";

// ---- outcomes ----

/** A refusal, as the services' `ServiceError`. */
export type Refusal = { error: CommandErrorCode; message: string };

export const isRefusal = (x: unknown): x is Refusal =>
  typeof x === "object" && x !== null && "error" in x && "message" in x;

/** 404: _Cet élément n’existe plus_. */
export const notFound = (): Refusal => ({
  error: "not_found",
  message: ERROR_MESSAGES.not_found,
});
/** 409 with a message from `CONFLICT_MESSAGES`. */
export const conflict = (message: string): Refusal => ({
  error: "conflict",
  message,
});
/** 400 with a message from 09-content § Errors. */
export const invalid = (message: string = ERROR_MESSAGES.invalid): Refusal => ({
  error: "invalid",
  message,
});

export function done<R>(
  writes: RecordWrite[],
  result: R,
  notes: Note[] = [],
): CommandOutcome<R> {
  return { writes, result, notes };
}

/** `validate`: the parsed value, or `invalid` with the first issue's message. */
export function check<S extends z.ZodType>(
  schema: S,
  value: unknown,
): z.output<S> | Refusal {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  return invalid(parsed.error.issues[0]?.message ?? ERROR_MESSAGES.invalid);
}

// ---- rows ----

/** `createdAt` and `updatedAt` of a row made now. */
export const created = (ctx: Pick<CommandContext, "now">) => ({
  createdAt: ctx.now,
  updatedAt: ctx.now,
});

/** A row changed now (the tables' `updatedAt` `$onUpdate`). */
export const touched = <T extends { updatedAt: string }>(
  row: T,
  patch: Partial<T>,
  ctx: Pick<CommandContext, "now">,
): T => ({ ...row, ...patch, updatedAt: ctx.now });

type Sortable = { sortOrder: number; createdAt: string; id: string };

/** List order everywhere: `sortOrder`, then `createdAt`, then id. */
export function byListOrder(a: Sortable, b: Sortable): number {
  return (
    a.sortOrder - b.sortOrder ||
    (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/** Rows in list order (a copy). */
export const inListOrder = <T extends Sortable>(rows: readonly T[]): T[] =>
  [...rows].sort(byListOrder);

/** Where a create without `sortOrder` goes: last in its scope (max + 1, archived rows included). */
export function nextSortOrder(rows: readonly { sortOrder: number }[]): number {
  let max = -1;
  for (const r of rows) if (r.sortOrder > max) max = r.sortOrder;
  return max + 1;
}

/** `archived: true` lists only archived rows; the default only active ones. */
export const archivedFilter =
  (archived: boolean | undefined) =>
  (row: { archivedAt: string | null }): boolean =>
    archived ? row.archivedAt !== null : row.archivedAt === null;

// ---- settings and rules ----

/** The settings record (the first live one: a store has one, `idFor("settings", [])`). */
export function settingsOf(state: LocalState): Settings | null {
  return state.all("settings")[0] ?? null;
}

/**
 * `ensureSettings`: the settings, or the row a first read creates (setup at
 * its first step, default reminders, no default account). `write` is set
 * when the row is new, for a command to write with its change.
 */
export function ensureSettings(
  state: LocalState,
  ctx: Pick<CommandContext, "now">,
): { settings: Settings; isNew: boolean } {
  const stored = settingsOf(state);
  if (stored) return { settings: stored, isNew: false };
  return {
    settings: {
      id: idFor("settings", []),
      ...created(ctx),
      defaultAccountId: null,
      reminders: DEFAULT_REMINDERS,
      setupStep: "start-day",
      setupDoneAt: null,
    },
    isNew: true,
  };
}

/** The settings with nothing stored: what `GET settings` answers before any write. */
export function settingsOrDefault(state: LocalState): Settings {
  return (
    settingsOf(state) ??
    ensureSettings(state, { now: "1970-01-01T00:00:00.000Z" }).settings
  );
}

/** The month start rule records, oldest first. */
export function ruleRows(state: LocalState): DataOf<"monthStartRule">[] {
  return [...state.all("monthStartRule")].sort((a, b) =>
    a.fromMonth < b.fromMonth ? -1 : a.fromMonth > b.fromMonth ? 1 : 0,
  );
}

/** `listRules`: every month start rule, oldest first, the first one with the first month's start (`withStart`). */
export function rulesOf(state: LocalState): MonthStartRule[] {
  return withStart(
    state,
    ruleRows(state).map((r) => ({
      fromMonth: r.fromMonth,
      startDay: r.startDay,
    })),
  );
}

/**
 * A command's working copy: the state with its writes so far applied, so a
 * rule that writes in steps (set-aside, close, import) reads its own writes,
 * as a transaction does. `writes()` gives one write per record, in the order
 * first written.
 */
export class Draft implements LocalState {
  private readonly pending = new Map<string, RecordWrite>();
  // Plain fields, no parameter properties: Node's type stripping (the E2E
  // runner) refuses them.
  private readonly base: LocalState;
  private readonly now: string;
  constructor(base: LocalState, now: string) {
    this.base = base;
    this.now = now;
  }

  put<K extends RecordKind>(kind: K, row: DataOf<K>): DataOf<K> {
    this.pending.set(`${kind}:${row.id}`, {
      kind,
      id: row.id,
      data: row,
    } as RecordWrite);
    return row;
  }

  /** A tombstone (soft delete). */
  remove(kind: RecordKind, id: Id): void {
    this.pending.set(`${kind}:${id}`, { kind, id, data: null } as RecordWrite);
  }

  writes(): RecordWrite[] {
    return [...this.pending.values()];
  }

  get<K extends RecordKind>(kind: K, id: Id): DataOf<K> | null {
    const w = this.pending.get(`${kind}:${id}`);
    if (w) return (w.data as DataOf<K> | null) ?? null;
    return this.base.get(kind, id);
  }

  all<K extends RecordKind>(kind: K): DataOf<K>[] {
    return this.records(kind).flatMap((r) =>
      r.deletedAt === null && r.data !== null ? [r.data as DataOf<K>] : [],
    );
  }

  record<K extends RecordKind>(kind: K, id: Id): LocalRecord<K> | null {
    const w = this.pending.get(`${kind}:${id}`);
    const before = this.base.record(kind, id);
    if (!w) return before;
    return this.asRecord(w, before) as LocalRecord<K>;
  }

  records<K extends RecordKind>(kind: K): LocalRecord<K>[] {
    const out = new Map<string, LocalRecord<K>>();
    for (const r of this.base.records(kind)) out.set(r.id, r);
    for (const w of this.pending.values()) {
      if (w.kind !== kind) continue;
      out.set(w.id, this.asRecord(w, out.get(w.id) ?? null) as LocalRecord<K>);
    }
    return [...out.values()].sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    );
  }

  private asRecord(w: RecordWrite, before: LocalRecord | null): LocalRecord {
    const tombstone = w.data === null || w.deletedAt !== undefined;
    return {
      kind: w.kind,
      id: w.id,
      v: before?.v ?? 1,
      hlc: before?.hlc ?? "",
      deletedAt: tombstone ? (w.deletedAt ?? this.now) : null,
      // A purge keeps no data.
      data:
        w.data === null && w.purge ? null : (w.data ?? before?.data ?? null),
    } as LocalRecord;
  }
}

/** A live row of `kind`, or null (`findFirst` by id). */
export function live<K extends Parameters<LocalState["get"]>[0]>(
  state: LocalState,
  kind: K,
  id: Id | null | undefined,
): DataOf<K> | null {
  return id ? state.get(kind, id) : null;
}
