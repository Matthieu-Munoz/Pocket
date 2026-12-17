import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { type Line, lineCreateSchema } from "../domain/lines";
import type { Id } from "../domain/primitives";
import { lineMonthOf } from "../engine/account-months";
import { addMonths, startDayFor } from "../engine/calendar";
import { isSettled } from "../engine/logging";
import { dueDate, lastMonthOf, plannedAmount } from "../engine/schedule";
import { recordSchemas } from "../local/records";
import type { LocalState } from "../local/types";
import { currentPlan, outlook, projectOptions } from "../views/outlook";
import { renewals } from "../views/renewals";
import {
  check,
  Draft,
  done,
  invalid,
  isRefusal,
  nextSortOrder,
} from "../views/support";
import { insertLine } from "./lines";
import { overrideOf, overrideRow } from "./overrides";
import { nextPotSortOrder } from "./pots";
import type { CommandHandlers, CommandInput, FutureUndo } from "./types";
export type FutureAction = Extract<
  CommandInput,
  { type: "future.save" }
>["action"];

// Undo survives navigation but never a changed plan, close, payment or sync.
// Pending rows have no store clock yet. Compare their parsed contents, and
// compare the clocks of the other records without putting the ledger in the receipt.
function revision(state: LocalState, rows: FutureUndo["rows"]) {
  const touched = new Set(rows.map((r) => `${r.kind}:${r.id}`));
  const hash = sha256.create();
  for (const kind of [
    "line",
    "lineOverride",
    "pot",
    "group",
    "account",
    "monthStartRule",
    "transaction",
    "pendingTransfer",
    "monthClose",
    "carriedEntry",
    "firstMonth",
  ] as const) {
    const clocks = state
      .records(kind)
      .filter((r) => !touched.has(`${r.kind}:${r.id}`))
      .map((r) => r.hlc)
      .sort();
    hash.update(utf8ToBytes(JSON.stringify([kind, clocks])));
  }
  for (const { kind, id, data } of rows) {
    const current = state.get(kind, id);
    hash.update(
      utf8ToBytes(
        JSON.stringify([
          kind,
          id,
          data && recordSchemas[kind].parse(data),
          current && recordSchemas[kind].parse(current),
        ]),
      ),
    );
  }
  return bytesToHex(hash.digest());
}
const messages = {
  project: "Projet ajouté au plan",
  new: "Abonnement ajouté",
  price: "Prix modifié",
  remind: "Rappel enregistré",
  stop: "Arrêt enregistré dans le plan",
  resume: "Abonnement repris",
  attach: "Abonnement ajouté",
};

// Recheck affordability and the next debit inside the store queue. A multi-line
// decision returns a single write set. Never replace a bill or its history.
export const futureCommands: CommandHandlers<"future.save"> = {
  "future.save": (state, { action: a }, ctx) => {
    const { now, today, newId } = ctx;
    const input = currentPlan(state, today);
    if (!input) return invalid();
    const draft = new Draft(state, now);
    const stale = () => invalid("Le plan a changé. Vérifie les montants.");
    if (a.kind === "undo") {
      if (a.revision !== revision(state, a.rows)) return stale();
      for (const row of a.rows) {
        if (!row.data) draft.remove(row.kind, row.id);
        else if (row.data.id !== row.id) return invalid();
        else draft.put(row.kind, { ...row.data, updatedAt: now });
      }
      return done(draft.writes(), {
        message: "Modification annulée",
        undo: null,
      });
    }
    const group = (name: string, icon: string, saving = false) => {
      const existing = input.groups.find(
        (g) => !g.archivedAt && g.name.toLowerCase() === name.toLowerCase(),
      );
      if (existing) return existing.id;
      return draft.put("group", {
        id: newId(),
        name,
        icon,
        color: saving ? "mimosa" : "lilas",
        sortOrder: nextSortOrder(draft.all("group")),
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      }).id;
    };
    const create = (fields: unknown) => {
      const body = check(lineCreateSchema, fields);
      return isRefusal(body) ? body : insertLine(draft, body, ctx);
    };
    const edit = (line: Line, patch: Partial<Line>) =>
      draft.put("line", { ...line, ...patch, updatedAt: now });
    const override = (lineId: Id, month: typeof input.month, amount: number) =>
      draft.put(
        "lineOverride",
        overrideRow(draft, { lineId, month, amount }, now),
      );
    if (a.kind === "project") {
      const view = outlook(state, today);
      if (
        view.kind !== "plan" ||
        !view.accounts.some((x) => x.id === a.accountId)
      )
        return stale();
      const from = addMonths(input.month, 1);
      const bill = a.billId ? view.spread?.ticket : undefined;
      if (
        a.billId &&
        (!bill ||
          bill.line.id !== a.billId ||
          bill.amount !== a.amount ||
          bill.month !== a.month)
      )
        return stale();
      const option = projectOptions(view.months, a.amount, bill?.month).find(
        (o) => o.month === a.month,
      );
      if (!option) return stale();
      const accountId = a.accountId;
      const pot = draft.put("pot", {
        id: newId(),
        accountId,
        name: a.name,
        icon: bill?.icon ?? "shopping_bag",
        startingBalance: 0,
        targetAmount: a.amount,
        targetMonth: a.month,
        sortOrder: nextPotSortOrder(draft, accountId),
        createdAt: now,
        updatedAt: now,
        archivedAt: null,
      });
      const dueDay = startDayFor(from, input.rules);
      const savings = create({
        name: a.name,
        kind: "savings",
        groupId: group("Épargne", "savings", true),
        frequency: "monthly",
        amount: option.monthly,
        dueDay,
        startMonth: from,
        endMonth: a.month,
        potId: pot.id,
      });
      if (isRefusal(savings)) return savings;
      if (bill)
        edit(draft.get("line", bill.line.id) ?? bill.line, {
          paidFromPotId: pot.id,
        });
      else {
        const purchase = create({
          name: a.name,
          kind: "bill",
          groupId: group("Projets", "shopping_bag"),
          frequency: "once",
          anchorMonth: a.month,
          startMonth: a.month,
          dueDay: startDayFor(a.month, input.rules),
          amount: a.amount,
          paidFromPotId: pot.id,
        });
        if (isRefusal(purchase)) return purchase;
      }
      // A different calendar may put the outgoing bill before the final saving.
      const saved = outlook(draft, today);
      if (
        saved.kind !== "plan" ||
        option.margins.some((m, i) => saved.months[i]?.margin !== m.margin)
      )
        return invalid(
          "La date de versement ne permet pas de couvrir cette dépense.",
        );
    } else if (a.kind === "new") {
      const preferred = state.all("settings")[0]?.defaultAccountId;
      const accounts = input.accounts.filter(
        (ac) => !ac.archivedAt && ac.kind === "current",
      );
      const account = accounts.find((ac) => ac.id === preferred) ?? accounts[0];
      const base = {
        name: a.name,
        kind: "bill" as const,
        subscription: true,
        automatic: true,
        defaultAccountId: account?.id ?? null,
        dueDay: a.day,
        amount: a.amount,
        groupId: group("Abonnements", "subscriptions"),
        frequency: a.annualMonth ? ("yearly" as const) : ("monthly" as const),
      };
      const first = lineMonthOf(base, today, input);
      const start = Array.from({ length: 15 }, (_, i) =>
        addMonths(first, i),
      ).find((month) => {
        const date = dueDate(base, month, input);
        return (
          date &&
          date >= today &&
          (!a.annualMonth || Number(date.slice(5, 7)) === a.annualMonth)
        );
      });
      if (!start) return invalid();
      const row = create({ ...base, startMonth: start, anchorMonth: start });
      if (isRefusal(row)) return row;
    } else {
      const data = renewals(state, today);
      if (!data) return stale();
      for (const item of a.kind === "stop" ? a.items : [a]) {
        const { id } = item;
        const line = input.lines.find((l) => l.id === id);
        if (line?.kind !== "bill") return stale();
        if (a.kind === "attach") {
          if (!data.bills.some((b) => b.id === id)) return stale();
          edit(line, { subscription: true });
          continue;
        }
        if (!line.subscription) return stale();
        const row = data.rows.find((r) => r.line.id === id);
        const current = lineMonthOf(line, today, input);
        if (a.kind === "resume") {
          // Never backfill charges that fell during a pause, even on the
          // automatic logger's next run. Keep the final paid month intact.
          const resumed = { ...line, archivedAt: null, endMonth: null };
          const first = input.rules[0]?.fromMonth ?? line.startMonth;
          for (
            // biome-ignore lint/complexity/useMathMinMax: ISO budget months compare as strings.
            let month = first < line.startMonth ? line.startMonth : first;
            month <= current;
            month = addMonths(month, 1)
          ) {
            const date = dueDate(line, month, input);
            if (
              date &&
              date < today &&
              plannedAmount(resumed, month, input) &&
              !plannedAmount(line, month, input) &&
              !isSettled(line, month, input)
            )
              override(id, month, 0);
          }
          const skipped = line.stoppedDebit;
          if (
            skipped &&
            skipped.month === current &&
            (dueDate(line, current, input) ?? today) >= today
          ) {
            const existing = overrideOf(draft, id, current);
            if (existing?.amount === 0) {
              if (skipped.amount === null)
                draft.remove("lineOverride", existing.id);
              else override(id, current, skipped.amount);
            }
          }
          edit(line, {
            archivedAt: null,
            endMonth: null,
            stoppedDebit: undefined,
          });
          continue;
        }
        if (!row) return stale();
        if (a.kind === "stop") {
          // A concurrent payment must never move "after this debit" on to the next one.
          if (
            !("next" in item) ||
            row.final ||
            item.next?.month !== row.next?.month ||
            item.next?.date !== row.next?.date ||
            item.next?.amount !== row.next?.amount
          )
            return stale();
          if (a.after) {
            if (!row.next) return stale();
            let endMonth = row.next.month;
            for (
              let i = 0;
              i < 24 &&
              lastMonthOf({ ...line, endMonth }, input) !== row.next.month;
              i++
            )
              endMonth = addMonths(endMonth, -1);
            if (
              endMonth < line.startMonth ||
              lastMonthOf({ ...line, endMonth }, input) !== row.next.month
            )
              return stale();
            edit(line, { endMonth });
          } else {
            const skip = row.next?.month === current;
            if (skip) override(id, current, 0);
            edit(line, {
              archivedAt: now,
              stoppedDebit: skip
                ? {
                    month: current,
                    amount: overrideOf(state, id, current)?.amount ?? null,
                  }
                : undefined,
            });
          }
        } else if (a.kind === "remind") {
          if (line.frequency !== "yearly") return invalid();
          edit(line, { renewalReminder: a.value });
        } else if (a.kind === "price") {
          if (line.amount !== a.from || row.final) return stale();
          // Protect existing history and explicit exceptions. The new price starts
          // with the next unpaid occurrence.
          for (
            let month = line.startMonth;
            month <= current;
            month = addMonths(month, 1)
          ) {
            if (
              month === current &&
              !isSettled(line, month, input) &&
              row.next?.month === month
            )
              break;
            if (input.closes.some((c) => c.month === month && !c.reopenedAt))
              continue;
            if (
              plannedAmount(line, month, input) &&
              !overrideOf(state, id, month)
            )
              override(id, month, line.amount);
          }
          edit(line, {
            amount: a.amount,
            previousPrice: line.amount,
            priceChangedOn: today,
          });
        }
      }
    }
    const writes = draft.writes();
    const rows: FutureUndo["rows"] = [];
    for (const { kind, id } of writes) {
      if (kind === "group" || kind === "pot") {
        if (state.get(kind, id)) return stale();
        rows.push({ kind, id, data: null });
      } else if (kind === "line")
        rows.push({ kind, id, data: state.get(kind, id) });
      else if (kind === "lineOverride")
        rows.push({ kind, id, data: state.get(kind, id) });
      else return invalid();
    }
    const undo: FutureUndo = {
      kind: "undo",
      rows,
      revision: revision(draft, rows),
    };
    return done(writes, { message: messages[a.kind], undo });
  },
};
