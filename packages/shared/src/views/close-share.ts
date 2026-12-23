// Clôture's _Où vont les 126,40 € ?_ as locked (D14; docs/design/prototypes/
// cloture-point, README › Clôture): the model both apps share. Pure: the
// screen keeps a `CloseShareState` and asks this file what to draw and what
// to send. Numbers only; the words come from the close's copy object.
//
// - Nothing is chosen in advance: `to` starts null, and _Clôturer_ without a
//   choice says so (`needsChoice`).
// - A pot: its later level and balance. It takes all it can at first; − and
//   + move its share by 10 € (`CLOSE_SHARE_STEP`), the rest going to the next
//   month with its amount.
// - A month that went over (_Il a manqué 150 €_): the pots go down instead. A
//   pot gives at most what it has, and the rest comes off the next month.
// - The next month: what it adds (or takes) per day.
import type { LeftoverChoice } from "../domain/months";
import type { Id } from "../domain/primitives";
import type { Cents } from "../format/money";
import type { ClosePot } from "./close";

export const CLOSE_SHARE_STEP = 1000;

/** What the screen keeps: where it goes, and the pot's share (unsigned). */
export type CloseShareState = { to: Id | "nextMonth" | null; put: Cents };

export const CLOSE_SHARE_START: CloseShareState = { to: null, put: 0 };

export type CloseShareInput = {
  /** The leftover still to choose for (after `alreadySent`), signed. */
  leftover: Cents;
  pots: readonly Pick<ClosePot, "id" | "balance" | "available">[];
  /** Days in the next budget month: _+4 € par jour_. */
  nextMonthDays: number;
};

export type CloseShareView = {
  /** `left`: _Où vont les…_; `short`: _Où prendre les…_; `none`: _Il ne reste rien à répartir_. */
  kind: "left" | "short" | "none";
  /** Unsigned. */
  amount: Cents;
  pots: {
    id: Id;
    selected: boolean;
    /** Its balance once the share lands (or leaves). */
    after: Cents;
    /** The most it can take or give. */
    max: Cents;
  }[];
  nextMonth: {
    selected: boolean;
    /** Signed per day, floored: what the whole amount would add (or take). */
    perDay: Cents;
    /** A pot chosen: what still goes to the next month, signed; 0 if none. */
    rest: Cents;
  };
  /** − and + under a chosen pot. */
  step: {
    put: Cents;
    canLess: boolean;
    canMore: boolean;
  } | null;
  /** `month.close`'s body; null while nothing is chosen (or nothing is left). */
  choice: LeftoverChoice | null;
  /** _Clôturer_ pressed now would say _Choisis d'abord une poche ou décembre_. */
  needsChoice: boolean;
};

const maxOf = (
  input: CloseShareInput,
  pot: Pick<ClosePot, "available"> | undefined,
): Cents => {
  const a = Math.abs(input.leftover);
  if (input.leftover < 0)
    return pot ? Math.min(a, Math.max(0, pot.available)) : 0;
  return a;
};

export function closeShareView(
  input: CloseShareInput,
  state: CloseShareState,
): CloseShareView {
  const v = input.leftover;
  const a = Math.abs(v);
  const sign = v < 0 ? -1 : 1;
  const chosen =
    state.to !== null && state.to !== "nextMonth"
      ? input.pots.find((p) => p.id === state.to)
      : undefined;
  const put = chosen ? Math.min(state.put, maxOf(input, chosen)) : 0;
  const max = maxOf(input, chosen);
  const choice: LeftoverChoice | null =
    v === 0
      ? null
      : state.to === "nextMonth"
        ? { kind: "carry" }
        : chosen && put > 0
          ? { kind: "pot", potId: chosen.id, amount: sign * put }
          : null;
  return {
    kind: v === 0 ? "none" : v < 0 ? "short" : "left",
    amount: a,
    pots: input.pots.map((p) => {
      const selected = p.id === chosen?.id;
      return {
        id: p.id,
        selected,
        after: p.balance + (selected ? sign * put : 0),
        max: maxOf(input, p),
      };
    }),
    nextMonth: {
      selected: state.to === "nextMonth",
      perDay:
        input.nextMonthDays > 0
          ? sign * Math.floor(a / input.nextMonthDays)
          : 0,
      rest: chosen ? sign * (a - put) : 0,
    },
    step: chosen
      ? {
          put,
          canLess: put > Math.min(CLOSE_SHARE_STEP, max),
          canMore: put < max,
        }
      : null,
    choice,
    needsChoice: v !== 0 && choice === null,
  };
}

/** Choosing a pot (all it can take) or the next month. */
export function closeShareChoose(
  input: CloseShareInput,
  to: Id | "nextMonth",
): CloseShareState {
  if (to === "nextMonth") return { to, put: 0 };
  return {
    to,
    put: maxOf(
      input,
      input.pots.find((p) => p.id === to),
    ),
  };
}

/** − and +: the share moves by 10 €, onto the step, never under 10 € nor over its most. */
export function closeShareStep(
  input: CloseShareInput,
  state: CloseShareState,
  direction: "less" | "more",
): CloseShareState {
  if (state.to === null || state.to === "nextMonth") return state;
  const max = maxOf(
    input,
    input.pots.find((p) => p.id === state.to),
  );
  const step = CLOSE_SHARE_STEP;
  const put =
    direction === "less"
      ? Math.max(Math.min(step, max), Math.ceil(state.put / step) * step - step)
      : Math.min(max, Math.floor(state.put / step) * step + step);
  return { ...state, put };
}

/** The share typed: to the cent, between nothing and the most the pot can take
 * or give. Without a chosen pot, or for no amount, it stays as it is. */
export function closeShareSet(
  input: CloseShareInput,
  state: CloseShareState,
  put: Cents,
): CloseShareState {
  if (state.to === null || state.to === "nextMonth") return state;
  if (!Number.isSafeInteger(put) || put < 0) return state;
  const pot = input.pots.find((p) => p.id === state.to);
  return { ...state, put: Math.min(put, maxOf(input, pot)) };
}
