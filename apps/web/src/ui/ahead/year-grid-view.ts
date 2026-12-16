// The year grid (ahead.md § Web layout: year grid; pocket-components § Year
// grid): GET ahead/year's columns and rows for every year of the timeline,
// merged into one grid from the first budget month to 12 months ahead, with
// each cell's rounded figures, its tooltip, its accessible name and where it
// opens. Pure: the page passes the groups, lines and closes it read.
import {
  type AheadYearResponse,
  addMonths,
  type Cents,
  capitalize,
  formatMoney,
  type Group,
  type GroupColor,
  type Id,
  type Line,
  lateChangeNote,
  liveClose,
  type MonthClose,
  type MonthKey,
  type MonthStartRule,
  monthName,
  NBSP,
  parseMonthKey,
  sinceMonth,
  spokenMoney,
  type YearGridColumn,
  type YearGridRow,
  yearColumnLabel,
} from "@pocket/shared";
import { linesActivityHref, unplannedActivityHref } from "@/ui/activity/links";

export const GRID_COPY = {
  caption: "Vue année",
  line: "Ligne",
  unplanned: "Hors plan",
  total: "Fin du mois",
  toClose: "à clôturer",
  changed: "Modifié après clôture",
  leftover: "Reste du mois",
  leftToSpend: "Reste à dépenser",
  short: "Il manque",
  margin: "Marge prévue",
} as const;

export type GridColumn = {
  month: MonthKey;
  status: YearGridColumn["status"];
  /** _sept._ */
  label: string;
  /** _Modifié après clôture : −12 €_ (the header's `edit_calendar` tooltip); null when unchanged. */
  lateChange: string | null;
  /** _depuis le 15 décembre_: the first month, started from its balances; null otherwise. */
  since: string | null;
  /** _Novembre, clôturé, modifié après clôture : moins 12 euros_; _Décembre, mois en cours_. */
  spoken: string;
};

export type GridCell = {
  month: MonthKey;
  /** Rounded to the euro, ink; null for none (or a future month). */
  actual: string | null;
  /** Rounded to the euro, pencil; null for none. */
  planned: string | null;
  future: boolean;
  /** The real figure changed after the close: `edit_calendar` after it. */
  changed: boolean;
  /**
   * Real over its plan (round 2, item 7): a 4px band of the ink hatch under
   * the figures and the real at weight 600; the name already says _… de plus
   * que prévu_. Never on income (more than planned isn't overspending), a
   * future month or _Fin du mois_.
   */
  over: boolean;
  /** _à clôturer_ in the Fin du mois row of a past month not closed. */
  toClose: boolean;
  /**
   * The current month's planned amount with nothing real yet (a bill not
   * yet confirmed): pencil with the dashed outline (ahead.md § Web layout).
   */
  due: boolean;
  /** The tooltip's lines, exact amounts. */
  tooltip: string[];
  /** The cell's accessible name. */
  label: string;
  /** Activity (real) or the line editor at that month (planned); null: nothing to open. */
  href: string | null;
};

export type GridRow = {
  key: string;
  kind: "group" | "line" | "unplanned" | "total";
  /**
   * A line under its group's subtotal row (indented). False for the rest,
   * and for the line of a group shown as that line alone (_Sorties_).
   */
  nested: boolean;
  label: string;
  avatar: { color: GroupColor; icon: string } | null;
  cells: GridCell[];
};

export type YearGridView = {
  years: { year: number; span: number }[];
  columns: GridColumn[];
  rows: GridRow[];
  /** The current month's column index (the grid opens with it fourth). */
  current: number;
};

const rowKey = (r: Pick<YearGridRow, "kind" | "groupId" | "lineId">) =>
  r.kind === "line"
    ? `line-${r.lineId}`
    : r.kind === "group"
      ? `group-${r.groupId}`
      : "unplanned";

/**
 * The years' responses as one timeline: columns in order, up to 12 months
 * after the current one (GET ahead/year returns the whole last year); each
 * row once, a row first seen in a later year placed after the row before it
 * there, with one cell per column (empty where its year had no such row). A
 * row whose figures all fall after the horizon is left out.
 */
export function mergeYears(years: AheadYearResponse[]): {
  columns: YearGridColumn[];
  rows: YearGridRow[];
} {
  const all = years.flatMap((y) => y.columns);
  const current = all.find((c) => c.status === "current");
  const horizon = current ? addMonths(current.month, 12) : null;
  const columns = horizon ? all.filter((c) => c.month <= horizon) : all;
  const order: string[] = [];
  const byKey = new Map<string, YearGridRow>();
  for (const y of years) {
    let at = -1;
    for (const row of y.rows) {
      const key = rowKey(row);
      const known = byKey.get(key);
      if (known) {
        at = order.indexOf(key);
        byKey.set(key, { ...known, cells: [...known.cells, ...row.cells] });
      } else {
        at += 1;
        order.splice(at, 0, key);
        byKey.set(key, row);
      }
    }
  }
  const rows = order.map((k) => byKey.get(k) as YearGridRow);
  if (!horizon) return { columns, rows };
  const hasFigure = (c: YearGridRow["cells"][number]) =>
    c.planned !== null || c.actual !== null;
  const aligned: YearGridRow[] = [];
  for (const row of rows) {
    const byMonth = new Map(row.cells.map((c) => [c.month, c]));
    const cells = columns.map(
      (col) =>
        byMonth.get(col.month) ?? {
          month: col.month,
          planned: null,
          actual: null,
        },
    );
    const onlyBeyond =
      !cells.some(hasFigure) &&
      row.cells.some((c) => c.month > horizon && hasFigure(c));
    if (!onlyBeyond) aligned.push({ ...row, cells });
  }
  return { columns, rows: aligned };
}

const euro = (cents: Cents | null) =>
  cents === null ? null : formatMoney(cents, { centsMode: "euro" });

/** _novembre_ in the current month's year, _janvier 2027_ otherwise. */
function monthWords(month: MonthKey, currentYear: number): string {
  const [year, m] = parseMonthKey(month);
  const name = monthName(m, "long");
  return year === currentYear ? name : `${name} ${year}`;
}

/** _8,70 € de moins que prévu_, _3,20 € de plus que prévu_; null when equal. */
function difference(actual: Cents, planned: Cents): string | null {
  if (actual === planned) return null;
  const word = actual > planned ? "de plus" : "de moins";
  return `${formatMoney(Math.abs(actual - planned))} ${word} que prévu`;
}

function spokenDifference(actual: Cents, planned: Cents): string | null {
  if (actual === planned) return null;
  const word = actual > planned ? "de plus" : "de moins";
  return `${spokenMoney(Math.abs(actual - planned))} ${word} que prévu`;
}

export type GridNames = {
  groups: Group[];
  lines: Line[];
  closes: MonthClose[];
  /** The budget's: which month is partial, and since when. */
  rules?: MonthStartRule[];
};

/** The grid: years row, month headers, rows in plan order, Hors plan, Fin du mois. */
export function yearGridView(
  years: AheadYearResponse[],
  names: GridNames,
): YearGridView {
  const { columns: cols, rows: merged } = mergeYears(years);
  const currentIndex = cols.findIndex((c) => c.status === "current");
  const currentYear = Number(
    (cols[currentIndex]?.month ?? cols[0]?.month ?? "0").slice(0, 4),
  );
  const yearSpans: { year: number; span: number }[] = [];
  for (const c of cols) {
    const year = Number(c.month.slice(0, 4));
    const last = yearSpans.at(-1);
    if (last && last.year === year) last.span += 1;
    else yearSpans.push({ year, span: 1 });
  }

  const columns: GridColumn[] = cols.map((c) => {
    const [, m] = parseMonthKey(c.month);
    const named = capitalize(monthWords(c.month, currentYear));
    const state = yearColumnLabel(c).state;
    let spoken =
      c.status === "current"
        ? `${named}, mois en cours`
        : state
          ? `${named}, ${state}`
          : named;
    const since = sinceMonth(c.month, names.rules ?? []);
    if (since) spoken += `, ${since}`;
    if (c.lateChange !== null) {
      spoken += `, modifié après clôture${NBSP}: ${spokenMoney(c.lateChange, { sign: "ledger" })}`;
    }
    return {
      month: c.month,
      status: c.status,
      label: monthName(m, "short"),
      lateChange: lateChangeNote(c.lateChange),
      since,
      spoken,
    };
  });

  const groups = new Map(names.groups.map((g) => [g.id, g]));
  const lines = new Map(names.lines.map((l) => [l.id, l]));
  const linesOfGroup = (groupId: Id | null) =>
    merged.filter((r) => r.kind === "line" && r.groupId === groupId);

  /** The snapshot's real figure for a row in a closed month; null: unknown. */
  const snapshotActual = (row: YearGridRow, month: MonthKey): Cents | null => {
    const close = liveClose(names.closes, month);
    if (!close) return null;
    if (row.kind === "unplanned") return close.snapshot.unplanned;
    if (close.snapshot.lines.length === 0) return null;
    const ids =
      row.kind === "line"
        ? [row.lineId]
        : linesOfGroup(row.groupId).map((r) => r.lineId);
    return ids.reduce<Cents>(
      (sum, id) =>
        sum + (close.snapshot.lines.find((l) => l.lineId === id)?.actual ?? 0),
      0,
    );
  };

  const rows: GridRow[] = [];
  // Groups shown as their one line: that line is a row of its own.
  const shownAsLine = new Set<Id>();
  for (const row of merged) {
    const group = row.groupId ? groups.get(row.groupId) : undefined;
    const line = row.lineId ? lines.get(row.lineId) : undefined;
    if (row.kind === "group") {
      // A group with one line of the same name shows only the line.
      const own = linesOfGroup(row.groupId);
      const only = own.length === 1 ? lines.get(own[0]?.lineId as Id) : null;
      if (only && group && only.name === group.name) {
        shownAsLine.add(group.id);
        continue;
      }
    }
    const label =
      row.kind === "unplanned"
        ? GRID_COPY.unplanned
        : row.kind === "group"
          ? (group?.name ?? "")
          : (line?.name ?? "");
    const lineIds =
      row.kind === "line"
        ? [row.lineId as Id]
        : linesOfGroup(row.groupId).map((r) => r.lineId as Id);
    // Income over its plan is good news, not an overspend.
    const spends = lineIds.some((id) => {
      const kind = lines.get(id)?.kind;
      return kind !== undefined && kind !== "income";
    });
    const cells: GridCell[] = row.cells.map((cell, i) => {
      const column = cols[i] as YearGridColumn;
      const future = column.status === "future";
      const where = `${label}, ${monthWords(cell.month, currentYear)}`;
      const tooltip = [where];
      const spoken: string[] = [where];
      if (future) {
        if (cell.planned !== null) {
          tooltip.push(`Prévu ${formatMoney(cell.planned)}`);
          spoken.push(spokenMoney(cell.planned, { planned: true }));
        }
      } else {
        if (cell.actual !== null) {
          tooltip.push(`Réel ${formatMoney(cell.actual)}`);
          spoken.push(`réel ${spokenMoney(cell.actual)}`);
        }
        if (cell.planned !== null) {
          tooltip.push(`Prévu ${formatMoney(cell.planned)}`);
          spoken.push(`prévu ${spokenMoney(cell.planned)}`);
        }
        if (cell.actual !== null && cell.planned !== null) {
          const diff = difference(cell.actual, cell.planned);
          const said = spokenDifference(cell.actual, cell.planned);
          if (diff && said) {
            tooltip.push(diff);
            spoken.push(said);
          }
        }
      }
      const before =
        column.status === "closed" ? snapshotActual(row, cell.month) : null;
      const changed =
        before !== null && cell.actual !== null && cell.actual !== before;
      if (changed) {
        tooltip.push(GRID_COPY.changed);
        spoken.push(GRID_COPY.changed.toLocaleLowerCase("fr-FR"));
      }
      let href: string | null = null;
      if (!future) {
        href =
          row.kind === "unplanned"
            ? unplannedActivityHref(cell.month)
            : linesActivityHref(lineIds, cell.month);
      } else if (row.kind === "line") {
        href = `/plan?month=${cell.month}&line=${row.lineId}`;
      }
      return {
        month: cell.month,
        actual: future ? null : euro(cell.actual),
        planned: euro(cell.planned),
        future,
        changed,
        over:
          !future &&
          spends &&
          cell.actual !== null &&
          cell.planned !== null &&
          cell.actual > cell.planned,
        toClose: false,
        due:
          column.status === "current" &&
          cell.actual === null &&
          cell.planned !== null,
        tooltip,
        label: spoken.join(", "),
        href,
      };
    });
    rows.push({
      key: rowKey(row),
      kind: row.kind,
      nested:
        row.kind === "line" &&
        row.groupId !== null &&
        groups.has(row.groupId) &&
        !shownAsLine.has(row.groupId),
      label,
      avatar:
        row.kind !== "unplanned" && group
          ? { color: group.color, icon: group.icon }
          : null,
      cells,
    });
  }

  rows.push({
    key: "total",
    kind: "total",
    nested: false,
    label: GRID_COPY.total,
    avatar: null,
    cells: cols.map((c) => totalCell(c, currentYear)),
  });

  return {
    years: yearSpans,
    columns,
    rows,
    current: Math.max(0, currentIndex),
  };
}

/** Fin du mois: what the figure is, over its planned margin. */
function totalCell(c: YearGridColumn, currentYear: number): GridCell {
  const where = `${GRID_COPY.total}, ${monthWords(c.month, currentYear)}`;
  const planned = `${GRID_COPY.margin} ${formatMoney(c.endOfMonthPlanned)}`;
  const spokenPlanned = `${GRID_COPY.margin.toLocaleLowerCase("fr-FR")} ${spokenMoney(c.endOfMonthPlanned)}`;
  const base = {
    month: c.month,
    planned: euro(c.endOfMonthPlanned),
    changed: false,
    over: false,
    due: false,
    href: null as string | null,
  };
  if (c.status === "future") {
    return {
      ...base,
      actual: null,
      future: true,
      toClose: false,
      tooltip: [planned],
      label: `${where}, ${spokenPlanned}`,
    };
  }
  if (c.status === "toClose" || c.endOfMonthActual === null) {
    return {
      ...base,
      actual: null,
      future: false,
      toClose: true,
      tooltip: [GRID_COPY.toClose, planned],
      label: `${where}, ${GRID_COPY.toClose}, ${spokenPlanned}`,
      href: `/close/${c.month}`,
    };
  }
  // Home's figure and words: below zero, _Il manque_ and a positive amount.
  const short = c.status === "current" && c.endOfMonthActual < 0;
  const name =
    c.status === "closed"
      ? GRID_COPY.leftover
      : short
        ? GRID_COPY.short
        : GRID_COPY.leftToSpend;
  const said = short ? -c.endOfMonthActual : c.endOfMonthActual;
  return {
    ...base,
    actual: euro(c.endOfMonthActual),
    future: false,
    toClose: false,
    tooltip: [`${name} ${formatMoney(said)}`, planned],
    label: `${where}, ${name.toLocaleLowerCase("fr-FR")} ${spokenMoney(said)}, ${spokenPlanned}`,
  };
}

export type GridPos = { row: number; column: number };

/**
 * The grid's keys (ahead.md § Interactions, Web keyboard): arrows move one
 * cell, Home / End go to the row's first and last month, Ctrl+Home /
 * Ctrl+End to the first and last cell. Null: not a grid key.
 */
export function gridKey(
  pos: GridPos,
  key: string,
  ctrl: boolean,
  size: { rows: number; columns: number },
): GridPos | null {
  const lastRow = size.rows - 1;
  const lastColumn = size.columns - 1;
  const clamp = (row: number, column: number) => ({
    row: Math.min(lastRow, Math.max(0, row)),
    column: Math.min(lastColumn, Math.max(0, column)),
  });
  switch (key) {
    case "ArrowRight":
      return clamp(pos.row, pos.column + 1);
    case "ArrowLeft":
      return clamp(pos.row, pos.column - 1);
    case "ArrowDown":
      return clamp(pos.row + 1, pos.column);
    case "ArrowUp":
      return clamp(pos.row - 1, pos.column);
    case "Home":
      return ctrl ? { row: 0, column: 0 } : { row: pos.row, column: 0 };
    case "End":
      return ctrl
        ? { row: lastRow, column: lastColumn }
        : { row: pos.row, column: lastColumn };
    default:
      return null;
  }
}
