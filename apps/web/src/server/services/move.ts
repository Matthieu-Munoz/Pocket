// POST plan/move: _Prendre sur une autre ligne_ (roadmap §2.4; phase 3 plan,
// Task A4 and Decisions; patterns.md § The move-money flow).
//
// - The engine decides: `moveSources` gives what each line can give for the
//   target (spending lines with room, unsettled savings lines; never bills;
//   only savings when there is no target), `moveMoney` the overrides to write
//   (an existing override adjusted, a weekly line's extra, its weekly amount
//   untouched). The amount must fit in the source's room (400 otherwise):
//   a move never pushes the source into overspend.
// - The target, when there is one, is a spending line (the overspent line the
//   action came from). `toLineId: null` is the move from a negative hero: it
//   only lowers a savings line's plan.
// - The answer carries each touched line's override before the move (null:
//   none), so undo puts back exactly what was there.
// - A closed month refuses (409 _Novembre est clôturé…_); future months can
//   move (a plan edit). Two moves on the same lines run one after the other.
import "server-only";
import { schema, sql } from "@pocket/db";
import {
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  type LineOverride,
  moveMoney,
  moveSources,
  type PlanMoveRequest,
  type PlanMoveResponse,
  planMoveRequestSchema,
} from "@pocket/shared";
import { type DbOrTx, invalid, notFound, nowIso, validate } from "@/server/api";
import { loadWithRules, refuseClosedMonth } from "./months";
import { requireRules } from "./settings";

const { lines, lineOverrides } = schema;

const refused = () => invalid(ERROR_MESSAGES.invalid);

export async function moveMoneyService(
  db: DbOrTx,
  input: PlanMoveRequest,
  today: IsoDate,
): Promise<PlanMoveResponse> {
  const body = validate(planMoveRequestSchema, input);
  const { month, fromLineId: from, toLineId: to, amount } = body;
  if (from === to) throw refused();

  return db.transaction(async (tx) => {
    const rules = await requireRules(tx);
    // Lock the touched lines (in id order, so two moves can't deadlock): a
    // second move on them waits and reads the first one's overrides. No key
    // update: transactions written on them meanwhile aren't blocked.
    const ids = [from, ...(to === null ? [] : [to])].sort();
    const touched = await tx
      .select({ id: lines.id, kind: lines.kind })
      .from(lines)
      .where(
        sql`${lines.id} in (${sql.join(
          ids.map((id) => sql`${id}`),
          sql`, `,
        )})`,
      )
      .orderBy(lines.id)
      .for("no key update");
    if (touched.length !== ids.length) throw notFound();
    const kindOf = (id: Id) => touched.find((l) => l.id === id)?.kind;
    if (to !== null && kindOf(to) !== "spending") throw refused();
    await refuseClosedMonth(tx, month);

    const monthInput = await loadWithRules(tx, rules, month, today);
    const sources = moveSources(monthInput, today, { lineId: to, amount });
    const source = [...sources.spending, ...sources.savings].find(
      (s) => s.lineId === from,
    );
    // Bills, lines without room, or more than the room: refused.
    if (!source || amount > source.room) throw refused();

    let changes: ReturnType<typeof moveMoney>;
    try {
      changes = moveMoney(monthInput, from, to, amount);
    } catch (error) {
      if (error instanceof RangeError) throw refused();
      throw error;
    }

    const previous = changes.map(({ lineId }) => ({
      lineId,
      month,
      amount:
        monthInput.overrides.find(
          (o) => o.lineId === lineId && o.month === month,
        )?.amount ?? null,
    }));
    const overrides: LineOverride[] = [];
    for (const change of changes) {
      const [row] = await tx
        .insert(lineOverrides)
        .values(change)
        .onConflictDoUpdate({
          target: [lineOverrides.lineId, lineOverrides.month],
          set: { amount: change.amount, updatedAt: nowIso() },
        })
        .returning();
      if (!row) throw new Error("Upsert returned no row");
      overrides.push(row);
    }
    return { overrides, previous };
  });
}
