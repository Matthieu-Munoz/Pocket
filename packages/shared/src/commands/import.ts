// The legacy server's export as records (the first-run migration, design
// §5.6): every row keeps its id; a rule gets its natural-key id; a
// transaction's tag names become its tags' ids; and each close's
// `lateChangesIn` is rebuilt from the late changes the legacy server carried
// into its month, so nothing a close froze moves. The legacy lateChange
// carries stay records (the export gives them back), which the engine leaves
// to `lateChangeCarries` (design §5.3). A legacy close that its rows don't
// give back gets its baseline (`legacyBaselines`), so its derived late change
// is the one the legacy server carried. A soft-deleted transaction or
// pending transfer comes in as a tombstone that keeps its data and its
// deletion time. Pure.
import type { ExportJson } from "../api/export";
import type { Id, MonthKey } from "../domain/primitives";
import { firstMonthOf } from "../engine/first-month";
import { idFor } from "../local/ids";
import type { DataOf } from "../local/records";
import type { LocalState, RecordKind } from "../local/types";
import { done } from "../views/support";
import { legacyBaselines, withBaseline } from "./late-changes";
import { ledgerWithWrites } from "./transactions";
import type { CommandContext, CommandHandlers, RecordWrite } from "./types";

export const importCommands: CommandHandlers<"legacy.import"> = {
  "legacy.import": (_state, { body }, ctx) => {
    const writes = importLegacy(body, ctx);
    return done(writes, { records: writes.length });
  },
};

/**
 * `lateChangesIn` of a legacy close: the lateChange carries the server put
 * into its month, by the month each came from. A close that already holds
 * some keeps them; a reopened one holds none.
 */
function lateChangesInOf(
  close: ExportJson["closes"][number],
  carried: ExportJson["carried"],
): Partial<Record<MonthKey, number>> {
  if (close.reopenedAt !== null) return {};
  if (Object.keys(close.lateChangesIn).length > 0) return close.lateChangesIn;
  const out: Partial<Record<MonthKey, number>> = {};
  for (const c of carried) {
    if (c.reason !== "lateChange" || c.intoMonth !== close.month) continue;
    out[c.fromMonth] = (out[c.fromMonth] ?? 0) + c.amount;
  }
  return out;
}

/**
 * Every row of a legacy export as records: ids kept, `lateChangesIn`
 * reconstructed. Zero-clocked: the same export imported on two devices
 * merges to one, and any later edit beats it (design §5.6).
 */
export function importLegacy(
  json: ExportJson,
  ctx: CommandContext,
): RecordWrite[] {
  const writes: RecordWrite[] = [];
  const put = <K extends RecordKind>(kind: K, id: Id, data: DataOf<K>) => {
    writes.push({ kind, id, data, zeroClock: true } as RecordWrite);
  };
  // A soft-deleted row comes in as the tombstone it is, keeping its data
  // and deletion time (local/types.ts): never read as live.
  const putRow = <K extends "transaction" | "pendingTransfer">(
    kind: K,
    id: Id,
    data: DataOf<K>,
  ) => {
    const { deletedAt } = data;
    writes.push(
      (deletedAt === null
        ? { kind, id, data, zeroClock: true }
        : { kind, id, data, deletedAt, zeroClock: true }) as RecordWrite,
    );
  };
  const { settings } = json;
  put("settings", settings.id, settings);
  for (const r of json.rules) {
    put("monthStartRule", idFor("monthStartRule", [r.fromMonth]), {
      id: idFor("monthStartRule", [r.fromMonth]),
      fromMonth: r.fromMonth,
      startDay: r.startDay,
      createdAt: settings.createdAt,
      updatedAt: settings.createdAt,
    });
  }
  // What the first month starts from, on the first rule (`withStart`).
  const first = firstMonthOf(json.rules);
  if (first) {
    put("firstMonth", idFor("firstMonth", []), {
      id: idFor("firstMonth", []),
      createdAt: first.start.at,
      updatedAt: first.start.at,
      ...first.start,
      month: first.month,
      made: { transactionIds: [], overrides: [] },
    });
  }
  for (const a of json.accounts) put("account", a.id, a);
  for (const p of json.pots) put("pot", p.id, p);
  for (const g of json.groups) put("group", g.id, g);
  for (const l of json.lines) put("line", l.id, l);
  for (const o of json.overrides) put("lineOverride", o.id, o);
  for (const t of json.tags) put("tag", t.id, t);
  const tagIds = new Map(json.tags.map((t) => [t.name.toLowerCase(), t.id]));
  for (const t of json.transactions) {
    putRow("transaction", t.id, {
      ...t,
      tags: t.tags.flatMap((name) => {
        const id = tagIds.get(name.toLowerCase());
        return id ? [id] : [];
      }),
    });
  }
  for (const p of json.pendingTransfers) putRow("pendingTransfer", p.id, p);
  for (const c of legacyCarries(json)) put("carriedEntry", c.id, c);
  for (const c of json.closes) {
    put("monthClose", c.id, {
      ...c,
      lateChangesIn: lateChangesInOf(c, json.carried) as Record<
        MonthKey,
        number
      >,
    });
  }
  for (const c of json.checkIns) put("checkIn", c.id, c);
  for (const e of json.closedMonthEdits) put("closedMonthEdit", e.id, e);
  return withLegacyBaselines(writes, ctx);
}

const NO_RECORDS: LocalState = {
  get: () => null,
  all: () => [],
  record: () => null,
  records: () => [],
};

/**
 * The writes with each live close's legacy baseline (`legacyBaselines`) in
 * its `lateChangesIn`: a legacy close need not recompute to its snapshot,
 * and what it recomputes to beyond it and the legacy carries is no late
 * change (design §5.3), so no figure moves.
 */
function withLegacyBaselines(
  writes: RecordWrite[],
  ctx: CommandContext,
): RecordWrite[] {
  const baselines = legacyBaselines(ledgerWithWrites(NO_RECORDS, writes, ctx));
  return writes.map((w) =>
    w.kind === "monthClose" && w.data !== null
      ? { ...w, data: withBaseline(w.data, baselines.get(w.data.month)) }
      : w,
  );
}

/** Older full exports can omit a deleted line but still refer to it in
 * its rollover. Mirror the database's ON DELETE SET NULL on both imports,
 * preserving every signed amount and every link to an existing line. */
export function legacyCarries(json: ExportJson): ExportJson["carried"] {
  const lines = new Set(json.lines.map((line) => line.id));
  return json.carried.map((c) =>
    c.reason === "rollover" && c.lineId !== null && !lines.has(c.lineId)
      ? { ...c, lineId: null }
      : c,
  );
}
