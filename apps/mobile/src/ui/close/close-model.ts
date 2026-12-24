// The month close on Android, pure (month-close.md § Android layout, § Closed
// month summary, § States, § Accessibility; pocket-components § Close line
// row, § Leftover choice; Phase 5 plan, Task MC1). The route reads its state
// from the phone's data, offline as online: a closed month's summary from
// its snapshot, an open month's steps from `closePreview` on the local month
// input (the queue applied). Closing and reopening are the store's, online.
//
// Settled here:
// - A line planned or spent this month shows; a line neither planned nor
//   spent (a skipped bill, a yearly one) doesn't.
// - Collapsed under _Toutes les lignes_: income, bills and savings equal to
//   plan (the wireframe shows no Revenus row), never a spending or rollover
//   line.
// - The pot select lists the pot the latest close sent to first, then plan
//   order; covering a deficit offers only pots with money available.
// - A closed summary whose chosen amount a pot covered says the hero's
//   _Clôturé, couvert par la poche [poche]_ (09-content has no _Mis dans la
//   poche_ form for a cover). On a reclose after a done transfer the chosen
//   amount is the difference, not the leftover.
import {
  type CarriedEntry,
  type Cents,
  CLOSE_COPY,
  type ClosePot,
  type ClosePreview,
  capitalize,
  closedOnText,
  closeEquation,
  closeFirstText,
  closeLineOverTag,
  closePreview,
  formatDayMonth,
  formatMoney,
  type Group,
  type Id,
  type IsoDate,
  ignoredCloseTransferText,
  type LeftoverChoice,
  type LeftoverSplit,
  type Line,
  type LineKind,
  type LineOverride,
  lateChangeNote,
  leftoverExplanation,
  leftoverTitle,
  liveClose,
  type MonthClose,
  type MonthInput,
  type MonthKey,
  type MonthSnapshot,
  type MonthStartRule,
  monthKeySchema,
  monthName,
  monthNotOverText,
  monthOverAfter,
  monthToClose,
  type PendingTransfer,
  type PotWithBalance,
  parseMoney,
  parseMonthKey,
  partialCoverText,
  plural,
  potAfterMoveText,
  potAvailable,
  type ReplacedOverride,
  reopenFirstText,
  rolloverCarryText,
  type SnapshotLine,
  sinceMonth,
  skippedRows,
  spokenMoney,
  withDe,
} from "@pocket/shared";
import { monthInputFor } from "@/data/month-input";
import type { LocalData } from "@/data/view";

const C = CLOSE_COPY;

const ALWAYS = { centsMode: "always" } as const;

/** _novembre_. */
function monthOnly(month: MonthKey): string {
  return monthName(parseMonthKey(month)[1], "long");
}

function nextMonthOf(month: MonthKey): MonthKey {
  const [y, m] = parseMonthKey(month);
  return (
    m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`
  ) as MonthKey;
}

/** The first budget month (setup's), or null before setup. */
function firstMonthOf(data: Pick<LocalData, "rules">): MonthKey | null {
  return data.rules.map((r) => r.fromMonth).sort()[0] ?? null;
}

// ---- the route's state ----

export type CloseScreenState =
  | { kind: "loading" }
  | { kind: "notFound" }
  /** _Décembre se termine le 4 janvier._ No close action. */
  | { kind: "notOver"; text: string }
  /** _Clôture d’abord octobre._ with _Clôturer octobre_. */
  | { kind: "closeFirst"; month: MonthKey; text: string; button: string }
  /** A month older than the phone's data: only the server can compute it. */
  | { kind: "unavailable" }
  | {
      kind: "closed";
      close: MonthClose;
      firstMonth: boolean;
      /** _Modifié après clôture_ (the store's, derived); absent: from the carries. */
      lateChange?: Cents | null;
      /** The close's two amounts (D14, `leftoverSplitOf`); absent: from its choice. */
      split?: LeftoverSplit;
      /** The pots, with their balance now. */
      pots?: ClosePot[];
      /** Its leftover transfer, to mark _C’est fait_. */
      transfers?: PendingTransfer[];
    }
  | {
      kind: "open";
      preview: ClosePreview;
      input?: MonthInput;
      firstMonth: boolean;
      /** The month's overrides (the store's); absent: the cache's. */
      overrides?: readonly MonthOverride[];
      /** The pots the leftover can go to, with their balance. */
      pots?: ClosePot[];
    };

/** An override as the close reads it: the usual amount a skip replaces. */
export type MonthOverride = Pick<LineOverride, "lineId" | "month" | "amount">;

/** Which state `/close/[month]` shows today, from the phone's data. */
export function closeScreenState(
  data: LocalData | null,
  param: string,
  today: IsoDate,
): CloseScreenState {
  if (!data) return { kind: "loading" };
  const parsed = monthKeySchema.safeParse(param);
  const first = firstMonthOf(data);
  if (!parsed.success || first === null) return { kind: "notFound" };
  const month = parsed.data;
  if (month < first) return { kind: "notFound" };
  const firstMonth = month === first;
  const close = liveClose(data.closes, month);
  if (close) return { kind: "closed", close, firstMonth };
  if (today <= monthOverAfter(month, data)) {
    return { kind: "notOver", text: monthNotOverText(month, data) };
  }
  const earliest = monthToClose(data.closes, data, today);
  if (earliest !== null && earliest < month) {
    return {
      kind: "closeFirst",
      month: earliest,
      text: closeFirstText(earliest),
      button: closeLabel(earliest),
    };
  }
  const input = monthInputFor(data, month, today);
  if (!input) return { kind: "unavailable" };
  return { kind: "open", preview: closePreview(input, []), input, firstMonth };
}

// ---- the steps ----

export type CloseStep = "due" | "lines" | "leftover";

/** _Toujours à valider_ only when due items were left when the flow opened. */
export function closeSteps(withDue: boolean): CloseStep[] {
  return withDue ? ["due", "lines", "leftover"] : ["lines", "leftover"];
}

/** _Clôture de novembre_. */
export function closeTitle(month: MonthKey): string {
  return `Clôture de ${monthOnly(month)}`;
}

/** _Clôturer novembre_. */
export function closeLabel(month: MonthKey): string {
  return `Clôturer ${monthOnly(month)}`;
}

/** The reopen dialog's title: _Rouvrir novembre ?_ */
export function reopenTitle(month: MonthKey): string {
  return `Rouvrir ${monthOnly(month)}\u202f?`;
}

/** _Étape 1 sur 3_. */
export function stepText(index: number, total: number): string {
  return `Étape ${index + 1} sur ${total}`;
}

/** _Étape 2 sur 3 : Lignes_. */
export function stepSpoken(
  index: number,
  total: number,
  step: CloseStep,
): string {
  return `${stepText(index, total)} : ${C.steps[step]}`;
}

/** The summary's overflow: _Plus d’actions pour novembre_ (09-content § Accessibility labels). */
export function moreActionsLabel(month: MonthKey): string {
  return `Plus d’actions pour ${monthOnly(month)}`;
}

// ---- step 2: the lines ----

export type CloseLineView = {
  lineId: Id;
  name: string;
  group: Group | null;
  /** _141,30 €_, ink. */
  real: string;
  /** _prévu 150 €_. */
  planned: string;
  /** _150 €_: the part of `planned` drawn in pencil. */
  plannedAmount: string;
  /** _8,70 € de moins que prévu_, _Rien dépensé_, _30 € reportés sur décembre_. */
  difference: string;
  /**
   * Over its plan (round 2, item 7): Home's `+20 €` tag after _prévu_,
   * not spoken (the difference says it); null when not over or income.
   */
  overTag: string | null;
  /** The words say an overspend: ink (`pocket.over`), a tone step, never a color. */
  over: boolean;
  /** A rollover carry: the `redo` icon before the words. */
  carry: boolean;
  /**
   * Left _à valider_ and skipped at close (C3): _68 € d’habitude_, pencil,
   * after its difference (_Pas ce mois-ci · 68 € d’habitude_, as on the
   * web); it reads _prévu 0 €_ and counts 0 €. Null on every other row.
   */
  skipped: string | null;
  /** Under _Toutes les lignes_ until expanded. */
  collapsed: boolean;
  spoken: string;
};

export type CloseKindSection = {
  kind: LineKind;
  title: string;
  /** Real total, ink, with cents. */
  real: string;
  /** Planned total, pencil. */
  planned: string;
  spoken: string;
  rows: CloseLineView[];
};

/** One term of the equation that ends the table (C3), real figures in ink. */
export type CloseEquationRow = {
  /** _Revenus_, _Reporté de novembre_, _Dépenses à date fixe_, …, _Reporté sur décembre_. */
  label: string;
  /** The operator before the amount (U+2212 for minus); none on the first term. */
  sign: "+" | "−" | null;
  /** _1 191,68 €_, unsigned, with cents. */
  amount: string;
};

export type CloseEquationView = {
  terms: CloseEquationRow[];
  /** _Reste du mois_, after the rule, weight 600. */
  label: string;
  /** _126,40 €_ (U+2212 when negative). */
  result: string;
  /** The list read in its order, the operator spoken (one focus stop). */
  spoken: string;
  /** _Reste du mois 126 euros 40._: step 2's result up front (audit question 11). */
  resultSpoken: string;
};

/** The items skipped at close: a closed month's `effects`, or `openSkipped`. */
export type SkippedInput = {
  lineIds: readonly Id[];
  replacedOverrides: readonly ReplacedOverride[];
};

export type CloseLinesView = {
  /** _5 nov. → 4 déc._; a first month adds _· depuis le 15 décembre_. */
  range: string;
  sections: CloseKindSection[];
  /**
   * _Hors plan_ with the kinds' anatomy (C3): its real total in ink, then
   * under its name _rien de prévu_ in pencil and its count.
   */
  unplanned: { real: string; planned: string; count: string; spoken: string };
  /** The equation that ends the table: the parts make _Reste du mois_. */
  equation: CloseEquationView;
  /** How many rows _Toutes les lignes_ expands. */
  hidden: number;
  /** _Inclut ce qui s’est passé avant Pocket._ (the first month). */
  note: string | null;
};

const KINDS: LineKind[] = ["income", "bill", "spending", "savings"];

function difference(
  row: SnapshotLine,
  month: MonthKey,
): { text: string; spoken: string; carry: boolean } {
  const carried = rolloverCarryText(row.rolloverCarry, month);
  if (carried) {
    const amount = Math.abs(row.rolloverCarry);
    return {
      text: carried,
      spoken: carried.replace(formatMoney(amount), spokenMoney(amount)),
      carry: true,
    };
  }
  if (row.kind === "spending" && row.actual === 0 && row.planned > 0)
    return { text: C.nothingSpent, spoken: C.nothingSpent, carry: false };
  const gap = row.actual - row.planned;
  if (gap === 0)
    return { text: C.asPlanned, spoken: C.asPlanned, carry: false };
  const words = gap > 0 ? "de plus que prévu" : "de moins que prévu";
  return {
    text: `${formatMoney(Math.abs(gap))} ${words}`,
    spoken: `${spokenMoney(Math.abs(gap))} ${words}`,
    carry: false,
  };
}

/**
 * What a line spent, spoken (09-content § Month close): _rien dépensé_ for
 * nothing, the participle agreeing with the amount as French does (singular
 * under 2: _1 euro dépensé_, _1 centime dépensé_; plural from 2, and with
 * cents after the euros: _1 euro 50 dépensés_, _141 euros 30 dépensés_).
 */
export function spentSpoken(cents: number): string {
  if (cents === 0) return "rien dépensé";
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100);
  const rest = abs % 100;
  const many = euros === 0 ? rest > 1 : euros > 1 || rest > 0;
  return `${spokenMoney(cents)} ${many ? "dépensés" : "dépensé"}`;
}

/**
 * An open month's items skipped at close (C3): the lines of the due items
 * still _à valider_ (the close skips them), each once, with what the close
 * will record as `effects`: the owner's own overrides of that month a skip
 * replaces (not a 0 € one, which is a skip already), whose amount is the
 * usual one; without one the shared `skippedRows` uses the line's amount. An
 * item skipped before (in step 1, or on Home) is resolved already: the close
 * doesn't record it, so neither step 2 nor the closed summary lists it.
 */
export function openSkipped(
  preview: Pick<ClosePreview, "month" | "unresolved" | "undone">,
  overrides: readonly Pick<LineOverride, "lineId" | "month" | "amount">[],
): SkippedInput {
  // With the purchases with no date not made: the close skips them too.
  const left = [...preview.unresolved, ...(preview.undone ?? [])];
  const lineIds = [...new Set(left.map((u) => u.lineId))].sort();
  const skipped = new Set<Id>(lineIds);
  return {
    lineIds,
    replacedOverrides: overrides
      .filter(
        (o) =>
          o.month === preview.month && skipped.has(o.lineId) && o.amount !== 0,
      )
      .map((o) => ({ lineId: o.lineId, amount: o.amount })),
  };
}

/**
 * Step 2 of an open month: its lines with the items the close will skip,
 * from the live preview (the server's `skippedLineIds` are its unresolved
 * items at close time), so step 2 and the closed summary list the same rows.
 */
export function stepLinesView(
  preview: ClosePreview,
  ctx: {
    lines: Line[];
    groups: Group[];
    firstMonth: boolean;
    /** The budget's: a first month started from its balances says since when. */
    rules?: MonthStartRule[];
    /** The month's overrides: the usual amounts the skips replace. */
    overrides: readonly MonthOverride[];
  },
): CloseLinesView {
  return closeLinesView(preview, {
    ...ctx,
    skipped: openSkipped(preview, ctx.overrides),
  });
}

/** The equation's view from the shared `closeEquation` (C3). */
function equationView(
  snapshot: MonthSnapshot,
  rules?: MonthStartRule[],
): CloseEquationView {
  // A zero term has no row and isn't spoken (audit question 2): shared's.
  const eq = closeEquation(snapshot, snapshot.month, rules);
  return {
    terms: eq.terms.map((t, i) => ({
      label: t.label,
      sign: i === 0 && t.sign === "+" ? null : t.sign,
      amount: formatMoney(t.amount, ALWAYS),
    })),
    label: C.steps.leftover,
    result: formatMoney(eq.result, ALWAYS),
    spoken: eq.spoken,
    resultSpoken: `${C.steps.leftover} ${spokenMoney(eq.result)}.`,
  };
}

/**
 * Step 2's content, and the closed summary's: kinds, lines, the items
 * skipped at close, hors plan and the equation.
 */
export function closeLinesView(
  snapshot: MonthSnapshot,
  ctx: {
    lines: Line[];
    groups: Group[];
    firstMonth: boolean;
    rules?: MonthStartRule[];
    /** The items skipped at close; none when absent (a close before Phase 5). */
    skipped?: SkippedInput;
  },
): CloseLinesView {
  const lineById = new Map(ctx.lines.map((l) => [l.id, l]));
  const groupById = new Map(ctx.groups.map((g) => [g.id, g]));
  const skipped = new Map(
    skippedRows({
      lineIds: ctx.skipped?.lineIds ?? [],
      lines: ctx.lines,
      replacedOverrides: ctx.skipped?.replacedOverrides ?? [],
    }).map((r) => [r.lineId, r]),
  );
  // A skipped item counts 0 €: one with a real amount was validated since.
  const isSkipped = (r: SnapshotLine) =>
    skipped.has(r.lineId) && r.actual === 0;
  const skippedRow = (lineId: Id): CloseLineView[] => {
    const line = lineById.get(lineId);
    const item = skipped.get(lineId);
    if (!line || !item) return [];
    return [
      {
        lineId,
        name: line.name,
        group: groupById.get(line.groupId) ?? null,
        real: formatMoney(0, ALWAYS),
        // 0 € in both columns, as on the web (month-close.md § Step 2).
        planned: `prévu ${formatMoney(0)}`,
        plannedAmount: formatMoney(0),
        difference: C.skip,
        overTag: null,
        over: false,
        carry: false,
        skipped: item.meta,
        collapsed: false,
        spoken: `${line.name}, ${C.skip.toLowerCase()}, ${spokenMoney(item.usual)} d’habitude.`,
      },
    ];
  };
  const listed = new Set(snapshot.lines.map((r) => r.lineId));
  const rowsOf = (kind: LineKind): CloseLineView[] => [
    ...snapshot.lines
      .filter((r) => r.kind === kind)
      .filter((r) => r.planned !== 0 || r.actual !== 0 || isSkipped(r))
      .flatMap((r) => {
        if (isSkipped(r)) return skippedRow(r.lineId);
        const line = lineById.get(r.lineId);
        if (!line) return [];
        const diff = difference(r, snapshot.month);
        const real =
          kind === "income" ? spokenMoney(r.actual) : spentSpoken(r.actual);
        // _rien dépensé_ already says it: no _Rien dépensé_ again after.
        const said =
          kind !== "income" && r.actual === 0 && diff.spoken === C.nothingSpent
            ? ""
            : `, ${diff.spoken}`;
        return [
          {
            lineId: r.lineId,
            name: line.name,
            group: groupById.get(line.groupId) ?? null,
            real: formatMoney(r.actual, ALWAYS),
            planned: `prévu ${formatMoney(r.planned)}`,
            plannedAmount: formatMoney(r.planned),
            difference: diff.text,
            carry: diff.carry,
            skipped: null,
            overTag: closeLineOverTag(r),
            over: r.actual > r.planned,
            collapsed:
              kind !== "spending" && !line.rollover && r.actual === r.planned,
            spoken: `${line.name}, ${real}, ${spokenMoney(r.planned, { planned: true })}${said}.`,
          },
        ];
      }),
    // A skipped line the snapshot doesn't list: last in its kind.
    ...[...skipped.keys()]
      .filter((id) => !listed.has(id) && lineById.get(id)?.kind === kind)
      .flatMap(skippedRow),
  ];
  const totals: Record<LineKind, [number, number]> = {
    income: [snapshot.income, snapshot.planned.income],
    bill: [snapshot.bills, snapshot.planned.bills],
    spending: [snapshot.spending, snapshot.planned.spending],
    savings: [snapshot.savings, snapshot.planned.savings],
  };
  const sections = KINDS.map((kind): CloseKindSection => {
    const [real, planned] = totals[kind];
    const title = C.kinds[kind];
    return {
      kind,
      title,
      real: formatMoney(real, ALWAYS),
      planned: formatMoney(planned),
      spoken: `${title}, ${spokenMoney(real)} sur ${spokenMoney(planned, { planned: true })}.`,
      rows: rowsOf(kind),
    };
  });
  const n = snapshot.unplannedCount;
  const range = `${formatDayMonth(snapshot.range.start)} → ${formatDayMonth(snapshot.range.end)}`;
  const since = sinceMonth(snapshot.month, ctx.rules ?? []);
  const count = `${n} ${plural(n, "dépense")}`;
  return {
    range: since ? `${range} · ${since}` : range,
    sections,
    unplanned: {
      real: formatMoney(snapshot.unplanned, ALWAYS),
      planned: C.nothingPlanned,
      count,
      spoken: `${C.kinds.unplanned}, ${spentSpoken(snapshot.unplanned)}, ${C.nothingPlanned}, ${count}.`,
    },
    equation: equationView(snapshot, ctx.rules),
    hidden: sections.flatMap((s) => s.rows).filter((r) => r.collapsed).length,
    // A started month counts nothing from before: the note isn't true of it.
    note: ctx.firstMonth && !since ? C.firstMonth : null,
  };
}

// ---- step 3: the leftover ----

export type LeftoverOption = {
  value: "pot" | "carry";
  label: string;
  description: string;
  /** The description with its figure in words (MF-2). */
  descriptionSpoken: string;
  disabled: boolean;
  /** _Crée d’abord une poche_ on a disabled pot option. */
  note: string | null;
};

export type PotChoice = { id: Id; name: string };

export type LeftoverView = {
  /** The month's leftover: _126,40 €_, _−150,00 €_ (ink, U+2212). */
  amount: number;
  text: string;
  /** _Reste du mois de novembre : 126 euros 40._ */
  spoken: string;
  /** _156,40 € restaient le 4 décembre, moins 30 € reportés sur Cadeaux._ */
  explanation: string;
  /** The same in words: _156 euros 40 restaient le 4 décembre, …_ (MF-2). */
  explanationSpoken: string;
  /** _Déjà mis dans la poche Voyage : 126,40 €_ (a reclose after a done transfer). */
  already: string | null;
  alreadySpoken: string | null;
  /** What the choice moves: the leftover less what was already sent. */
  toChoose: number;
  /** _Que faire des 126,40 € ?_, _Comment couvrir ces 150 € ?_, _Rien à reporter._ */
  title: string;
  /** The radio group's spoken name: _Que faire des 126 euros 40 ?_ */
  titleSpoken: string;
  options: LeftoverOption[];
  /** The pot select's pots, the last used first. */
  pots: PotChoice[];
  noPots: boolean;
};

/** An amount as `formatMoney` writes it, its minus included: _126,40 €_, _−20 €_. */
const SHOWN_AMOUNT =
  /[\u2212-]?\d{1,3}(?:[\u202F\u00A0 ]\d{3})*(?:,\d{2})?\u00A0€/g;

/**
 * A sentence with its € figures in words, for TalkBack (10-accessibility §
 * Money): _156 euros 40 restaient le 4 décembre_ (ledger MF-2).
 */
export function amountsInWords(text: string): string {
  return text.replace(SHOWN_AMOUNT, (shown) => {
    const cents = parseMoney(shown);
    return cents === null ? shown : spokenMoney(cents);
  });
}

/** The pots a choice can use, the one the latest close sent to first. */
function potChoices(
  pots: PotWithBalance[],
  closes: MonthClose[],
  covering: boolean,
): PotChoice[] {
  const lastUsed = [...closes]
    .filter((c) => c.leftoverChoice?.kind === "pot")
    .sort((a, b) => (a.closedAt < b.closedAt ? 1 : -1))[0]?.leftoverChoice;
  const lastId = lastUsed?.kind === "pot" ? lastUsed.potId : null;
  const live = pots
    .filter((p) => p.archivedAt === null)
    .filter((p) => !covering || potAvailable(p) > 0)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const first = live.filter((p) => p.id === lastId);
  return [...first, ...live.filter((p) => p.id !== lastId)].map((p) => ({
    id: p.id,
    name: p.name,
  }));
}

export function leftoverView(
  preview: ClosePreview,
  ctx: { pots: PotWithBalance[]; lines: Line[]; closes: MonthClose[] },
): LeftoverView {
  const month = preview.month;
  const sent = preview.alreadySent;
  const toChoose = preview.leftover - (sent?.amount ?? 0);
  const next = monthOnly(nextMonthOf(month));
  const covering = toChoose < 0;
  const pots = potChoices(ctx.pots, ctx.closes, covering);
  const noPots = pots.length === 0;
  // The title's amount (shared `leftoverTitle`), to speak it in its place.
  const abs = formatMoney(Math.abs(toChoose));
  // A real amount always shows its cents (the money sweep).
  const real = formatMoney(Math.abs(toChoose), ALWAYS);
  const keepText = covering
    ? `${real} de moins à dépenser en ${next}.`
    : `${real} de plus à dépenser en ${next}.`;
  const keep: LeftoverOption = {
    value: "carry",
    label: `Garder pour ${next}`,
    description: keepText,
    descriptionSpoken: amountsInWords(keepText),
    disabled: false,
    note: null,
  };
  const potText = covering ? C.fromPotConsequence : C.toPotConsequence;
  const pot: LeftoverOption = {
    value: "pot",
    label: covering ? C.coverFromPot : C.toPot,
    description: potText,
    descriptionSpoken: amountsInWords(potText),
    disabled: noPots,
    note: noPots ? C.noPots : null,
  };
  const options = toChoose === 0 ? [] : covering ? [keep, pot] : [pot, keep];
  const sentPot = sent ? ctx.pots.find((p) => p.id === sent.potId) : null;
  const title = leftoverTitle(toChoose);
  const explanation = leftoverExplanation(
    preview,
    ctx.lines.map((l) => ({ id: l.id, name: l.name })),
  );
  const already =
    sent && sentPot
      ? `Déjà mis dans la poche ${sentPot.name} : ${formatMoney(sent.amount, ALWAYS)}`
      : null;
  return {
    amount: preview.leftover,
    text: formatMoney(preview.leftover, ALWAYS),
    spoken: `Reste du mois ${withDe(monthOnly(month))} : ${spokenMoney(preview.leftover)}.`,
    explanation,
    explanationSpoken: amountsInWords(explanation),
    already,
    alreadySpoken: already === null ? null : amountsInWords(already),
    toChoose,
    title,
    titleSpoken:
      toChoose === 0
        ? title
        : title.replace(abs, spokenMoney(Math.abs(toChoose))),
    options,
    pots,
    noPots,
  };
}

/** _Voyage : 1 800,00 € sur 3 000 €_: a pot with a target after the move; null without one. */
export function potAfterText(
  pot: PotWithBalance,
  amount: number,
): string | null {
  return potAfterMoveText(pot, amount);
}

/** A pot that holds less than the deficit covers what it has (approved 10 December). */
export function coverNote(
  pot: PotWithBalance,
  deficit: number,
  month: MonthKey,
): string | null {
  const need = Math.abs(deficit);
  const has = potAvailable(pot);
  if (has >= need) return null;
  return partialCoverText(pot.name, has, need - has, month);
}

/**
 * `POST close`'s choice: null for a zero leftover; throws _Choisis quoi
 * faire du reste_ when one is needed and none was made.
 */
export function closeRequest(
  toChoose: number,
  choice: "pot" | "carry" | null,
  potId: Id | null,
): LeftoverChoice | null {
  if (toChoose === 0) return null;
  if (choice === "carry") return { kind: "carry" };
  if (choice === "pot" && potId !== null) return { kind: "pot", potId };
  throw new Error(CLOSE_COPY.noChoice);
}

// ---- the closed summary ----

export type ClosedSummaryView = {
  /** _Novembre_. */
  title: string;
  /** _Clôturé le 5 déc._ */
  subtitle: string;
  /** _Modifié après clôture : −12 €_, the first line; null without. */
  lateChange: string | null;
  /** _126,40 €_ (amount.title). */
  leftover: string;
  leftoverSpoken: string;
  /** _Mis dans la poche Voyage_, _Gardé pour décembre : 126,40 €_; null at 0. */
  choice: string | null;
  /**
   * Its own transfer ignored (round 2, item 9), under the choice: _Mis dans
   * la poche Voyage, virement ignoré : l’argent est resté sur le compte
   * courant._; null otherwise.
   */
  ignored: string | null;
  lines: CloseLinesView;
  /** _Rouvrir_, or _Rouvre d’abord décembre._ when a later month is closed. */
  reopen: { label: string; blockedBy: MonthKey | null };
};

const LEFTOVER_KINDS: PendingTransfer["kind"][] = [
  "leftoverToPot",
  "coverFromPot",
];

/**
 * Where the close sent what it chose. A reclose after a done transfer chose
 * only the difference (the leftover − what was already sent), so the line
 * follows what this close wrote: its `leftover` carry (_Gardé pour décembre :
 * −12 €_), or its own transfer (created at or after `closedAt`, as the
 * server's answer reads it), to the pot (_Mis dans la poche Voyage_) or from
 * it (_Clôturé, couvert par la poche Voyage_). A reclose that moved nothing
 * (the done transfer was the whole leftover) reads _Déjà mis dans la poche
 * Voyage : 126,40 €_.
 */
function closedChoiceText(
  close: MonthClose,
  ctx: {
    pots: PotWithBalance[];
    carried: CarriedEntry[];
    pendingTransfers: PendingTransfer[];
  },
): string | null {
  const { month, snapshot } = close;
  const choice = close.leftoverChoice;
  if (choice === null) return null;
  const at = Date.parse(close.closedAt);
  const transfers = ctx.pendingTransfers.filter(
    (p) =>
      p.sourceMonth === month &&
      LEFTOVER_KINDS.includes(p.kind) &&
      p.deletedAt === null,
  );
  const signed = (p: PendingTransfer) =>
    p.kind === "leftoverToPot" ? p.amount : -p.amount;
  const own = transfers.filter((p) => Date.parse(p.createdAt) >= at);
  const sentBefore = transfers
    .filter((p) => Date.parse(p.createdAt) < at)
    .reduce((s, p) => s + signed(p), 0);
  const chosen = snapshot.leftover - sentBefore;
  if (choice.kind === "carry") {
    const kept = ctx.carried.filter(
      (c) => c.reason === "leftover" && c.fromMonth === month,
    );
    const amount =
      kept.length > 0 ? kept.reduce((s, c) => s + c.amount, 0) : chosen;
    return `Gardé pour ${monthOnly(nextMonthOf(month))} : ${formatMoney(amount, ALWAYS)}`;
  }
  const pot = ctx.pots.find((p) => p.id === choice.potId);
  if (!pot) return closedOnText(close);
  // Nothing moved this time: the transfer already done was the whole leftover.
  if (own.length === 0 && chosen === 0 && sentBefore > 0)
    return `Déjà mis dans la poche ${pot.name}\u00a0: ${formatMoney(sentBefore, ALWAYS)}`;
  // A pot that held less than the deficit: it covered what it had and the
  // rest was kept for next month (a negative `leftover` carry).
  const ownCover = own.filter((p) => p.kind === "coverFromPot");
  const rest = ctx.carried
    .filter((c) => c.reason === "leftover" && c.fromMonth === month)
    .reduce((s, c) => s + c.amount, 0);
  if (ownCover.length > 0 && rest < 0) {
    const coveredAmount = ownCover.reduce((s, p) => s + p.amount, 0);
    return partialCoverText(pot.name, coveredAmount, -rest, month);
  }
  const covered =
    own.length > 0
      ? ownCover.length > 0
      : chosen < 0 || (chosen === 0 && sentBefore < 0);
  // 09-content has no summary form for a cover: the hero's status.
  return covered
    ? `Clôturé, couvert par la poche ${pot.name}`
    : `Mis dans la poche ${pot.name}`;
}

export function closedSummaryView(
  close: MonthClose,
  ctx: {
    pots: PotWithBalance[];
    lines: Line[];
    groups: Group[];
    carried: CarriedEntry[];
    closes: MonthClose[];
    pendingTransfers: PendingTransfer[];
    accounts: { id: Id; name: string }[];
    firstMonth: boolean;
    rules?: MonthStartRule[];
    /** The store's _Modifié après clôture_ (`closeBundle`); absent: from `carried`. */
    lateChange?: Cents | null;
  },
): ClosedSummaryView {
  const { month, snapshot } = close;
  const late =
    ctx.lateChange !== undefined
      ? (ctx.lateChange ?? 0)
      : ctx.carried
          .filter((c) => c.reason === "lateChange" && c.fromMonth === month)
          .reduce((s, c) => s + c.amount, 0);
  const choiceText = closedChoiceText(close, ctx);
  const later = ctx.closes
    .filter((c) => c.reopenedAt === null && c.month > month)
    .map((c) => c.month)
    .sort();
  const blockedBy = later[later.length - 1] ?? null;
  const since = sinceMonth(month, ctx.rules ?? []);
  const lines = closeLinesView(snapshot, {
    ...ctx,
    skipped: {
      lineIds: close.effects.skippedLineIds,
      replacedOverrides: close.effects.replacedOverrides,
    },
  });
  return {
    title: capitalize(monthOnly(month)),
    subtitle: closedOnText(close),
    lateChange: lateChangeNote(late),
    leftover: formatMoney(snapshot.leftover, ALWAYS),
    leftoverSpoken: `Reste du mois ${withDe(monthOnly(month))} : ${spokenMoney(snapshot.leftover)}.`,
    choice: choiceText,
    ignored: ignoredCloseTransferText(close, ctx.pendingTransfers, ctx),
    // What the close skipped (none for a close from before Phase 5's effects).
    // The summary shows no range: its note says since when.
    lines: since ? { ...lines, note: capitalize(since) } : lines,
    reopen: {
      label: blockedBy ? reopenFirstText(blockedBy) : C.reopen,
      blockedBy,
    },
  };
}
