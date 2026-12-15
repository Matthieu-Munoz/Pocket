// Provision, a set-aside (the service `lines.ts`, createSetAside), on the
// local state: the pot, the bill and the savings line, and the line it
// replaces archived, in one write set or not at all.

import { CONFLICT_MESSAGES } from "../api/errors";
import type { SetAsideResponse } from "../api/lines";
import { lineCreateSchema } from "../domain/lines";
import type { Pot } from "../domain/pots";
import type { Id } from "../domain/primitives";
import type { LocalState } from "../local/types";
import {
  check,
  conflict,
  Draft,
  done,
  invalid,
  isRefusal,
  notFound,
  type Refusal,
} from "../views/support";
import { archivedLine, insertLine } from "./lines";
import { nextPotSortOrder } from "./pots";
import type { CommandHandlers } from "./types";

/**
 * The set-aside stored under `billId`: its bill, the pot the bill is paid
 * from, and the savings line (`savingsLineId`, else the latest one feeding
 * the pot). Undefined when no line has that id; a 404 when the set-aside it
 * made is no longer whole.
 */
function findSetAside(
  state: LocalState,
  billId: Id,
  savingsLineId: Id | undefined,
): SetAsideResponse | Refusal | undefined {
  const bill = state.get("line", billId);
  if (!bill) return undefined;
  const potId = bill.paidFromPotId;
  if (potId === null) return notFound();
  const pot = state.get("pot", potId);
  const savings = savingsLineId
    ? state.get("line", savingsLineId)
    : ([...state.all("line")]
        .filter((l) => l.potId === potId && l.kind === "savings")
        .sort((a, b) =>
          a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0,
        )[0] ?? null);
  if (!pot || !savings) return notFound();
  return { bill, savings, pot };
}

export const setAsideCommands: CommandHandlers<"setAside.create"> = {
  /**
   * The pot (the given one, or a new one in a savings account: 409
   * otherwise) with its target set to the bill's next occurrence; the bill
   * line, automatic, paid from the pot; the savings line feeding the pot
   * (named after it), from `fromMonth`; and `replacesLineId` archived. An
   * unknown pot, group, account or line is a 404. Idempotent by `billId`.
   */
  "setAside.create": (state, { body }, ctx) => {
    if (body.billId) {
      const stored = findSetAside(state, body.billId, body.savingsLineId);
      if (stored) return isRefusal(stored) ? stored : done([], stored);
    }
    const draft = new Draft(state, ctx.now);
    const target = {
      targetAmount: body.billAmount,
      targetMonth: body.billMonth,
    };
    let pot: Pot;
    if ("potId" in body.pot) {
      const found = draft.get("pot", body.pot.potId);
      if (!found) return notFound();
      if (found.archivedAt !== null) return invalid();
      pot = draft.put("pot", { ...found, ...target, updatedAt: ctx.now });
    } else {
      const fresh = body.pot.newPot;
      if (fresh.id && draft.get("pot", fresh.id)) {
        // A replay racing the first write loses on the new pot, as the table did.
        return notFound();
      }
      const account = draft.get("account", fresh.accountId);
      if (!account) return notFound();
      if (account.kind !== "savings") {
        return conflict(CONFLICT_MESSAGES.potNeedsSavingsAccount);
      }
      pot = draft.put("pot", {
        ...fresh,
        ...target,
        id: fresh.id ?? ctx.newId(),
        sortOrder: fresh.sortOrder ?? nextPotSortOrder(draft, fresh.accountId),
        archivedAt: null,
        createdAt: ctx.now,
        updatedAt: ctx.now,
      });
    }

    const billBody = check(lineCreateSchema, {
      id: body.billId,
      groupId: body.billGroupId,
      name: body.billName,
      kind: "bill",
      amount: body.billAmount,
      frequency: body.frequency,
      anchorMonth: body.billMonth,
      dueDay: body.billDueDay,
      // Counted from the first saving (the earlier of the two months).
      startMonth: [body.fromMonth, body.billMonth].sort()[0],
      automatic: true,
      defaultAccountId: body.accountId,
      paidFromPotId: pot.id,
    });
    if (isRefusal(billBody)) return billBody;
    const bill = insertLine(draft, billBody, ctx);
    if (isRefusal(bill)) return bill;

    const savingsBody = check(lineCreateSchema, {
      id: body.savingsLineId,
      groupId: body.savingsGroupId,
      name: pot.name,
      kind: "savings",
      amount: body.monthlyAmount,
      frequency: "monthly",
      anchorMonth: body.fromMonth,
      dueDay: body.savingsDueDay,
      startMonth: body.fromMonth,
      automatic: false,
      defaultAccountId: body.accountId,
      potId: pot.id,
    });
    if (isRefusal(savingsBody)) return savingsBody;
    if (savingsBody.id && draft.get("line", savingsBody.id)) return notFound();
    const savings = insertLine(draft, savingsBody, ctx);
    if (isRefusal(savings)) return savings;

    // The bill's own line: archived with the set-aside or not at all.
    if (body.replacesLineId) {
      const old = draft.get("line", body.replacesLineId);
      if (!old) return notFound();
      const archived = archivedLine(old, ctx.now);
      if (archived !== old) draft.put("line", archived);
    }
    // Read back as a replay will (a savings line placed in the bill's group
    // may have moved it down).
    const result = findSetAside(draft, bill.id, savings.id);
    return done(
      draft.writes(),
      result && !isRefusal(result) ? result : { bill, savings, pot },
    );
  },
};
