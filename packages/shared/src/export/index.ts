// The export's files, built from the data alone (Phase 6 plan, Decisions:
// Export; patterns.md § Export; 09-content § Export files). Pure, so the
// server's routes and, once the data lives on the phone (local-first), the
// apps build the same files: `exportJsonText` (one JSON file) and
// `exportZip` (one CSV per table for a French spreadsheet: UTF-8 with BOM,
// `;`, decimal comma, `dd/mm/yyyy`, French headers). The settings row and
// the log of writes into closed months are in the JSON only.
import { strToU8, zipSync } from "fflate";
import { type ExportJson, exportJsonSchema } from "../api/export";
import type { AccountKind } from "../domain/accounts";
import type { Timestamp } from "../domain/common";
import type { CarriedReason, MonthClose } from "../domain/months";
import { type Id, type IsoDate, POCKET_TIME_ZONE } from "../domain/primitives";
import type {
  TransactionSource,
  TransactionType,
} from "../domain/transactions";
import type { PendingTransferKind } from "../domain/transfers";
import { leftoverSplitOf } from "../engine/close";
import { capitalize, weekDayName } from "../format/dates";
import { ACCOUNT_KIND_LABELS } from "../ui/accounts";
import {
  GROUP_COLOR_LABELS,
  groupIconLabel,
  isGroupIcon,
  lineIcon,
} from "../ui/group-icons";
import { lineTypeLabel } from "../ui/line-kind";
import { FREQUENCY_LABELS } from "../ui/schedule";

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
export function csvDate(date: IsoDate | null): string {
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
export function csvTime(at: Timestamp | null): string {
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

/** An amount as `csvAmount` writes it. */
const AMOUNT = /^-?\d+,\d{2}$/;

/**
 * A cell a spreadsheet would read as a formula (`=`, `+`, `-`, `@`, a tab or
 * a carriage return first) gets a leading `'`, so a name like `=HYPERLINK(…)`
 * shows as text and never runs (Phase 7, R2; OWASP CSV injection). An amount
 * as `csvAmount` writes it (`-12,00`) is a number, not a formula: it keeps
 * its minus. The JSON file is never touched.
 */
function neutralised(value: string): string {
  if (!/^[=+\-@\t\r]/.test(value) || AMOUNT.test(value)) return value;
  return `'${value}`;
}

/**
 * A cell quoted when it holds `"`, a line break or a separator (`;`, or the
 * comma or tab another spreadsheet may split on); quotes doubled. An amount
 * keeps its plain comma.
 */
export function csvCell(value: string): string {
  if (AMOUNT.test(value)) return value;
  const safe = neutralised(value);
  return /[;,\t"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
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
  // The icon a line shows (D14.6): its own, else its group's.
  const lineIconOf = (l: ExportJson["lines"][number]): string => {
    const g = data.groups.find((g) => g.id === l.groupId);
    return g ? icon(lineIcon(l, g)) : l.icon ? icon(l.icon) : "";
  };

  // A shared leftover (D14) gives both amounts: _Poche Voyage 80,00 ; gardé 46,40_.
  const choice = (close: MonthClose): string => {
    const c = close.leftoverChoice;
    if (!c) return "";
    if (c.kind === "carry") return "Gardé";
    const split = leftoverSplitOf(close, data.pendingTransfers, data.carried);
    if (split.pot === 0 || split.nextMonth === 0)
      return `Poche ${pot(c.potId)}`;
    return `Poche ${pot(c.potId)} ${csvAmount(Math.abs(split.pot))} ; gardé ${csvAmount(split.nextMonth)}`;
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
        "Icône",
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
        lineIconOf(l),
        lineTypeLabel(l),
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

// ---- the two files ----

/** `pocket-export-2026-12-10.json`: `today` is the Paris date. */
export function exportFileName(today: IsoDate, ext: "json" | "zip"): string {
  return `pocket-export-${today}.${ext}`;
}

/** The JSON file's text: the data checked against the contract first. */
export function exportJsonText(data: ExportJson): string {
  return JSON.stringify(exportJsonSchema.parse(data));
}

/** The zip's bytes: the CSV files of 09-content § Export files. */
export function exportZip(data: ExportJson): Uint8Array {
  const files = csvFiles(data);
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([name, text]) => [name, strToU8(text)]),
    ),
  );
}
