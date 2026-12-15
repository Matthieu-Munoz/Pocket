// Fixture adapter: the example world as the engine's MonthInput, for engine
// tests and UI work. Drops `baselineExcludes` (Ordinateur) with everything tied
// to it, as the fixture asks of its consumers; keeps the rest unfiltered.
import type { MonthKey } from "../domain/primitives";
import { potBalance } from "../engine/balances";
import { budgetMonthRange } from "../engine/calendar";
import { countedInput } from "../engine/first-month";
import type { MonthInput } from "../engine/types";
import type { ExampleWorld } from "./example-world";

export function buildMonthInput(
  world: ExampleWorld,
  month: MonthKey,
): MonthInput {
  const excluded = new Set<string>(world.baselineExcludes);
  const kept = <T extends { lineId: string | null }>(x: T) =>
    x.lineId === null || !excluded.has(x.lineId);

  const transactions = world.transactions.filter(kept);
  const dropped = new Set<string>(
    world.transactions.filter((t) => !kept(t)).map((t) => t.id),
  );

  const pendingTransfers = world.pendingTransfers.filter(
    (p) =>
      p.sourceTransactionId === null || !dropped.has(p.sourceTransactionId),
  );
  const starts = new Map(world.accounts.map((a) => [a.id, a.startingDate]));
  // The world holds every row, so the engine's own potBalance gives what the
  // server's loader does.
  const pots = world.pots.map((pot) => {
    const start = starts.get(pot.accountId);
    if (start === undefined) throw new Error(`pot ${pot.id}: no account`);
    return {
      ...pot,
      ...potBalance(pot, transactions, pendingTransfers, start),
    };
  });

  const lines = world.lines.filter((l) => !excluded.has(l.id));
  return {
    month,
    range: budgetMonthRange(month, world.rules),
    rules: world.rules,
    groups: world.groups,
    lines,
    overrides: world.overrides.filter(kept),
    ...countedInput(transactions, {
      rules: world.rules,
      lines,
      accounts: world.accounts,
    }),
    carried: world.carried.filter(kept),
    pendingTransfers,
    pots,
    accounts: world.accounts,
    closes: world.closes,
  };
}
