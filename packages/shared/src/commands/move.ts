// _Prendre sur une autre ligne_ (the service `move.ts`), on the local state.
// The engine decides: `moveSources` gives what each line can give for the
// target (a line, or the short month itself: null), `moveMoney` the
// overrides to write. The amount must fit in the
// source's room (400 otherwise). The answer carries each touched line's
// override before the move, so undo puts back exactly what was there. A
// closed month refuses (409); future months can move.
import type { LineOverride } from "../domain/lines";
import { moveMoney, moveSources } from "../engine/month";
import { monthInputWithRules } from "../views/month-input";
import { refuseClosedMonth, requireRules } from "../views/rows";
import { done, invalid, isRefusal, notFound } from "../views/support";
import { overrideRow } from "./overrides";
import type { CommandHandlers, RecordWrite } from "./types";

export const moveCommands: CommandHandlers<"plan.move"> = {
  "plan.move": (state, { body }, ctx) => {
    const { month, fromLineId: from, toLineId: to, amount } = body;
    if (from === to) return invalid();
    const rules = requireRules(state);
    if (isRefusal(rules)) return rules;
    const source = state.get("line", from);
    const target = to === null ? null : state.get("line", to);
    if (!source || (to !== null && !target)) return notFound();
    if (target && target.kind !== "spending") return invalid();
    const closed = refuseClosedMonth(state, month);
    if (closed) return closed;

    const input = monthInputWithRules(state, rules, month);
    const sources = moveSources(input, ctx.today, { lineId: to, amount });
    const room = [...sources.spending, ...sources.savings].find(
      (s) => s.lineId === from,
    );
    // Bills, lines without room, or more than the room: refused.
    if (!room || amount > room.room) return invalid();

    let changes: ReturnType<typeof moveMoney>;
    try {
      changes = moveMoney(input, from, to, amount);
    } catch (error) {
      if (error instanceof RangeError) return invalid();
      throw error;
    }
    const previous = changes.map(({ lineId }) => ({
      lineId,
      month,
      amount:
        input.overrides.find((o) => o.lineId === lineId && o.month === month)
          ?.amount ?? null,
    }));
    const overrides: LineOverride[] = changes.map((change) =>
      overrideRow(state, change, ctx.now),
    );
    const writes: RecordWrite[] = overrides.map((o) => ({
      kind: "lineOverride",
      id: o.id,
      data: o,
    }));
    return done(writes, { overrides, previous });
  },
};
