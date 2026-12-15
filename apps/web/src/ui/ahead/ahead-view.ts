// Les mois à venir on the web (ahead.md § Web layout: coming months, § States,
// § Accessibility; pocket-components § Coming month row; 08-data-viz §
// Coming months): the rows of the list (compact), the bar strip and the
// table (medium and up), from the store's months and milestones
// (`aheadBundle`). Pure.
import {
  type AheadResponse,
  type Cents,
  type ComingMonth,
  capitalize,
  formatMoney,
  formatMonth,
  type Id,
  type Milestone,
  type MilestoneNames,
  type MonthInput,
  type MonthKey,
  milestoneText,
  monthName,
  parseMonthKey,
  spokenMoney,
} from "@pocket/shared";

/** The screen's fixed strings (09-content § Screen copy; ahead.md § Copy). */
export const AHEAD_COPY = {
  title: "À venir",
  coming: "Les mois à venir",
  year: "Vue année",
  computed: "Calculés à partir du plan.",
  margin: "Marge prévue",
  income: "Revenus",
  bills: "Dépenses à date fixe",
  savings: "Épargne",
  spending: "Dépenses au fil du mois",
  outgoings: "Dépenses prévues",
  pots: "Poches",
  loans: "Prêts",
  views: "Vue",
  noPlan: "Rien de prévu pour l’instant",
  addLine: "Ajouter une ligne",
  rounded: "Montants en €, arrondis à l’euro",
  narrow: "La vue année se lit mieux sur un grand écran.",
} as const;

/** At most three chips per row; more becomes _+2_ (Coming month row). */
const MAX_CHIPS = 3;

export type AheadNames = Omit<MilestoneNames, "pots"> & {
  /** Pots with their own icon (the chip's leading icon). */
  pots: { id: Id; name: string; icon: string }[];
};

/** The names the rows and chips show, from today's month input. */
export function aheadNames(input: MonthInput): AheadNames {
  return {
    pots: input.pots.map((p) => ({ id: p.id, name: p.name, icon: p.icon })),
    accounts: input.accounts
      .filter((a) => a.kind === "loan")
      .map((a) => ({ id: a.id, name: a.name })),
    lines: input.lines.map((l) => ({ id: l.id, name: l.name })),
  };
}

export type ComingChip = { text: string; icon: string };

/**
 * One month's pencil bar on the scale shared by all rows, as fractions of
 * the width: `zero` is where the zero line sits (0 when no month is
 * negative), `start` and `width` the bar.
 */
export type ComingBar = { zero: number; start: number; width: number };

export type ComingRow = {
  month: MonthKey;
  /** _Janvier 2027_ */
  title: string;
  margin: Cents;
  income: Cents;
  /** Dépenses à date fixe, épargne and dépenses au fil du mois. */
  outgoings: Cents;
  bar: ComingBar;
  chips: ComingChip[];
  /** _+2_ when more than three chips; null otherwise. */
  more: string | null;
  /** Sentences under the bar: _Le plan dépasse les revenus de 120 €._, the pot shortfall. */
  notes: string[];
  /** The row's one accessible name. */
  spoken: string;
  /** Home's future-month view. */
  href: string;
};

/** The chip icon: the pot's own icon, else `request_quote` (a loan or instalment). */
function chipIcon(m: Milestone, names: AheadNames): string {
  const pot = m.potId ? names.pots.find((p) => p.id === m.potId) : undefined;
  return pot?.icon ?? "request_quote";
}

/** Notes are sentences under the bar; the rest are chips. */
const NOTE_KINDS = new Set<Milestone["kind"]>(["overPlanned", "potShort"]);

/** _Prêt étudiant terminé_ → _prêt étudiant terminé_ inside the spoken sentence. */
const lowerFirst = (text: string) =>
  text.charAt(0).toLocaleLowerCase("fr-FR") + text.slice(1);

/** The bars' shared scale: the largest positive and negative margins. */
export function barScale(margins: Cents[]): { pos: Cents; neg: Cents } {
  let pos = 0;
  let neg = 0;
  for (const m of margins) {
    if (m > pos) pos = m;
    if (-m > neg) neg = -m;
  }
  return { pos, neg };
}

export function comingBar(
  margin: Cents,
  scale: { pos: Cents; neg: Cents },
): ComingBar {
  const total = scale.pos + scale.neg;
  if (total === 0) return { zero: 0, start: 0, width: 0 };
  const zero = scale.neg / total;
  const width = Math.abs(margin) / total;
  return { zero, start: margin < 0 ? zero - width : zero, width };
}

/** _Janvier 2027, marge prévue 582 euros 35, revenus 2580 euros prévus, dépenses prévues 1997 euros 65._ */
function spokenRow(
  title: string,
  m: ComingMonth,
  outgoings: Cents,
  extras: string[],
): string {
  const parts = [
    title,
    `marge prévue ${spokenMoney(m.margin)}`,
    `revenus ${spokenMoney(m.income, { planned: true })}`,
    `dépenses prévues ${spokenMoney(outgoings)}`,
    ...extras.map(lowerFirst),
  ];
  // A note is a sentence with its own full stop.
  return `${parts.join(", ").replace(/\.$/, "")}.`;
}

/** The rows of _Les mois à venir_, in month order. */
export function comingRows(
  ahead: AheadResponse,
  names: AheadNames,
): ComingRow[] {
  const scale = barScale(ahead.months.map((m) => m.margin));
  return ahead.months.map((m) => {
    const title = capitalize(formatMonth(m.month, "long"));
    const outgoings = m.bills + m.savings + m.spending;
    const chips: ComingChip[] = [];
    const notes: string[] = [];
    for (const milestone of ahead.milestones) {
      if (milestone.month !== m.month) continue;
      const text = milestoneText(milestone, names);
      if (text === null) continue;
      if (NOTE_KINDS.has(milestone.kind)) notes.push(text);
      else chips.push({ text, icon: chipIcon(milestone, names) });
    }
    return {
      month: m.month,
      title,
      margin: m.margin,
      income: m.income,
      outgoings,
      bar: comingBar(m.margin, scale),
      chips: chips.slice(0, MAX_CHIPS),
      more: chips.length > MAX_CHIPS ? `+${chips.length - MAX_CHIPS}` : null,
      notes,
      spoken: spokenRow(title, m, outgoings, [
        ...chips.map((c) => c.text),
        ...notes,
      ]),
      href: `/?month=${m.month}`,
    };
  });
}

// ---- the table (medium and up) ----

/** _janv._: a column header; the year shows on janvier, and on the first column. */
export function shortMonth(month: MonthKey): string {
  const [, m] = parseMonthKey(month);
  return monthName(m, "short");
}

export type AheadCell = {
  /** Rounded to the euro (`1 820`), or empty when the loan has ended. */
  text: string;
  /** The exact amount, for the tooltip and the accessible name (`1 820 €`). */
  exact: string | null;
};

export type AheadTableRow = {
  key: string;
  /** The row's anchor (`pot-<id>`, `loan-<id>`): _Voir la projection_ scrolls to it. */
  anchor: string | null;
  label: string;
  /** The margin row is the table's titleSmall row. */
  emphasis: boolean;
  cells: AheadCell[];
};

export type AheadTableSection = { title: string | null; rows: AheadTableRow[] };

export type AheadColumn = {
  month: MonthKey;
  /** _janv._ */
  label: string;
  /** _Janvier 2027_ */
  title: string;
  /** The notes of a notable month (chips and sentences), for the `info` tooltip. */
  notes: string[];
  href: string;
};

const cell = (amount: Cents | undefined): AheadCell =>
  amount === undefined
    ? { text: "", exact: null }
    : {
        text: formatMoney(amount, { centsMode: "euro" }),
        exact: formatMoney(amount),
      };

/** The months across, the margin rows, then pots and loans (ahead.md § Web layout). */
export function aheadTable(
  ahead: AheadResponse,
  names: AheadNames,
): { columns: AheadColumn[]; sections: AheadTableSection[] } {
  const rows = comingRows(ahead, names);
  const columns = rows.map((r) => ({
    month: r.month,
    label: shortMonth(r.month),
    title: r.title,
    notes: [...r.chips.map((c) => c.text), ...r.notes],
    href: `/plan?month=${r.month}`,
  }));
  const figure = (
    key: string,
    label: string,
    pick: (m: ComingMonth) => Cents,
    emphasis = false,
  ): AheadTableRow => ({
    key,
    anchor: null,
    label,
    emphasis,
    cells: ahead.months.map((m) => cell(pick(m))),
  });
  const potRows: AheadTableRow[] = names.pots
    .filter((p) =>
      ahead.months.some((m) => m.pots.some((x) => x.potId === p.id)),
    )
    .map((p) => ({
      key: `pot-${p.id}`,
      anchor: `pot-${p.id}`,
      label: p.name,
      emphasis: false,
      cells: ahead.months.map((m) =>
        cell(m.pots.find((x) => x.potId === p.id)?.balance),
      ),
    }));
  // A loan shows 0 in its last month and is gone after it.
  const loanRows: AheadTableRow[] = names.accounts
    .filter((a) =>
      ahead.months.some((m) => m.loans.some((x) => x.accountId === a.id)),
    )
    .map((a) => ({
      key: `loan-${a.id}`,
      anchor: `loan-${a.id}`,
      label: a.name,
      emphasis: false,
      cells: ahead.months.map((m) =>
        cell(m.loans.find((x) => x.accountId === a.id)?.remaining),
      ),
    }));
  const sections: AheadTableSection[] = [
    {
      title: null,
      rows: [
        figure("income", AHEAD_COPY.income, (m) => m.income),
        figure("bills", AHEAD_COPY.bills, (m) => m.bills),
        figure("savings", AHEAD_COPY.savings, (m) => m.savings),
        figure("spending", AHEAD_COPY.spending, (m) => m.spending),
        figure("margin", AHEAD_COPY.margin, (m) => m.margin, true),
      ],
    },
  ];
  if (potRows.length > 0)
    sections.push({ title: AHEAD_COPY.pots, rows: potRows });
  if (loanRows.length > 0) {
    sections.push({ title: AHEAD_COPY.loans, rows: loanRows });
  }
  return { columns, sections };
}
