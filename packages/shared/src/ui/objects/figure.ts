// The pocket's first page: the month's one figure, in every state
// (docs/design/components/pocket-objects.md § Figure button).
import type { LeftToSpend, MonthSummary } from "../../api/months";
import type { Cents, Id } from "../../domain/primitives";
import { addMonths } from "../../engine/calendar";
import { formatMoney, NBSP, spokenMoney } from "../../format/money";
import type { HomeMonthKind } from "../home";
import type { PaceView } from "../home-forecast";
import { dayWords, exact, monthWord } from "./words";

/**
 * swipe: ink on the yellow stroke; plain: white, no stroke (zero); short: on
 * the hatched, outlined stroke; pencil: planned; past: white on the night pocket.
 */
export type FigureLook = "swipe" | "plain" | "short" | "pencil" | "past";

export type FigureView = {
  /** _Reste à dépenser_, _Il manque_, _Reste prévu_, _Il restait_… */
  label: string;
  /** Signed. */
  amount: Cents;
  /** _507,85 €_, cents always, never a minus: the label carries it. */
  text: string;
  look: FigureLook;
  /** Under it when the pace isn't: _Ton plan utilise tout le budget._; a past month's outcome. */
  under: string[];
  /** Of `under`, _Modifié après clôture_: a press shows what changed since. */
  late?: { text: string; spoken: string } | null;
  pace: PaceView | null;
  /** What a press opens; null: text, not a button. */
  opens: "rest" | "close" | null;
  /** The button's name, or the text's. */
  spoken: string;
  /** What a change announces: the figure alone, no instruction. */
  announced: string;
};

export type FigureInput = Pick<
  MonthSummary,
  "month" | "range" | "close" | "lateChange" | "plannedMargin"
> & {
  kind: HomeMonthKind;
  figures: Pick<LeftToSpend, "forecast" | "leftToSpend">;
  pots: readonly { id: Id; name: string }[];
  pace: PaceView | null;
};

export function figureView(input: FigureInput): FigureView {
  const { kind, figures, pace } = input;
  const of = (
    amount: Cents,
    view: Omit<FigureView, "amount" | "text" | "announced">,
  ) => ({
    amount,
    text: exact(Math.abs(amount)),
    announced: `${view.label}, ${spokenMoney(Math.abs(amount))}`,
    ...view,
  });
  const say = (label: string, amount: Cents, planned = false) =>
    `${label} ${spokenMoney(Math.abs(amount), { planned })}.`;

  if (kind === "future") {
    const amount = input.plannedMargin;
    const label = amount < 0 ? "Il manquerait" : "Reste prévu";
    return of(amount, {
      label,
      look: "pencil",
      under: [],
      pace,
      opens: null,
      spoken: say(label, amount, true),
    });
  }

  if (kind !== "current") {
    const closed = kind === "closed";
    const amount =
      (closed ? input.close?.snapshot.leftover : undefined) ??
      figures.leftToSpend;
    const label = amount < 0 ? "Il a manqué" : "Il restait";
    const under = closed ? outcomeOf(input, amount) : [];
    const late = closed ? lateOf(input) : null;
    if (late) under.push(late);
    return of(amount, {
      label,
      look: "past",
      under: under.map((u) => u.text),
      late,
      pace: null,
      opens: closed && input.close ? "close" : null,
      spoken: [say(label, amount), ...under.map((u) => `${u.spoken}.`)].join(
        " ",
      ),
    });
  }

  const amount = figures.forecast;
  const open = "Voir le calcul.";
  if (amount < 0) {
    return of(amount, {
      label: "Il manque",
      look: "short",
      under: [`pour tenir ton plan jusqu’au ${dayWords(input.range.end)}`],
      pace: null,
      opens: "rest",
      spoken: `${say("Il manque", amount)} ${open}`,
    });
  }
  const label = "Reste à dépenser";
  return of(amount, {
    label,
    look: amount === 0 ? "plain" : "swipe",
    under: amount === 0 ? ["Ton plan utilise tout le budget."] : [],
    pace: amount === 0 ? null : pace,
    opens: "rest",
    spoken: `${label}, ${spokenMoney(amount)}. ${open}`,
  });
}

/** Where a closed month's leftover went. */
function outcomeOf(
  input: FigureInput,
  amount: Cents,
): { text: string; spoken: string }[] {
  const lines: { text: string; spoken: string }[] = [];
  const choice = input.close?.leftoverChoice ?? null;
  const split = input.close?.leftoverSplit ?? null;
  const next = monthWord(addMonths(input.month, 1));
  // A shared leftover (D14): the pot's part and the next month's, each with its amount.
  if (
    choice?.kind === "pot" &&
    split &&
    split.pot !== 0 &&
    split.nextMonth !== 0
  ) {
    const pot = input.pots.find((p) => p.id === choice.potId);
    if (pot) {
      const head = `${split.pot < 0 ? "Couverts par" : "Partis dans"} la poche ${pot.name}${NBSP}: `;
      lines.push({
        text: head + formatMoney(Math.abs(split.pot)),
        spoken: head + spokenMoney(Math.abs(split.pot)),
      });
    }
    const carried = `Reporté sur ${next}${NBSP}: `;
    lines.push({
      text: carried + formatMoney(split.nextMonth, { sign: "ledger" }),
      spoken: carried + spokenMoney(split.nextMonth, { sign: "ledger" }),
    });
  } else if (choice && amount !== 0) {
    const pot =
      choice.kind === "carry"
        ? null
        : input.pots.find((p) => p.id === choice.potId);
    const text =
      choice.kind === "carry"
        ? `Gardés pour ${next}`
        : pot
          ? `${amount < 0 ? "Couverts par" : "Partis dans"} la poche ${pot.name}`
          : null;
    if (text) lines.push({ text, spoken: text });
  }
  return lines;
}

/** _Modifié après clôture : −12 €_. */
function lateOf({
  lateChange,
}: FigureInput): { text: string; spoken: string } | null {
  if (!lateChange) return null;
  const changed = `Modifié après clôture${NBSP}: `;
  return {
    text: changed + formatMoney(lateChange, { sign: "ledger" }),
    spoken: changed + spokenMoney(lateChange, { sign: "ledger" }),
  };
}
