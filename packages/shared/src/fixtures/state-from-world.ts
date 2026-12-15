// Fixture adapter: a world's rows as an in-memory `LocalState` (local-first
// plan, Task K1), for the commands' and views' tests. It holds what
// `pnpm db:seed` stores (packages/db/src/seed.ts `baselineWorld`): the lines
// in `baselineExcludes` and every row tied to them are left out, so the
// golden figures hold (pass `baselineExcludes: []` to keep Ordinateur). Only
// live rows: a soft-deleted transaction or pending transfer is left out.
//
// Ids are the world's, as the legacy database has them; the month start
// rules, which have none in a world, get their natural-key ids
// (`idFor("monthStartRule", [fromMonth])`, as the store makes them). Every record
// is parsed by its kind's schema, so a fixture that drifts fails loudly.

import { legacyBaselines, withBaseline } from "../commands/late-changes";
import type { CheckIn, ClosedMonthEdit } from "../domain/habits";
import type { Id, MonthKey } from "../domain/primitives";
import { firstMonthOf } from "../engine/first-month";
import { idFor } from "../local/ids";
import {
  type DataOf,
  parseRecord,
  RECORD_VERSION,
  recordSchemas,
} from "../local/records";
import type { LocalRecord, LocalState, RecordKind } from "../local/types";
import type { ExampleWorld } from "./example-world";

/** The device every fixture record was written by. */
export const FIXTURE_DEVICE_ID = "01939a00-0000-7000-8000-00000000d001" as Id;
/** Their clock: the zero clock of the fixture device (below every real one). */
export const FIXTURE_HLC = `0000000000000-0000-${FIXTURE_DEVICE_ID}`;

/** A world, with the Phase 6 rows a world may also carry. */
export type WorldRows = ExampleWorld & {
  checkIns?: CheckIn[];
  closedMonthEdits?: ClosedMonthEdit[];
};

/** The id of the month start rule from `fromMonth`: its natural-key id. */
export function ruleId(fromMonth: MonthKey): Id {
  return idFor("monthStartRule", [fromMonth]);
}

/** An in-memory `LocalState` over records (tombstones included); later records replace earlier ones with the same kind and id. */
export function stateFromRecords(records: readonly LocalRecord[]): LocalState {
  const byKind = new Map<RecordKind, Map<Id, LocalRecord>>();
  for (const r of records) {
    let kind = byKind.get(r.kind);
    if (!kind) {
      kind = new Map();
      byKind.set(r.kind, kind);
    }
    kind.set(r.id, r);
  }
  const sorted = new Map<RecordKind, LocalRecord[]>();
  for (const [kind, rows] of byKind) {
    sorted.set(
      kind,
      [...rows.values()].sort((a, b) =>
        a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
      ),
    );
  }
  const live = (r: LocalRecord) => r.deletedAt === null && r.data !== null;

  return {
    get<K extends RecordKind>(kind: K, id: Id): DataOf<K> | null {
      const r = byKind.get(kind)?.get(id);
      return r && live(r) ? (r.data as DataOf<K>) : null;
    },
    all<K extends RecordKind>(kind: K): DataOf<K>[] {
      return (sorted.get(kind) ?? [])
        .filter(live)
        .map((r) => r.data as DataOf<K>);
    },
    record<K extends RecordKind>(kind: K, id: Id): LocalRecord<K> | null {
      return (byKind.get(kind)?.get(id) as LocalRecord<K> | undefined) ?? null;
    },
    records<K extends RecordKind>(kind: K): LocalRecord<K>[] {
      return [...(sorted.get(kind) ?? [])] as LocalRecord<K>[];
    },
  };
}

/** A live record of `kind` around a row, parsed by its schema. */
export function fixtureRecord<K extends RecordKind>(
  kind: K,
  row: { readonly id: Id; readonly [field: string]: unknown },
): LocalRecord<K> {
  const parsed = parseRecord({
    kind,
    id: row.id,
    v: RECORD_VERSION[kind],
    hlc: FIXTURE_HLC,
    deletedAt: null,
    data: row,
  });
  if (!parsed.ok) {
    const issue = recordSchemas[kind].safeParse(row).error?.issues[0];
    throw new Error(
      `fixture ${kind} ${row.id}: ${parsed.reason}${issue ? ` (${issue.path.join(".")}: ${issue.message})` : ""}`,
    );
  }
  return parsed.record as LocalRecord<K>;
}

/**
 * The world's live rows as records, as the seed stores them and the import
 * brings them in: each close with its legacy baseline (`legacyBaselines`;
 * the world's closed months have snapshots their rows don't give back), so
 * its derived late change is the one the world stores.
 */
export function recordsFromWorld(world: WorldRows): LocalRecord[] {
  const records = rowsAsRecords(world);
  const baselines = legacyBaselines(stateFromRecords(records));
  if (baselines.size === 0) return records;
  return records.map((r) =>
    r.kind === "monthClose" && r.data
      ? fixtureRecord(
          "monthClose",
          withBaseline(
            r.data as DataOf<"monthClose">,
            baselines.get((r.data as DataOf<"monthClose">).month),
          ),
        )
      : r,
  );
}

/** The first month's start, when the world's first rule has one. */
function firstMonthRows(rules: WorldRows["rules"]): LocalRecord[] {
  const first = firstMonthOf(rules);
  if (!first) return [];
  return [
    fixtureRecord("firstMonth", {
      id: idFor("firstMonth", []),
      createdAt: first.start.at,
      updatedAt: first.start.at,
      ...first.start,
      month: first.month,
      made: { transactionIds: [], overrides: [] },
    }),
  ];
}

function rowsAsRecords(world: WorldRows): LocalRecord[] {
  const excludedLines = new Set<string>(world.baselineExcludes);
  const keepsLine = (lineId: Id | null) =>
    lineId === null || !excludedLines.has(lineId);
  const transactions = world.transactions.filter(
    (t) => t.deletedAt === null && keepsLine(t.lineId),
  );
  const keptTx = new Set<string>(transactions.map((t) => t.id));
  const keepsTx = (txId: Id | null) => txId === null || keptTx.has(txId);

  const tagIds = new Map(world.tags.map((t) => [t.name.toLowerCase(), t.id]));
  const tagIdOf = (txId: Id, name: string): Id => {
    const id = tagIds.get(name.toLowerCase());
    if (!id)
      throw new Error(`fixture transaction ${txId}: unknown tag ${name}`);
    return id;
  };
  const stamps = {
    createdAt: world.settings.createdAt,
    updatedAt: world.settings.createdAt,
  };

  return [
    fixtureRecord("settings", world.settings),
    ...world.rules.map((r) =>
      fixtureRecord("monthStartRule", {
        id: idFor("monthStartRule", [r.fromMonth]),
        ...r,
        ...stamps,
      }),
    ),
    ...firstMonthRows(world.rules),
    ...world.accounts.map((a) => fixtureRecord("account", a)),
    ...world.pots.map((p) => fixtureRecord("pot", p)),
    ...world.groups.map((g) => fixtureRecord("group", g)),
    ...world.lines
      .filter((l) => keepsLine(l.id))
      .map((l) => fixtureRecord("line", l)),
    ...world.overrides
      .filter((o) => keepsLine(o.lineId))
      .map((o) => fixtureRecord("lineOverride", o)),
    ...world.tags.map((t) => fixtureRecord("tag", t)),
    ...transactions.map((t) =>
      fixtureRecord("transaction", {
        ...t,
        tags: t.tags.map((name) => tagIdOf(t.id, name)),
      }),
    ),
    ...world.pendingTransfers
      .filter(
        (p) =>
          p.deletedAt === null &&
          keepsTx(p.sourceTransactionId) &&
          keepsTx(p.transferTransactionId),
      )
      .map((p) => fixtureRecord("pendingTransfer", p)),
    ...world.carried
      .filter((c) => keepsLine(c.lineId))
      .map((c) => fixtureRecord("carriedEntry", c)),
    ...world.closes.map((c) => fixtureRecord("monthClose", c)),
    ...(world.checkIns ?? []).map((c) => fixtureRecord("checkIn", c)),
    ...(world.closedMonthEdits ?? []).map((e) =>
      fixtureRecord("closedMonthEdit", e),
    ),
  ];
}

/** An in-memory `LocalState` over a world's live rows (`recordsFromWorld`). */
export function stateFromWorld(world: WorldRows): LocalState {
  return stateFromRecords(recordsFromWorld(world));
}
