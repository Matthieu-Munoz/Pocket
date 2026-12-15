// Tests and E2E only: the design's worked example (owner round 4, §1.1) as a
// world. Month from the 5th, 1 200 € on the current account, Salaire 2 400 €
// and Loyer 780 € on the 5th, Téléphone 16 € on the 20th, Épargne 100 € on
// the 28th, Courses 300 € a month. Nothing is automatic, so nothing logs
// itself between two figures.
import type { IsoDate, MonthKey } from "@pocket/shared";
import {
  type ExampleWorld,
  exampleIds,
  exampleWorld,
  exampleWorldSchema,
} from "@pocket/shared/fixtures/example-world";

const { accounts: A, lines: L, pots: P } = exampleIds;

/** Before any clock a test runs at, so what is typed in the test is after it. */
const MADE = "2026-12-01T08:00:00.000Z";

/** amount, dueDay of the lines kept from the example world. */
const PLAN: Record<string, { name: string; amount: number; dueDay?: number }> =
  {
    [L.salaire]: { name: "Salaire", amount: 240000, dueDay: 5 },
    [L.loyer]: { name: "Loyer", amount: 78000, dueDay: 5 },
    [L.telephone]: { name: "Téléphone", amount: 1600, dueDay: 20 },
    [L.epargneGenerale]: { name: "Épargne", amount: 10000, dueDay: 28 },
    [L.courses]: { name: "Courses", amount: 30000 },
  };

export function firstMonthWorld({
  setupDoneAt = null,
  current = 120000,
  cash,
  transactions = [],
  start,
}: {
  /** Null: setup at its last step. A date: finished before the start existed. */
  setupDoneAt?: string | null;
  /** Compte courant's balance. */
  current?: number;
  /** Espèces' balance: the account is there only when given. */
  cash?: number;
  transactions?: ExampleWorld["transactions"];
  /** The first month's start, as `month.begin` stores it. */
  start?: ExampleWorld["rules"][number]["start"];
} = {}): ExampleWorld {
  const balances: Record<string, number | undefined> = {
    [A.compteCourant]: current,
    [A.especes]: cash,
    [A.livretA]: 500000,
  };
  return exampleWorldSchema.parse({
    ...exampleWorld,
    rules: [
      {
        fromMonth: "2026-12" as MonthKey,
        startDay: 5,
        ...(start ? { start } : {}),
      },
    ],
    settings: {
      ...exampleWorld.settings,
      setupStep: setupDoneAt === null ? "already" : null,
      setupDoneAt,
    },
    accounts: exampleWorld.accounts
      .filter((a) => balances[a.id] !== undefined)
      .map((a) => ({
        ...a,
        startingBalance: balances[a.id],
        startingDate: "2026-12-05" as IsoDate,
        createdAt: MADE,
        updatedAt: MADE,
      })),
    pots: exampleWorld.pots
      .filter((p) => p.id === P.epargneGenerale)
      .map((p) => ({ ...p, startingBalance: 400000 })),
    lines: exampleWorld.lines
      .filter((l) => PLAN[l.id])
      .map((l) => ({
        ...l,
        ...PLAN[l.id],
        frequency: "monthly",
        weekDay: null,
        anchorMonth: null,
        startMonth: "2026-12" as MonthKey,
        endMonth: null,
        automatic: false,
        subscription: false,
        rollover: false,
        defaultAccountId: A.compteCourant,
      })),
    overrides: [],
    transactions,
    tags: [],
    pendingTransfers: [],
    carried: [],
    closes: [],
  });
}
