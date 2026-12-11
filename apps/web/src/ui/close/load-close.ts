// Everything the month close page reads, through the services (the only
// database code): which state the month is in (month-close.md § States),
// the preview of an open month or the stored close of a closed one, and
// the names, pots and accounts its sections need. Server only.
import "server-only";
import {
  type Cents,
  type ClosePreview,
  type Group,
  type Id,
  type IsoDate,
  type Line,
  type MonthClose,
  type MonthKey,
  type MonthStartRule,
  monthKeySchema,
  type PendingTransfer,
  potAvailable,
} from "@pocket/shared";
import { io } from "next/cache";
import { getDb } from "@/server/db";
import { listAccounts } from "@/server/services/accounts";
import { getClosePreview, monthNotOverText } from "@/server/services/close";
import { listGroups } from "@/server/services/groups";
import { listLines } from "@/server/services/lines";
import {
  getMonthSummary,
  listMonthOverrides,
  listMonths,
} from "@/server/services/months";
import { listPots } from "@/server/services/pots";
import { getSettingsResponse } from "@/server/services/settings";
import { allPendingTransfers } from "@/server/services/transfers";
import { serverToday } from "@/server/today";
import { type ClosePot, potsLastUsedFirst } from "./close-view";

type Common = {
  month: MonthKey;
  today: IsoDate;
  lines: Line[];
  pots: ClosePot[];
};

export type CloseData =
  | { kind: "notFound" }
  /** _Décembre se termine le 4 janvier._ No close action. */
  | { kind: "notOver"; month: MonthKey; text: string }
  /** _Clôture d’abord octobre._ with _Clôturer octobre_. */
  | { kind: "closeFirst"; month: MonthKey; first: MonthKey }
  | (Common & {
      kind: "open";
      preview: ClosePreview;
      /** The first budget month: _Inclut ce qui s’est passé avant Pocket._ */
      firstMonth: boolean;
      rules: MonthStartRule[];
      groups: Group[];
      accounts: { id: Id; name: string }[];
      defaultAccountId: Id | null;
      /** The month's overrides: a skipped line's usual amount (C3). */
      overrides: { lineId: Id; month: MonthKey; amount: Cents }[];
    })
  | (Common & {
      kind: "closed";
      close: MonthClose;
      lateChange: number | null;
      /** The month's leftover transfers, done and ignored ones too: what was kept. */
      transfers: PendingTransfer[];
      /** Account names, archived ones too: where an ignored transfer's money stayed. */
      accounts: { id: Id; name: string }[];
      /** The latest closed month: only it can be reopened. */
      latestClosed: MonthKey;
    });

export async function loadClose(param: string): Promise<CloseData> {
  // Request-time only: today and the stored world, never the build's.
  await io();
  const parsed = monthKeySchema.safeParse(param);
  if (!parsed.success) return { kind: "notFound" };
  const month = parsed.data;
  const db = getDb();
  const today = serverToday();
  const { settings, rules } = await getSettingsResponse(db);
  if (settings.setupDoneAt === null || rules.length === 0) {
    return { kind: "notFound" };
  }
  const { months } = await listMonths(db, today);
  const first = months[0]?.month;
  const current = months.find((m) => m.current)?.month;
  if (!first || !current || month < first) return { kind: "notFound" };
  if (month >= current) {
    return { kind: "notOver", month, text: monthNotOverText(month, rules) };
  }
  const info = months.find((m) => m.month === month);
  const closed = months
    .filter((m) => m.status === "closed")
    .map((m) => m.month);

  const [active, archived, potRows] = await Promise.all([
    listLines(db, {}),
    listLines(db, { archived: true }),
    listPots(db, {}),
  ]);
  const lines = [...active.lines, ...archived.lines];
  const allPots: ClosePot[] = potRows.map((p) => ({
    id: p.id as Id,
    name: p.name,
    balance: p.balance,
    available: potAvailable(p),
    targetAmount: p.targetAmount,
  }));

  if (info?.status === "closed") {
    const summary = await getMonthSummary(db, month, today);
    if (!summary.close) return { kind: "notFound" };
    // Names of pots archived since still read in the summary's status.
    const [archivedPots, transfers, accounts, archivedAccounts] =
      await Promise.all([
        listPots(db, { archived: true }),
        allPendingTransfers(db),
        listAccounts(db, {}),
        listAccounts(db, { archived: true }),
      ]);
    return {
      kind: "closed",
      month,
      today,
      lines,
      pots: [
        ...allPots,
        ...archivedPots.map((p) => ({
          id: p.id as Id,
          name: p.name,
          balance: p.balance,
          available: potAvailable(p),
          targetAmount: p.targetAmount,
        })),
      ],
      close: summary.close,
      lateChange: summary.lateChange,
      transfers: transfers.filter((t) => t.sourceMonth === month),
      accounts: [...accounts, ...archivedAccounts].map((a) => ({
        id: a.id as Id,
        name: a.name,
      })),
      latestClosed: closed.sort().at(-1) ?? month,
    };
  }

  const preview = await getClosePreview(db, month, today);
  if (preview.closeFirst) {
    return { kind: "closeFirst", month, first: preview.closeFirst };
  }
  // The pot the last close sent its leftover to comes first in the select.
  const before = closed
    .filter((m) => m < month)
    .sort()
    .at(-1);
  const lastClose = before
    ? (await getMonthSummary(db, before, today)).close
    : null;
  const lastPot =
    preview.alreadySent?.potId ??
    (lastClose?.leftoverChoice?.kind === "pot"
      ? lastClose.leftoverChoice.potId
      : null);
  const [groups, archivedGroups, accounts, overrides] = await Promise.all([
    listGroups(db, {}),
    listGroups(db, { archived: true }),
    listAccounts(db, {}),
    listMonthOverrides(db, month),
  ]);
  return {
    kind: "open",
    month,
    today,
    lines,
    pots: potsLastUsedFirst(allPots, (lastPot ?? null) as Id | null),
    preview,
    firstMonth: month === first,
    rules,
    groups: [...groups, ...archivedGroups],
    accounts: accounts
      .filter((a) => a.kind !== "loan")
      .map((a) => ({ id: a.id as Id, name: a.name })),
    defaultAccountId: (settings.defaultAccountId ?? null) as Id | null,
    overrides,
  };
}
