// The pots as small pockets, filled up to their goal
// (docs/design/components/pocket-objects.md § Filled pocket).

import type { GroupColor } from "../../domain/groups";
import type { Cents, Id } from "../../domain/primitives";
import type { MonthInput } from "../../engine/types";
import { formatMoney, spokenMoney } from "../../format/money";

export type ObjectPot = {
  id: Id;
  name: string;
  icon: string;
  color: GroupColor;
  balance: Cents;
  goal: Cents | null;
};

export type FilledPocketView = {
  id: Id;
  name: string;
  icon: string;
  color: GroupColor;
  /** _1 800 €_. */
  amount: string;
  /** _sur 3 000 €_, _sans objectif_, _objectif atteint_. */
  goal: string;
  /** 0 to 1; full without a goal. */
  level: number;
  /** Where it will be later, 0 to 1: Comptes only, never on Home. */
  laterLevel?: number;
  spoken: string;
};

const POTS = 6;

/** `pots`: the active ones, in Comptes' order. */
export function potsView(pots: readonly ObjectPot[]): {
  pots: FilledPocketView[];
  /** _Toutes les poches (9)_; null when they all show. */
  all: string | null;
} {
  return {
    pots: pots.slice(0, POTS).map(filledPocket),
    all: pots.length > POTS ? `Toutes les poches (${pots.length})` : null,
  };
}

export function potColor(
  id: Id,
  { lines, groups }: Pick<MonthInput, "groups" | "lines">,
): GroupColor {
  const line = lines.find(
    (l) => l.kind === "savings" && l.potId === id && l.archivedAt === null,
  );
  return groups.find((g) => g.id === line?.groupId)?.color ?? "mimosa";
}

export function pocketLevel(balance: Cents, goal: Cents | null) {
  return balance <= 0 ? 0 : goal === null ? 1 : Math.min(1, balance / goal);
}

export function filledPocket(pot: ObjectPot): FilledPocketView {
  const { id, name, icon, color, balance, goal } = pot;
  const reached = goal !== null && balance >= goal;
  const words =
    goal === null
      ? "sans objectif"
      : reached
        ? "objectif atteint"
        : `sur ${formatMoney(goal)}`;
  return {
    id,
    name,
    icon,
    color,
    amount: formatMoney(balance),
    goal: words,
    level: pocketLevel(balance, goal),
    spoken: `${name}, ${spokenMoney(balance)}${
      goal === null || reached ? `, ${words}` : ` sur ${spokenMoney(goal)}`
    }`,
  };
}
