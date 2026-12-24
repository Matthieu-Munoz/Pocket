import {
  type Cents,
  formatMoney,
  type IsoDate,
  type LineType,
  type LocalState,
  type MonthKey,
  type MonthStartRule,
  monthInputWithRules,
  monthName,
  UNDATED_COPY,
} from "@pocket/shared";
import { useCallback } from "react";
import { rulesOrDefault } from "./plan-data";
import { useStoreView } from "./pocket-store";

export function usePlanInput(
  rules: MonthStartRule[],
  today: IsoDate,
  month: MonthKey,
) {
  return useStoreView(
    useCallback(
      (state: LocalState) =>
        monthInputWithRules(state, rulesOrDefault(rules, today), month),
      [month, rules, today],
    ),
  );
}

export const KINDS: Record<
  LineType,
  { label: string; title: string; placeholder: string }
> = {
  income: { label: "Revenu", title: "Nouveau revenu", placeholder: "Salaire" },
  bill: {
    label: "Dépense à date fixe",
    title: "Nouvelle dépense à date fixe",
    placeholder: "Loyer",
  },
  undated: {
    label: "Dépense sans date fixe",
    title: UNDATED_COPY.newTitle,
    placeholder: UNDATED_COPY.example,
  },
  spending: {
    label: "Dépense au fil du mois",
    title: "Nouvelle dépense au fil du mois",
    placeholder: "Courses",
  },
  savings: {
    label: "Épargne",
    title: "Nouvelle épargne",
    placeholder: "Vacances",
  },
};
export function euros(value: number, full = false) {
  return formatMoney(value as Cents, {
    centsMode: full ? "always" : "hideZero",
  });
}
export const monthLabel = (m: MonthKey, short = false) =>
  monthName(Number(m.slice(5)), short ? "short" : "long");

// Only a local, acknowledged write can mark a row when the stack returns.
let saved: string | null = null;
export function noteSaved(id: string) {
  saved = id;
}
/**
 * Whether one waits for Plan to show it. A line saved from outside Plan is
 * simply there on the next visit, with its outline: nothing moves for it.
 */
export const savedWaits = () => saved !== null;
export function takeSaved() {
  const id = saved;
  saved = null;
  return id;
}

export function stepAmount(cents: number, dir: 1 | -1): Cents {
  const step =
    cents >= 50000 ? 1000 : cents >= 10000 ? 500 : cents > 2000 ? 100 : 50;
  return Math.max(
    0,
    ((dir === 1 ? Math.floor : Math.ceil)(cents / step) + dir) * step,
  ) as Cents;
}
