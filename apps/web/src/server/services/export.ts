// GET export.json and GET export.zip (Phase 6 plan, Decisions: Export;
// patterns.md § Export; 09-content § Export files). This service only reads
// everything in one repeatable-read snapshot (soft-deleted operations
// included, `sync_ops` left out: a technical ledger); the files are built by
// @pocket/shared's export builders, which the apps reuse once the data lives
// on the phone (local-first).
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  type ExportJson,
  exportFileName,
  exportJsonSchema,
  exportJsonText,
  exportZip,
  type Id,
  type IsoDate,
} from "@pocket/shared";
import { type DbOrTx, listOrder } from "@/server/api";
import { ensureSettings } from "./settings";

const {
  accounts,
  checkIns,
  carriedEntries,
  closedMonthEdits,
  groups,
  lineOverrides,
  lines,
  monthCloses,
  monthStartRules,
  pendingTransfers,
  pots,
  tags,
  transactionTags,
  transactions,
} = schema;

export type ExportOptions = {
  /** `exportedAt`. */
  now: Date;
  /**
   * Tests only: runs inside the snapshot, after its first table read, to show
   * that a write committed meanwhile doesn't reach the export.
   */
  between?: () => Promise<void>;
};

/** Everything the database holds, in one snapshot, as `exportJsonSchema`. */
export async function readExport(
  db: Db,
  opts: ExportOptions,
): Promise<ExportJson> {
  // The row is created on first read: make sure it exists before the
  // read-only snapshot (a fresh install exports its defaults).
  await ensureSettings(db);
  const data = await db.transaction(
    async (tx) => {
      const rules = await tx
        .select({
          fromMonth: monthStartRules.fromMonth,
          startDay: monthStartRules.startDay,
        })
        .from(monthStartRules)
        .orderBy(monthStartRules.fromMonth);
      await opts.between?.();
      const settingsRow = await tx.query.settings.findFirst();
      if (!settingsRow) throw new Error("The settings row is missing");
      return {
        version: 1 as const,
        exportedAt: opts.now.toISOString(),
        settings: settingsRow,
        rules,
        accounts: await tx
          .select()
          .from(accounts)
          .orderBy(...listOrder(accounts)),
        pots: await tx
          .select()
          .from(pots)
          .orderBy(...listOrder(pots)),
        groups: await tx
          .select()
          .from(groups)
          .orderBy(...listOrder(groups)),
        lines: await tx
          .select()
          .from(lines)
          .orderBy(...listOrder(lines)),
        overrides: await tx
          .select()
          .from(lineOverrides)
          .orderBy(lineOverrides.lineId, lineOverrides.month),
        transactions: await allTransactions(tx),
        tags: await tx
          .select()
          .from(tags)
          .orderBy(sql`lower(${tags.name})`, tags.name),
        pendingTransfers: await tx
          .select()
          .from(pendingTransfers)
          .orderBy(pendingTransfers.createdAt, pendingTransfers.id),
        carried: await tx
          .select()
          .from(carriedEntries)
          .orderBy(
            carriedEntries.intoMonth,
            carriedEntries.createdAt,
            carriedEntries.id,
          ),
        closes: await tx.select().from(monthCloses).orderBy(monthCloses.month),
        checkIns: await tx.select().from(checkIns).orderBy(checkIns.week),
        closedMonthEdits: await tx
          .select()
          .from(closedMonthEdits)
          .orderBy(
            closedMonthEdits.month,
            closedMonthEdits.createdAt,
            closedMonthEdits.id,
          ),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
  // The contract's shape: a stored row that broke it fails here, not on the
  // reader's side.
  return exportJsonSchema.parse(data);
}

/** Every transaction, soft-deleted ones included, oldest first, with its tags. */
async function allTransactions(tx: DbOrTx) {
  const rows = await tx
    .select()
    .from(transactions)
    .orderBy(transactions.date, transactions.createdAt, transactions.id);
  const links = await tx
    .select({ id: transactionTags.transactionId, name: tags.name })
    .from(transactionTags)
    .innerJoin(tags, sql`${tags.id} = ${transactionTags.tagId}`)
    .orderBy(sql`lower(${tags.name})`, tags.name);
  const byId = new Map<Id, string[]>();
  for (const { id, name } of links) {
    const names = byId.get(id);
    if (names) names.push(name);
    else byId.set(id, [name]);
  }
  return rows.map((row) => ({ ...row, tags: byId.get(row.id) ?? [] }));
}

// ---- responses ----

type ResponseOptions = { now: Date; today: IsoDate };

function download(body: BodyInit, type: string, filename: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

/** GET export.json: one file. */
export async function exportJsonResponse(
  db: Db,
  opts: ResponseOptions,
): Promise<Response> {
  const data = await readExport(db, { now: opts.now });
  return download(
    exportJsonText(data),
    "application/json; charset=utf-8",
    exportFileName(opts.today, "json"),
  );
}

/** GET export.zip: the CSV files of 09-content § Export files. */
export async function exportZipResponse(
  db: Db,
  opts: ResponseOptions,
): Promise<Response> {
  const data = await readExport(db, { now: opts.now });
  const zip = exportZip(data);
  return download(
    new Blob([zip as Uint8Array<ArrayBuffer>]),
    "application/zip",
    exportFileName(opts.today, "zip"),
  );
}
