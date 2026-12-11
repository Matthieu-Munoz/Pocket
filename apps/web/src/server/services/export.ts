// GET export.json and GET export.zip (Phase 6 plan, Decisions: Export;
// patterns.md § Export; 09-content § Export files). Everything, read in one
// repeatable-read snapshot: the JSON keeps cents, ISO dates and ids (soft-
// deleted operations included, `sync_ops` left out: a technical ledger); the
// zip holds one CSV per table for a French spreadsheet (UTF-8 with BOM, `;`,
// decimal comma, `dd/mm/yyyy`, French headers). The settings row and the log
// of writes into closed months are in the JSON only.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  ACCOUNT_KIND_LABELS,
  type AccountKind,
  type CarriedReason,
  capitalize,
  type ExportJson,
  exportJsonSchema,
  FREQUENCY_LABELS,
  groupIconLabel,
  type Id,
  type IsoDate,
  isGroupIcon,
  type LineKind,
  type MonthClose,
  type PendingTransferKind,
  POCKET_TIME_ZONE,
  type Timestamp,
  type TransactionSource,
  type TransactionType,
  weekDayName,
} from "@pocket/shared";
import { strToU8, zipSync } from "fflate";
import { type DbOrTx, listOrder } from "@/server/api";
import { GROUP_COLOR_LABELS } from "@/ui/plan/group-style";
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

/** `pocket-export-2026-12-10.json`: today's date in Paris. */
export function exportFileName(today: IsoDate, ext: "json" | "zip"): string {
  return `pocket-export-${today}.${ext}`;
}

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
    JSON.stringify(data),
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
  const files = csvFiles(data);
  const zip = zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, text]) => [name, strToU8(text)]),
    ),
  );
  return download(
    new Blob([zip as Uint8Array<ArrayBuffer>]),
    "application/zip",
    exportFileName(opts.today, "zip"),
  );
}

// ---- CSV cells ----

/**
 * Cents as a French spreadsheet reads a number: decimal comma, no thousands
 * separator, no currency sign, a plain `-` (`1234,56`, `-12,00`). Integer
 * arithmetic only.
 */
export function csvAmount(cents: number): string {
  const abs = Math.abs(cents);
  const units = Math.floor(abs / 100);
  const rest = String(abs % 100).padStart(2, "0");
  return `${cents < 0 ? "-" : ""}${units},${rest}`;
}

/** `2026-12-05` → `05/12/2026`. */
function csvDate(date: IsoDate | null): string {
  if (!date) return "";
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}`;
}

const PARIS_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: POCKET_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** A timestamp as `dd/mm/yyyy hh:mm`, Paris time. */
function csvTime(at: Timestamp | null): string {
  if (!at) return "";
  const parts = PARIS_TIME.formatToParts(new Date(at));
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

const yesNo = (value: boolean): string => (value ? "oui" : "non");
const text = (value: string | number | null | undefined): string =>
  value === null || value === undefined ? "" : String(value);
const money = (cents: number | null): string =>
  cents === null ? "" : csvAmount(cents);

/** A cell quoted when it holds `;`, `"` or a line break; quotes doubled. */
function csvCell(value: string): string {
  return /[;"\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** A whole file: BOM, header row, rows, CRLF after each. */
export function csvFile(headers: string[], rows: string[][]): string {
  const line = (cells: string[]) => `${cells.map(csvCell).join(";")}\r\n`;
  return `﻿${line(headers)}${rows.map(line).join("")}`;
}

// ---- glossary words (09-content § Glossary, § Export files) ----

const TYPE_WORDS: Record<TransactionType, string> = {
  expense: "Dépense",
  income: "Revenu",
  refund: "Remboursement",
  transfer: "Virement",
  adjustment: "Ajustement",
};
const SOURCE_WORDS: Record<TransactionSource, string> = {
  manual: "Manuelle",
  automatic: "Automatique",
  due: "À valider",
};
const LINE_KIND_WORDS: Record<LineKind, string> = {
  income: "Revenu",
  bill: "Charge",
  spending: "Dépense courante",
  savings: "Épargne",
};
const PENDING_WORDS: Record<PendingTransferKind, string> = {
  potRepay: "À reprendre",
  leftoverToPot: "Reste mis de côté",
  coverFromPot: "Couverture",
};
const REASON_WORDS: Record<CarriedReason, string> = {
  rollover: "Report",
  leftover: "Reste",
  lateChange: "Modifié après clôture",
};
const ACCOUNT_WORDS: Record<AccountKind, string> = ACCOUNT_KIND_LABELS;

const icon = (name: string): string =>
  isGroupIcon(name) ? groupIconLabel(name) : name;

// ---- the files ----

/** 09-content § Export files: the zip's files, in its table's order. */
export const CSV_FILES = [
  "operations.csv",
  "lignes.csv",
  "montants-par-mois.csv",
  "groupes.csv",
  "comptes.csv",
  "poches.csv",
  "virements-a-faire.csv",
  "mois.csv",
  "reports.csv",
  "etiquettes.csv",
  "debut-du-mois.csv",
  "points-de-la-semaine.csv",
] as const;
export type CsvFileName = (typeof CSV_FILES)[number];

/** Every CSV file of the zip, from the JSON export. */
export function csvFiles(data: ExportJson): Record<CsvFileName, string> {
  const named = <T extends { id: Id; name: string }>(rows: T[]) => {
    const map = new Map<Id, string>(rows.map((r) => [r.id, r.name]));
    return (id: Id | null) => (id ? (map.get(id) ?? "") : "");
  };
  const account = named(data.accounts);
  const pot = named(data.pots);
  const group = named(data.groups);
  const line = named(data.lines);

  const choice = (close: MonthClose): string => {
    const c = close.leftoverChoice;
    if (!c) return "";
    return c.kind === "carry" ? "Gardé" : `Poche ${pot(c.potId)}`;
  };

  return {
    "operations.csv": csvFile(
      [
        "Date",
        "Type",
        "Montant",
        "Compte",
        "Poche",
        "Vers le compte",
        "Vers la poche",
        "Ligne",
        "Compte pour",
        "Nom",
        "Emoji",
        "Description",
        "Étiquettes",
        "Payée avec la poche",
        "Avant Pocket",
        "Origine",
        "Supprimée le",
        "Id",
      ],
      data.transactions.map((t) => [
        csvDate(t.date),
        TYPE_WORDS[t.type],
        csvAmount(t.amount),
        account(t.accountId),
        pot(t.potId),
        account(t.toAccountId),
        pot(t.toPotId),
        line(t.lineId),
        text(t.countsFor),
        text(t.name),
        text(t.emoji),
        text(t.description),
        t.tags.join(", "),
        pot(t.paidFromPotId),
        yesNo(t.beforePocket),
        SOURCE_WORDS[t.source],
        csvTime(t.deletedAt),
        t.id,
      ]),
    ),
    "lignes.csv": csvFile(
      [
        "Groupe",
        "Nom",
        "Genre",
        "Montant",
        "Fréquence",
        "Jour",
        "Premier mois",
        "Jour du mois",
        "À partir de",
        "Jusqu’à",
        "Automatique",
        "Abonnement",
        "Report",
        "Compte par défaut",
        "Poche",
        "Payée par la poche",
        "Prêt",
        "Montant total",
        "Nombre de paiements",
        "Archivée le",
        "Id",
      ],
      data.lines.map((l) => [
        group(l.groupId),
        l.name,
        LINE_KIND_WORDS[l.kind],
        csvAmount(l.amount),
        FREQUENCY_LABELS[l.frequency],
        l.weekDay === null ? "" : capitalize(weekDayName(l.weekDay)),
        text(l.anchorMonth),
        text(l.dueDay),
        l.startMonth,
        text(l.endMonth),
        yesNo(l.automatic),
        yesNo(l.subscription),
        yesNo(l.rollover),
        account(l.defaultAccountId),
        pot(l.potId),
        pot(l.paidFromPotId),
        account(l.loanAccountId),
        money(l.instalmentTotal),
        text(l.instalmentCount),
        csvTime(l.archivedAt),
        l.id,
      ]),
    ),
    "montants-par-mois.csv": csvFile(
      ["Ligne", "Mois", "Montant", "Id"],
      data.overrides.map((o) => [
        line(o.lineId),
        o.month,
        csvAmount(o.amount),
        o.id,
      ]),
    ),
    "groupes.csv": csvFile(
      ["Nom", "Icône", "Couleur", "Archivé le", "Id"],
      data.groups.map((g) => [
        g.name,
        icon(g.icon),
        GROUP_COLOR_LABELS[g.color],
        csvTime(g.archivedAt),
        g.id,
      ]),
    ),
    "comptes.csv": csvFile(
      [
        "Nom",
        "Type",
        "Solde de départ",
        "Date de départ",
        "Vérifié le",
        "Archivé le",
        "Id",
      ],
      data.accounts.map((a) => [
        a.name,
        ACCOUNT_WORDS[a.kind],
        csvAmount(a.startingBalance),
        csvDate(a.startingDate),
        csvDate(a.checkedOn),
        csvTime(a.archivedAt),
        a.id,
      ]),
    ),
    "poches.csv": csvFile(
      [
        "Compte",
        "Nom",
        "Icône",
        "Solde de départ",
        "Objectif",
        "Pour",
        "Archivée le",
        "Id",
      ],
      data.pots.map((p) => [
        account(p.accountId),
        p.name,
        icon(p.icon),
        csvAmount(p.startingBalance),
        money(p.targetAmount),
        text(p.targetMonth),
        csvTime(p.archivedAt),
        p.id,
      ]),
    ),
    "virements-a-faire.csv": csvFile(
      [
        "Genre",
        "De",
        "Depuis la poche",
        "Vers",
        "Vers la poche",
        "Montant",
        "Mois",
        "Fait le",
        "Supprimé le",
        "Id",
      ],
      data.pendingTransfers.map((p) => [
        PENDING_WORDS[p.kind],
        account(p.fromAccountId),
        pot(p.fromPotId),
        account(p.toAccountId),
        pot(p.toPotId),
        csvAmount(p.amount),
        text(p.sourceMonth),
        csvTime(p.doneAt),
        csvTime(p.deletedAt),
        p.id,
      ]),
    ),
    "mois.csv": csvFile(
      [
        "Mois",
        "Du",
        "Au",
        "Clôturé le",
        "Rouvert le",
        "Revenus",
        "Dépenses",
        "Épargne",
        "Hors plan",
        "Reste du mois",
        "Choix",
        "Id",
      ],
      data.closes.map((c) => [
        c.month,
        csvDate(c.snapshot.range.start),
        csvDate(c.snapshot.range.end),
        csvTime(c.closedAt),
        csvTime(c.reopenedAt),
        csvAmount(c.snapshot.income),
        // Dépenses for a month, as in Rapports (reports.md § figures): bills,
        // spending lines and hors plan. Hors plan also has its own column.
        csvAmount(
          c.snapshot.bills + c.snapshot.spending + c.snapshot.unplanned,
        ),
        csvAmount(c.snapshot.savings),
        csvAmount(c.snapshot.unplanned),
        csvAmount(c.snapshot.leftover),
        choice(c),
        c.id,
      ]),
    ),
    "reports.csv": csvFile(
      ["Vers le mois", "Montant", "Raison", "Depuis le mois", "Ligne", "Id"],
      data.carried.map((c) => [
        c.intoMonth,
        csvAmount(c.amount),
        REASON_WORDS[c.reason],
        c.fromMonth,
        line(c.lineId),
        c.id,
      ]),
    ),
    "etiquettes.csv": csvFile(
      ["Nom", "Id"],
      data.tags.map((t) => [t.name, t.id]),
    ),
    "debut-du-mois.csv": csvFile(
      ["À partir de", "Jour"],
      data.rules.map((r) => [r.fromMonth, String(r.startDay)]),
    ),
    "points-de-la-semaine.csv": csvFile(
      ["Semaine du", "Fait le", "Id"],
      data.checkIns.map((c) => [csvDate(c.week), csvTime(c.doneAt), c.id]),
    ),
  };
}
