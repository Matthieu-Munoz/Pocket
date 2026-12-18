// The accounts as objects (docs/design/components/pocket-objects.md): the
// pocket's rows, the main account's path, the others' level cards, and the
// sheet each of them opens.
import type { Account, AccountKind } from "../../domain/accounts";
import type { GroupColor } from "../../domain/groups";
import {
  type Cents,
  diffDays,
  type Id,
  type IsoDate,
} from "../../domain/primitives";
import type { AccountPath, PathPoint } from "../../engine/account-path";
import { formatDayMonth } from "../../format/dates";
import { formatMoney, spokenMoney } from "../../format/money";
import { homePageAccounts } from "../home-pages";
import { dayWords, exact } from "./words";

/** An account with its two amounts. */
export type ObjectAccount = Pick<
  Account,
  "id" | "name" | "kind" | "starred" | "archivedAt"
> & {
  /** Today. */
  balance: Cents;
  /** On `until` (`accountsLeft`'s `left`). */
  planned: Cents;
  /** The last day of the month the account is in. */
  until: IsoDate;
};

/** Account types' icons (07-iconography.md § Accounts) and, for a card, a color. */
const LOOK: Record<AccountKind, { icon: string; color: GroupColor }> = {
  current: { icon: "account_balance", color: "bleuet" },
  savings: { icon: "savings", color: "mimosa" },
  mealVoucher: { icon: "restaurant", color: "menthe" },
  cash: { icon: "payments", color: "olive" },
  loan: { icon: "account_balance", color: "ardoise" },
};

export type PocketAccountRow = {
  id: Id;
  name: string;
  icon: string;
  /** _1 482,35 €_: cents always, so the columns line up. */
  today: string;
  /** In pencil; null: the row shows today alone (Comptes). */
  planned: string | null;
  /** _au 30 déc._, before the planned amount: a month of its own. */
  until: string | null;
  spoken: string;
};

/** The shared first amount and icon, with no second figure on Comptes. */
export function todayAccountRow(
  a: Pick<ObjectAccount, "id" | "kind" | "name" | "balance">,
): PocketAccountRow {
  return {
    id: a.id,
    name: a.name,
    icon: LOOK[a.kind].icon,
    today: exact(a.balance),
    planned: null,
    until: null,
    spoken: `${a.name}, ${spokenMoney(a.balance)}`,
  };
}

export type LevelCardView = {
  id: Id;
  name: string;
  icon: string;
  color: GroupColor;
  /** In pencil. */
  planned: string;
  until: string | null;
  /** What stays of today's balance, 0 to 1; null below zero. */
  level: number | null;
  /** Planned below zero: hatched. */
  below: boolean;
  /** An odd last card takes the full width. */
  wide: boolean;
  spoken: string;
};

export type AccountObjects = {
  /** The account whose path is drawn. */
  mainId: Id;
  /** The pocket's second page: three at most. */
  rows: PocketAccountRow[];
  /** _aujourd’hui, puis au 4 janv._ */
  rowsNote: string;
  /** _au 4 janvier_, in pencil beside _Comptes_. */
  sectionNote: string;
  /** Four at most. */
  cards: LevelCardView[];
};

const ROWS = 3;
const CARDS = 4;

/** Comptes uses exactly the same two lists to explain a change of star. */
export function homeAccountSelection<
  T extends Pick<Account, "id" | "name" | "kind" | "starred" | "archivedAt">,
>(accounts: readonly T[], mainId: Id | null) {
  const shown = homePageAccounts(accounts, mainId);
  const main = shown?.pages[0];
  if (!shown || !main) return null;
  const everyday = shown.recap;
  const rows = [...new Set([...shown.pages, ...everyday])].slice(0, ROWS);
  const cards = [...new Set([...everyday, ...shown.pages])]
    .filter((a) => a !== main)
    .slice(0, CARDS);
  return { main, rows, cards };
}

/**
 * Which accounts Home shows, and where: in the pocket, the main one, the
 * starred ones, then the other everyday ones; as cards, the other everyday
 * ones, then the starred savings. Null with no active account.
 */
export function accountObjects(input: {
  /** In list order. */
  accounts: readonly ObjectAccount[];
  mainId: Id | null;
  /** The budget month's last day. */
  monthEnd: IsoDate;
}): AccountObjects | null {
  const { monthEnd } = input;
  const selection = homeAccountSelection(input.accounts, input.mainId);
  if (!selection) return null;
  const { main, rows, cards } = selection;
  return {
    mainId: main.id,
    rows: rows.map((a) => ({
      ...todayAccountRow(a),
      planned: exact(a.planned),
      until: ownEnd(a, monthEnd),
      spoken: `${a.name}, ${spokenMoney(a.balance)} aujourd’hui, ${spokenPlanned(a)}`,
    })),
    rowsNote: `aujourd’hui, puis au ${formatDayMonth(monthEnd)}`,
    sectionNote: `au ${dayWords(monthEnd)}`,
    cards: cards.map((a, i) => ({
      id: a.id,
      name: a.name,
      ...LOOK[a.kind],
      planned: formatMoney(a.planned),
      until: ownEnd(a, monthEnd),
      level: levelOf(a),
      below: a.planned < 0,
      wide: i === cards.length - 1 && i % 2 === 0,
      spoken: `${a.name}, ${spokenPlanned(a)}, ${spokenMoney(a.balance)} aujourd’hui`,
    })),
  };
}

const ownEnd = (a: ObjectAccount, monthEnd: IsoDate) =>
  a.until === monthEnd ? null : `au ${formatDayMonth(a.until)}`;

const spokenPlanned = (a: Pick<ObjectAccount, "planned" | "until">) =>
  `${spokenMoney(a.planned, { planned: true })} au ${dayWords(a.until)}`;

function levelOf({ planned, balance }: ObjectAccount): number | null {
  if (planned < 0) return null;
  if (planned === 0) return 0;
  // Money comes in: full, as with nothing there today.
  return balance <= 0 ? 1 : Math.min(1, planned / balance);
}

// ---- the path ----

export type AccountPathView = {
  id: Id;
  name: string;
  icon: string;
  /** The last point, in pencil: _1 253,60 €_. */
  planned: string;
  /** Under the line's two ends. */
  from: string;
  to: string;
  /** _Sous zéro le 28 décembre_. */
  belowZero: string | null;
  spoken: string;
  points: readonly PathPoint[];
};

const belowZeroText = ({ belowZero }: AccountPath) =>
  belowZero && `Sous zéro le ${dayWords(belowZero)}`;

export function accountPathView(
  account: ObjectAccount,
  path: AccountPath,
): AccountPathView {
  const belowZero = belowZeroText(path);
  let lowest = path.points[0];
  for (const p of path.points) {
    if (lowest && p.balance < lowest.balance) lowest = p;
  }
  const low =
    lowest && lowest.balance < account.planned
      ? `au plus bas ${spokenMoney(lowest.balance)} le ${dayWords(lowest.day)}`
      : null;
  return {
    id: account.id,
    name: account.name,
    icon: LOOK[account.kind].icon,
    planned: exact(account.planned),
    from: "aujourd’hui",
    to: formatDayMonth(account.until),
    belowZero,
    spoken: [account.name, spokenPlanned(account), low, belowZero]
      .filter(Boolean)
      .join(", "),
    points: path.points,
  };
}

export type PathSize = {
  /** The interactive reader aligns readings by day. Home shows each step. */
  sameDay?: "align" | "step";
  /** Keep zero in range for the everyday account. A card fits the values. */
  includeZero?: boolean;
  width: number;
  height: number;
  /** Kept clear above the highest balance and under the lowest. */
  top?: number;
  bottom?: number;
};

/**
 * Where each point falls in a drawing of `size`, for both apps: the days
 * evenly across, the highest balance at the top, the lowest at the bottom. The
 * line is made of steps: across to the next point's `x`, then to its `y`. A
 * card gives today's second point (what today still has to pay) a step as
 * wide as a day: the balance it starts from is seen before it drops. `zero` is
 * the zero line's `y`, null while nothing is below it.
 */
export function pathScale(
  points: readonly Pick<PathPoint, "day" | "balance">[],
  size: PathSize,
): { points: { x: number; y: number }[]; zero: number | null } {
  const first = points[0];
  if (!first) return { points: [], zero: null };
  const { width, height, top = 0, bottom = 0 } = size;
  let seconds = 0;
  const steps = points.map((p, i) => {
    if (size.sameDay !== "align" && i > 0 && p.day === points[i - 1]?.day)
      seconds += 1;
    return diffDays(first.day, p.day) + seconds;
  });
  const span = steps.at(-1) ?? 0;
  const balances = points.map((p) => p.balance);
  const below = balances.some((b) => b < 0);
  const high = Math.max(...balances, ...(below ? [0] : []));
  const low = Math.min(...balances, ...(size.includeZero ? [0] : []));
  const y = (balance: Cents) =>
    top + ((high - balance) / (high - low || 1)) * (height - top - bottom);
  return {
    points: points.map((p, i) => ({
      // With only one date, give both readings room. The reader centres the pair.
      x: span > 0 ? ((steps[i] ?? 0) / span) * width : i === 0 ? 0 : width,
      y: y(p.balance),
    })),
    zero: below ? y(0) : null,
  };
}

// ---- the sheet ----

export type AccountSheetRow = {
  id: string;
  label: string;
  amount: Cents;
  text: string;
  /** Planned: in pencil. */
  planned: boolean;
  spoken: string;
};

export type AccountSheetView = {
  title: string;
  /** Today, what is still to come, then the end: they add up exactly. */
  rows: AccountSheetRow[];
  belowZero: string | null;
};

/** What a row, the path or a card opens. Its action is `OBJECTS_COPY.operations`. */
export function accountSheetView(
  account: ObjectAccount,
  path: AccountPath,
): AccountSheetView {
  const ledger = { sign: "ledger" } as const;
  // What has a day, in order; then the transfers to make, then what has none.
  const items = path.points.flatMap((p) => p.items);
  const coming = [
    ...items.filter((i) => !i.transfer),
    ...items.filter((i) => i.transfer),
    ...(path.undated === 0
      ? []
      : [
          {
            id: "undated",
            label: "Dépenses encore prévues",
            amount: path.undated,
          },
        ]),
  ];
  const end = `Prévu au ${dayWords(account.until)}`;
  return {
    title: account.name,
    rows: [
      {
        id: "today",
        label: "Aujourd’hui",
        amount: account.balance,
        text: exact(account.balance),
        planned: false,
        spoken: `Aujourd’hui, ${spokenMoney(account.balance)}`,
      },
      ...coming.map(({ id, label, amount }) => ({
        id,
        label,
        amount,
        text: formatMoney(amount, ledger),
        planned: true,
        spoken: `${label}, ${spokenMoney(amount, { ...ledger, planned: true })}`,
      })),
      {
        id: "end",
        label: end,
        amount: account.planned,
        text: exact(account.planned),
        planned: true,
        spoken: `${end}, ${spokenMoney(account.planned)}`,
      },
    ],
    belowZero: belowZeroText(path),
  };
}
