// Instalment lines in Plan (plan.md § Instalment purchase): the row's meta is
// the compact Instalment progress (_2 paiements sur 4_), the editor shows the
// full one. Both from pots-shared's `instalmentView` over `instalmentProgress`.
// Pure: no React.
import {
  type Account,
  budgetMonthRange,
  type InstalmentView,
  instalmentProgress,
  instalmentView,
  type Line,
  type LineMeta,
  type LineOverride,
  type MonthInput,
  type MonthKey,
  type MonthStartRule,
  type Transaction,
} from "@pocket/shared";

export type InstalmentViews = { compact: InstalmentView; full: InstalmentView };

export type InstalmentContext = {
  /** The current budget month (the dashed outline, the years dropped). */
  current: MonthKey;
  rules: MonthStartRule[];
  overrides: LineOverride[];
  /** Archived ones too: a line follows its account's month. */
  accounts: Account[];
  /** Every live row on the instalment lines, from every month. */
  transactions: Transaction[];
};

/** Each instalment line's (`instalmentCount` set) compact and full progress. */
export function instalmentViews(
  lines: readonly Line[],
  ctx: InstalmentContext,
): Map<string, InstalmentViews> {
  const views = new Map<string, InstalmentViews>();
  const instalments = lines.filter((l) => l.instalmentCount !== null);
  if (instalments.length === 0) return views;
  const input: MonthInput = {
    month: ctx.current,
    range: budgetMonthRange(ctx.current, ctx.rules),
    rules: ctx.rules,
    groups: [],
    lines: instalments,
    overrides: ctx.overrides,
    transactions: ctx.transactions,
    carried: [],
    pendingTransfers: [],
    pots: [],
    accounts: ctx.accounts,
    closes: [],
  };
  for (const line of instalments) {
    const progress = instalmentProgress(line, input);
    const opts = { current: ctx.current };
    views.set(line.id, {
      compact: instalmentView(progress, line.name, "compact", opts),
      full: instalmentView(progress, line.name, "full", opts),
    });
  }
  return views;
}

/** A Plan row's text with the instalment progress as its meta (flags kept). */
export function withInstalmentMeta<T extends { meta: LineMeta; label: string }>(
  text: T,
  views: InstalmentViews | undefined,
): T {
  if (!views || text.meta.text === "Archivée") return text;
  const title = views.compact.title;
  return {
    ...text,
    meta: {
      text: title,
      segments: null,
      icons: text.meta.icons.filter((i) => i !== "bolt" && i !== "schedule"),
    },
    label: `${text.label.replace(/\.$/, "")}, ${title}.`,
  };
}
