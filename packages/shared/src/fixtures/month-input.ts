// Fixture adapter: the example world as the engine's MonthInput, for engine
// tests and UI work. Drops `baselineExcludes` (Ordinateur) with everything tied
// to it, as the fixture asks of its consumers; keeps the rest unfiltered.
import type { MonthKey } from "../domain/primitives";
import { budgetMonthRange } from "../engine/calendar";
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

  return {
    month,
    range: budgetMonthRange(month, world.rules),
    rules: world.rules,
    groups: world.groups,
    lines: world.lines.filter((l) => !excluded.has(l.id)),
    overrides: world.overrides.filter(kept),
    transactions,
    carried: world.carried.filter(kept),
    pendingTransfers: world.pendingTransfers.filter(
      (p) =>
        p.sourceTransactionId === null || !dropped.has(p.sourceTransactionId),
    ),
    pots: world.pots,
    accounts: world.accounts,
    closes: world.closes,
  };
}
