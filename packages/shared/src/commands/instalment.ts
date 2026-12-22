// Paiement en plusieurs fois (the service `lines.ts`, createInstalment), on
// the local state: the bill line and its overrides, in one write set.
import type { InstalmentRequest } from "../api/lines";
import { type LineOverride, lineCreateSchema } from "../domain/lines";
import { addMonths } from "../engine/calendar";
import { instalmentMonths, instalmentSchedule } from "../engine/schedule";
import type { LocalState } from "../local/types";
import {
  check,
  Draft,
  done,
  invalid,
  isRefusal,
  type Refusal,
  rulesOf,
} from "../views/support";
import { insertLine } from "./lines";
import { overrideRow } from "./overrides";
import type { CommandHandlers } from "./types";

/**
 * The bill line's amount and the overrides an instalment purchase needs.
 * `count` mode: `ceil(total ÷ count)` each and no override; a split the ceil
 * rule can't honour (2,00 € in 120) is a 400. `payments` mode: the most
 * frequent payment (ties: the first) and one override per month whose
 * payment differs from it, and the last month's too when it differs from the
 * schedule's remainder.
 */
function instalmentPlan(body: InstalmentRequest):
  | {
      amount: number;
      count: number;
      overrides: { index: number; amount: number }[];
    }
  | Refusal {
  if (body.payments === undefined) {
    let schedule: number[];
    try {
      schedule = instalmentSchedule(body.total, body.count ?? 0);
    } catch (error) {
      if (error instanceof RangeError) return invalid();
      throw error;
    }
    return {
      amount: schedule[0] ?? body.total,
      count: schedule.length,
      overrides: [],
    };
  }
  const payments = body.payments;
  const seen = new Map<number, number>();
  for (const p of payments) seen.set(p, (seen.get(p) ?? 0) + 1);
  let amount = payments[0] ?? body.total;
  for (const p of payments) {
    if ((seen.get(p) ?? 0) > (seen.get(amount) ?? 0)) amount = p;
  }
  const last = payments.length - 1;
  const remainder = body.total - amount * last;
  const overrides = payments.flatMap((p, i) =>
    p !== amount || (i === last && p !== remainder)
      ? [{ index: i, amount: p }]
      : [],
  );
  return { amount, count: payments.length, overrides };
}

/** A line's overrides, by month. */
export function overridesOfLine(
  state: LocalState,
  lineId: string,
): LineOverride[] {
  return state
    .all("lineOverride")
    .filter((o) => o.lineId === lineId)
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
}

export const instalmentCommands: CommandHandlers<"instalment.create"> = {
  /** The bill line (automatic, from `firstMonth` to its last payment) and its overrides. Idempotent by `id`. */
  "instalment.create": (state, { body }, ctx) => {
    if (body.id) {
      const stored = state.get("line", body.id);
      if (stored) {
        return done([], {
          line: stored,
          overrides: overridesOfLine(state, stored.id),
        });
      }
    }
    const plan = instalmentPlan(body);
    if (isRefusal(plan)) return plan;
    const line = check(lineCreateSchema, {
      id: body.id,
      groupId: body.groupId,
      name: body.name,
      kind: "bill",
      amount: plan.amount,
      frequency: "monthly",
      anchorMonth: body.firstMonth,
      dueDay: body.dueDay,
      startMonth: body.firstMonth,
      endMonth: addMonths(body.firstMonth, plan.count - 1),
      automatic: true,
      defaultAccountId: body.accountId,
      instalmentTotal: body.total,
      instalmentCount: plan.count,
    });
    if (isRefusal(line)) return line;
    const draft = new Draft(state, ctx.now);
    const stored = insertLine(draft, line, ctx);
    if (isRefusal(stored)) return stored;
    // A previous account-day change can shorten a month enough to omit a
    // debit. Match each custom amount to its actual scheduled occurrence.
    const months = plan.overrides.length
      ? instalmentMonths(stored, {
          rules: rulesOf(state),
          accounts: [...state.all("account")],
        })
      : [];
    const keys = [];
    for (const { index, amount } of plan.overrides) {
      const month = months[index];
      if (!month) return invalid();
      const payment = draft.put("lineOverride", {
        ...overrideRow(draft, { lineId: stored.id, month, amount }, ctx.now),
        instalmentIndex: index,
      });
      keys.push(payment.id);
    }
    const complete = keys.length
      ? draft.put("line", { ...stored, instalmentOverrideIds: keys })
      : stored;
    return done(draft.writes(), {
      line: complete,
      overrides: overridesOfLine(draft, stored.id),
    });
  },
};
