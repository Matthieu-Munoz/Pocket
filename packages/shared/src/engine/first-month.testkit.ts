// The spec's worked example (owner round 4, design §1.1) as the engine's
// input: month from the 5th, Salaire 2 400 € and Loyer 780 € the 5th,
// Téléphone 16 € the 20th, Épargne 100 € the 28th, Courses 300 € a month.
import type { Account } from "../domain/accounts";
import type { Group } from "../domain/groups";
import type { Line } from "../domain/lines";
import type { FirstMonthStart } from "../domain/months";
import type { Pot } from "../domain/pots";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { potBalance } from "./balances";
import { budgetMonthRange, type MonthStartRule } from "./calendar";
import { countedInput } from "./first-month";
import type { MonthInput, PlanContext } from "./types";

export const m = (month: string) => month as MonthKey;
export const d = (date: string) => date as IsoDate;
export const DEC = m("2026-12");
export const JAN = m("2027-01");

const id = (n: number) =>
  `0193a5b2-7c00-7000-8000-${n.toString(16).padStart(12, "0")}` as Id;
export const ID = {
  group: id(1),
  courant: id(0x10),
  especes: id(0x11),
  livret: id(0x12),
  titres: id(0x13),
  pret: id(0x14),
  pot: id(0x20),
  salaire: id(0x30),
  loyer: id(0x31),
  telephone: id(0x32),
  epargne: id(0x33),
  courses: id(0x34),
  extra: id(0x35),
} as const;

const CREATED = "2026-12-01T08:00:00.000Z";
const stamps = { createdAt: CREATED, updatedAt: CREATED };

/** The moment the example starts: 15 December, 18:00 in Paris. */
export const AT = "2026-12-15T17:00:00.000Z";

export const startOn = (
  day: string,
  fields: Partial<FirstMonthStart> = {},
): FirstMonthStart => ({
  at: `${day}T17:00:00.000Z`,
  day: d(day),
  opening: 120000,
  passed: [],
  later: [],
  held: [],
  ...fields,
});

export const line = (
  fields: Partial<Line> & Pick<Line, "id" | "name" | "kind" | "amount">,
): Line => ({
  ...stamps,
  groupId: ID.group,
  frequency: "monthly",
  weekDay: null,
  anchorMonth: null,
  dueDay: null,
  startMonth: DEC,
  endMonth: null,
  automatic: false,
  subscription: false,
  rollover: false,
  defaultAccountId: ID.courant,
  potId: null,
  paidFromPotId: null,
  loanAccountId: null,
  instalmentTotal: null,
  instalmentCount: null,
  sortOrder: 0,
  archivedAt: null,
  ...fields,
});

export const account = (
  fields: Partial<Account> & Pick<Account, "id" | "name" | "kind">,
): Account => ({
  ...stamps,
  startingBalance: 0,
  startingDate: d("2026-12-15"),
  sortOrder: 0,
  archivedAt: null,
  checkedOn: null,
  monthStart: [],
  starred: false,
  ...fields,
});

export const LINES: Line[] = [
  line({
    id: ID.salaire,
    name: "Salaire",
    kind: "income",
    amount: 240000,
    dueDay: 5,
  }),
  line({
    id: ID.loyer,
    name: "Loyer",
    kind: "bill",
    amount: 78000,
    dueDay: 5,
    sortOrder: 1,
  }),
  line({
    id: ID.telephone,
    name: "Téléphone",
    kind: "bill",
    amount: 1600,
    dueDay: 20,
    sortOrder: 2,
  }),
  line({
    id: ID.epargne,
    name: "Épargne",
    kind: "savings",
    amount: 10000,
    dueDay: 28,
    potId: ID.pot,
    sortOrder: 3,
  }),
  line({
    id: ID.courses,
    name: "Courses",
    kind: "spending",
    amount: 30000,
    sortOrder: 4,
  }),
];

export const ACCOUNTS: Account[] = [
  account({
    id: ID.courant,
    name: "Compte courant",
    kind: "current",
    startingBalance: 115000,
  }),
  account({
    id: ID.especes,
    name: "Espèces",
    kind: "cash",
    startingBalance: 5000,
    sortOrder: 1,
  }),
  account({
    id: ID.livret,
    name: "Livret A",
    kind: "savings",
    startingBalance: 300000,
    sortOrder: 2,
  }),
];

export const POT: Pot = {
  ...stamps,
  id: ID.pot,
  name: "Épargne",
  accountId: ID.livret,
  startingBalance: 300000,
  targetAmount: null,
  targetMonth: null,
  color: "blue",
  icon: "savings",
  sortOrder: 0,
  archivedAt: null,
} as unknown as Pot;

let rows = 0;
/** A row typed at noon on its day, on no line, unless told otherwise. */
export const row = (
  fields: Partial<Transaction> & { date: IsoDate },
): Transaction => {
  const at = `${fields.date}T11:00:00.000Z`;
  rows += 1;
  return {
    id: id(0x1000 + rows),
    type: "expense",
    amount: 1000,
    countsFor: null,
    accountId: ID.courant,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: null,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    clientOpId: null,
    tags: [],
    deletedAt: null,
    createdAt: at,
    updatedAt: at,
    ...fields,
  } as Transaction;
};

const GROUP = {
  ...stamps,
  id: ID.group,
  name: "Maison",
  sortOrder: 0,
  archivedAt: null,
} as unknown as Group;

/** The example for `month`; `start` null: the same world with no start. */
export function exampleInput(
  month: MonthKey,
  start: FirstMonthStart | null = startOn("2026-12-15"),
  over: Partial<Omit<PlanContext, "rules" | "pots">> & {
    startDay?: number;
  } = {},
): MonthInput {
  const { startDay = 5, transactions = [], ...world } = over;
  const rules: MonthStartRule[] = [
    { fromMonth: DEC, startDay, ...(start ? { start } : {}) },
  ];
  const lines = world.lines ?? LINES;
  const accounts = world.accounts ?? ACCOUNTS;
  return {
    month,
    range: budgetMonthRange(month, rules),
    rules,
    groups: [GROUP],
    overrides: [],
    carried: [],
    pendingTransfers: [],
    closes: [],
    ...world,
    lines,
    accounts,
    pots: [
      {
        ...POT,
        ...(potBalance(POT, transactions, [], d("2026-12-01")) as {
          balance: Cents;
          owedBack: Cents;
        }),
      },
    ],
    ...countedInput(transactions, { rules, lines, accounts }),
  };
}
