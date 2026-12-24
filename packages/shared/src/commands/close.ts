// Close and reopen, one write set each (design §7.5; the service `close.ts`).
//
// - Months close in order from the first budget month (409 _Clôture d’abord
//   [mois]._); today's month or a later one can't be closed (409); before
//   the first month, 404. A month already closed answers its close.
// - `month.close` writes every record of the close at once: an override 0
//   for every due item still unresolved and every purchase with no date not
//   made (`undone`), the close with its snapshot, its
//   effects and `lateChangesIn` (the late changes it took in, per source
//   month, frozen: design §5.3), one rollover carry per rollover line, the
//   leftover (to a pot, covered from one, or kept), and the archives of a
//   loan paid off and an instalment ended. Ids are natural keys
//   (`idFor("monthClose", [month])`, `idFor("carriedEntry", [month, lineId
//   | "leftover"])`, the leftover transfer by its month and rank), so two
//   devices' identical closes merge into one.
//   With `expected` (what the owner reviewed), a month that changed since is
//   refused (409 _Le mois a changé…_) and nothing is written.
// - `month.reopen`: the latest live close only (409 _Rouvre d’abord
//   [mois]._). Its carries are tombstoned (and every late change from the
//   month), its undone leftover transfer too, its skips and archives undone,
//   its closed-month edits tombstoned, and `lateChangesIn` released.
import type { CloseResponse } from "../api/close";
import { CONFLICT_MESSAGES } from "../api/errors";
import type { Line } from "../domain/lines";
import type {
  CarriedEntry,
  CloseEffects,
  LeftoverChoice,
  LeftoverSplit,
  MonthClose,
} from "../domain/months";
import { EMPTY_CLOSE_EFFECTS } from "../domain/months";
import type { Id, MonthKey } from "../domain/primitives";
import type { PendingTransfer } from "../domain/transfers";
import { rowRules } from "../engine/account-months";
import { loanRemaining } from "../engine/balances";
import { addMonths, budgetMonthRange } from "../engine/calendar";
import { closePreview, closeSnapshot } from "../engine/close";
import { closeChanges } from "../engine/close-changes";
import { potAvailable } from "../engine/pots";
import { plannedIn } from "../engine/schedule";
import type { MonthInput } from "../engine/types";
import type { Cents } from "../format/money";
import { idFor } from "../local/ids";
import type { LocalState } from "../local/types";
import { potOverdrawnError } from "../ui/accounts";
import { closeFirstText, reopenFirstText } from "../ui/close";
import { closeFirstOf } from "../views/close";
import { monthInputWithRules } from "../views/month-input";
import {
  balanceInputs,
  balanceOfPot,
  closesOf,
  requireRules,
} from "../views/rows";
import {
  conflict,
  Draft,
  done,
  inListOrder,
  invalid,
  isRefusal,
  notFound,
  type Refusal,
  settingsOf,
} from "../views/support";
import { settleInstalmentOverrides } from "./account-month";
import {
  ledgerCarries,
  ledgerPendingTransfers,
  withoutBaseline,
} from "./late-changes";
import { overrideOf, overrideRow } from "./overrides";
import type { CommandHandlers } from "./types";

const LEFTOVER_KINDS = new Set(["leftoverToPot", "coverFromPot"]);

/** `idFor("monthClose", [month])`, unless the month already has a close record (an imported one keeps its id). */
function closeIdOf(state: LocalState, month: MonthKey): Id {
  const stored = state
    .records("monthClose")
    .find((r) => r.data?.month === month);
  return stored?.id ?? idFor("monthClose", [month]);
}

/** The month's close record's data, reopened or not. */
function closeOf(state: LocalState, month: MonthKey): MonthClose | null {
  return state.all("monthClose").find((c) => c.month === month) ?? null;
}

/** What a close answers: its leftover transfer and its carries into the next month. */
export function closeResponseOf(
  state: LocalState,
  close: MonthClose,
): CloseResponse {
  const transfers = ledgerPendingTransfers(state)
    .filter(
      (p) =>
        p.sourceMonth === close.month &&
        LEFTOVER_KINDS.has(p.kind) &&
        p.deletedAt === null &&
        p.createdAt >= close.closedAt,
    )
    .sort((a, b) =>
      a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0,
    );
  const reasonRank = (c: CarriedEntry) =>
    c.reason === "rollover" ? 1 : c.reason === "leftover" ? 0 : 2;
  const carried = ledgerCarries(state)
    .filter(
      (c) =>
        c.fromMonth === close.month &&
        (c.reason === "rollover" || c.reason === "leftover"),
    )
    // The service orders by the reason's enum (rollover, leftover), then id.
    .sort(
      (a, b) =>
        reasonRank(b) - reasonRank(a) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  return {
    close: withoutBaseline(close),
    pendingTransfer: transfers[0] ?? null,
    carried,
  };
}

/** Where a leftover goes from or comes back to: the settings' account, else the first current account. */
function defaultAccountId(state: LocalState): Id | Refusal {
  const settings = settingsOf(state);
  if (settings?.defaultAccountId) return settings.defaultAccountId;
  const current = inListOrder(
    state
      .all("account")
      .filter((a) => a.kind === "current" && a.archivedAt === null),
  )[0];
  return current ? current.id : invalid();
}

/**
 * Whether a payment is still planned in the year after the month, past the
 * stored end: a change of its account's start day can move the last one later.
 */
function plannedLater(line: Line, input: MonthInput): boolean {
  for (let i = 1; i <= 12; i += 1) {
    if (plannedIn(line, addMonths(input.month, i), input)) return true;
  }
  return false;
}

/** The loan accounts paid off by the month's end (each payment's own) and the instalment lines it ends, not archived yet. */
function endedBy(input: MonthInput): { lineIds: Id[]; accountIds: Id[] } {
  const loans = input.accounts.filter(
    (a) => a.kind === "loan" && a.archivedAt === null,
  );
  const lineIds = new Set<Id>(
    input.lines
      .filter(
        (l) =>
          l.archivedAt === null &&
          l.instalmentCount !== null &&
          l.endMonth !== null &&
          l.endMonth <= input.month &&
          !plannedLater(l, input),
      )
      .map((l) => l.id),
  );
  const accountIds: Id[] = [];
  if (loans.length > 0) {
    const loanIds = new Set<Id>(loans.map((a) => a.id));
    const loanLines = input.lines.filter(
      (l) => l.loanAccountId !== null && loanIds.has(l.loanAccountId),
    );
    const loanLineIds = new Set<Id>(loanLines.map((l) => l.id));
    const txs = (input.history ?? input.transactions).filter(
      (t) =>
        t.deletedAt === null &&
        t.date <= budgetMonthRange(input.month, rowRules(t, input)).end &&
        ((t.lineId !== null && loanLineIds.has(t.lineId)) ||
          (t.type === "adjustment" && loanIds.has(t.accountId))),
    );
    for (const loan of loans) {
      if (loanRemaining(loan, txs, input.lines) > 0) continue;
      accountIds.push(loan.id);
      for (const l of loanLines) {
        if (l.loanAccountId === loan.id && l.archivedAt === null)
          lineIds.add(l.id);
      }
    }
  }
  return { lineIds: [...lineIds].sort(), accountIds: accountIds.sort() };
}

/**
 * The leftover still to choose for, written as the choice says: to a pot,
 * covered from one (what it has, the rest kept), or kept for the next month.
 * A pot's `amount` is its share (D14): the same sign as the leftover, at most
 * all of it, and the rest is kept. Answers the split it wrote.
 */
function writeLeftover(
  draft: Draft,
  month: MonthKey,
  remaining: Cents,
  choice: LeftoverChoice | null,
  at: string,
): Refusal | LeftoverSplit | null {
  if (remaining === 0 || choice === null) return null;
  const next = addMonths(month, 1);
  const keep = (amount: Cents) => {
    if (amount === 0) return;
    const id = idFor("carriedEntry", [month, "leftover"]);
    draft.put("carriedEntry", {
      id,
      intoMonth: next,
      amount,
      reason: "leftover",
      fromMonth: month,
      lineId: null,
      createdAt: draft.record("carriedEntry", id)?.data?.createdAt ?? at,
      updatedAt: at,
    });
  };
  if (choice.kind === "carry") {
    keep(remaining);
    return { pot: 0, nextMonth: remaining };
  }
  const share = choice.amount ?? remaining;
  if (
    share === 0 ||
    Math.sign(share) !== Math.sign(remaining) ||
    Math.abs(share) > Math.abs(remaining)
  ) {
    return invalid();
  }
  const pot = draft.get("pot", choice.potId);
  if (!pot || pot.archivedAt !== null) return notFound();
  const accountId = defaultAccountId(draft);
  if (isRefusal(accountId)) return accountId;
  // One per close: the rank among the month's leftover transfers ever made
  // (a reopen keeps a done one and tombstones an undone one).
  const rank = draft
    .records("pendingTransfer")
    .filter(
      (r) => r.data?.sourceMonth === month && LEFTOVER_KINDS.has(r.data.kind),
    ).length;
  const transfer = {
    id: idFor("pendingTransfer", [month, "leftover", String(rank)]),
    sourceTransactionId: null,
    sourceMonth: month,
    doneAt: null,
    transferTransactionId: null,
    deletedAt: null,
    createdAt: at,
    updatedAt: at,
  } satisfies Partial<PendingTransfer>;
  if (remaining > 0) {
    draft.put("pendingTransfer", {
      ...transfer,
      kind: "leftoverToPot",
      fromAccountId: accountId,
      fromPotId: null,
      toAccountId: pot.accountId,
      toPotId: pot.id,
      amount: share,
    });
    keep(remaining - share);
    return { pot: share, nextMonth: remaining - share };
  }
  // A pot covers what it has; the rest is kept for the next month. A share
  // asked for beyond what it has is refused.
  const available = potAvailable({
    ...pot,
    ...balanceOfPot(pot, balanceInputs(draft)),
  });
  if (choice.amount !== undefined && -share > available) {
    return invalid(potOverdrawnError(pot.name, available));
  }
  const cover = Math.min(-share, available);
  if (cover <= 0) return invalid(potOverdrawnError(pot.name, available));
  draft.put("pendingTransfer", {
    ...transfer,
    kind: "coverFromPot",
    fromAccountId: pot.accountId,
    fromPotId: pot.id,
    toAccountId: accountId,
    toPotId: null,
    amount: cover,
  });
  keep(remaining + cover);
  return { pot: -cover, nextMonth: remaining + cover };
}

/** The late changes carried into `month`, per closed month they came from: what its close takes in. */
function lateChangesInto(input: MonthInput): Record<MonthKey, Cents> {
  const into: Record<string, Cents> = {};
  for (const c of input.carried) {
    if (
      c.reason !== "lateChange" ||
      c.intoMonth !== input.month ||
      c.fromMonth === null
    )
      continue;
    into[c.fromMonth] = (into[c.fromMonth] ?? 0) + c.amount;
  }
  return into as Record<MonthKey, Cents>;
}

export const closeCommands: CommandHandlers<"month.close" | "month.reopen"> = {
  "month.close": (state, { month, body, expected }, ctx) => {
    const rules = requireRules(state);
    if (isRefusal(rules)) return rules;
    const existing = closeOf(state, month);
    if (existing && existing.reopenedAt === null) {
      return done([], closeResponseOf(state, existing));
    }
    const data = monthInputWithRules(state, rules, month);
    const first = closeFirstOf(data, data.closes, month, ctx.today);
    if (isRefusal(first)) return first;
    if (first !== null) return conflict(closeFirstText(first));

    const preview = closePreview(data, []);
    // A pull or another edit can add a bill without moving the leftover (one
    // unresolved counts as skipped), so the whole page is compared.
    if (expected && closeChanges(expected, preview).length > 0)
      return conflict(CONFLICT_MESSAGES.changedClose);

    const snapshot = closeSnapshot(preview);
    const remaining = preview.leftover - (preview.alreadySent?.amount ?? 0);
    const choice = remaining === 0 ? null : body.leftoverChoice;
    if (remaining !== 0 && choice === null) return invalid();
    const at = ctx.now;
    const draft = new Draft(state, at);

    // 1. Due items still unresolved, and purchases with no date never made:
    // skipped for real; the owner's own
    // overrides a skip replaces are kept, so the reopen gives them back.
    const skippedLineIds = [
      ...new Set(
        [...preview.unresolved, ...(preview.undone ?? [])].map((d) => d.lineId),
      ),
    ].sort();
    // Like due.skip, a close may reuse a key occupied by a payment
    // displaced by a concurrent calendar change. Settle the affected
    // schedule before remembering what a reopen should restore.
    for (const id of skippedLineIds) {
      for (const w of settleInstalmentOverrides(state, ctx, id, month)) {
        if (w.data) draft.put(w.kind, w.data);
        else draft.remove(w.kind, w.id);
      }
    }
    const replacedOverrides = skippedLineIds.flatMap((lineId) => {
      const o = overrideOf(draft, lineId, month);
      return o && o.amount !== 0 ? [{ lineId, amount: o.amount }] : [];
    });
    for (const lineId of skippedLineIds) {
      draft.put(
        "lineOverride",
        overrideRow(draft, { lineId, month, amount: 0 }, at),
      );
    }
    // 3. Rollover carries into the next month.
    for (const l of snapshot.lines) {
      if (l.rolloverCarry === 0) continue;
      const id = idFor("carriedEntry", [month, l.lineId]);
      draft.put("carriedEntry", {
        id,
        intoMonth: addMonths(month, 1),
        amount: l.rolloverCarry,
        reason: "rollover",
        fromMonth: month,
        lineId: l.lineId,
        createdAt: at,
        updatedAt: at,
      });
    }
    // 4. The leftover.
    const split = writeLeftover(draft, month, remaining, choice, at);
    if (split !== null && isRefusal(split)) return split;
    // 5. What ended.
    const ended = endedBy(data);
    for (const id of ended.lineIds) {
      const line = draft.get("line", id);
      if (line) draft.put("line", { ...line, archivedAt: at, updatedAt: at });
    }
    for (const id of ended.accountIds) {
      const account = draft.get("account", id);
      if (account)
        draft.put("account", { ...account, archivedAt: at, updatedAt: at });
    }
    const effects: CloseEffects = {
      skippedLineIds,
      replacedOverrides,
      archivedLineIds: ended.lineIds,
      archivedAccountIds: ended.accountIds,
    };
    // 2. The close (a reopened month's record is reused).
    const close: MonthClose = {
      id: existing?.id ?? closeIdOf(state, month),
      month,
      createdAt: existing?.createdAt ?? at,
      closedAt: at,
      reopenedAt: null,
      leftoverChoice: choice,
      leftoverSplit: split,
      snapshot,
      effects,
      lateChangesIn: lateChangesInto(data),
      updatedAt: at,
    };
    draft.put("monthClose", close);
    return done(draft.writes(), closeResponseOf(draft, close));
  },

  "month.reopen": (state, { month }, ctx) => {
    const rules = requireRules(state);
    if (isRefusal(rules)) return rules;
    const row = closeOf(state, month);
    if (!row) return notFound();
    if (row.reopenedAt !== null) return done([], { close: row });
    const latest = closesOf(state)
      .filter((c) => c.reopenedAt === null)
      .at(-1);
    if (latest && latest.month !== month) {
      return conflict(reopenFirstText(latest.month));
    }
    const at = ctx.now;
    const draft = new Draft(state, at);
    // Its edit log: the next close starts a new snapshot (Phase 6).
    for (const e of state.all("closedMonthEdit")) {
      if (e.month === month) draft.remove("closedMonthEdit", e.id);
    }
    // Its carries and late changes all went into open months.
    for (const c of state.all("carriedEntry")) {
      if (c.fromMonth === month) draft.remove("carriedEntry", c.id);
    }
    // Its leftover transfer, unless done: soft-deleted (the row keeps its data).
    for (const p of state.all("pendingTransfer")) {
      if (
        p.sourceMonth === month &&
        LEFTOVER_KINDS.has(p.kind) &&
        p.doneAt === null &&
        p.deletedAt === null
      ) {
        draft.remove("pendingTransfer", p.id);
      }
    }
    const effects = row.effects;
    // The overrides the close replaced get their amount back; the ones it
    // created go.
    const restored = new Set<Id>();
    for (const o of effects.replacedOverrides ?? []) {
      const stored = overrideOf(state, o.lineId, month);
      if (stored && stored.amount === 0) {
        draft.put("lineOverride", {
          ...stored,
          amount: o.amount,
          updatedAt: at,
        });
        restored.add(o.lineId);
      }
    }
    for (const lineId of effects.skippedLineIds) {
      if (restored.has(lineId)) continue;
      const stored = overrideOf(state, lineId, month);
      if (stored && stored.amount === 0)
        draft.remove("lineOverride", stored.id);
    }
    for (const id of effects.archivedLineIds) {
      const line = state.get("line", id);
      // Brought back by hand since the close: it stays as it is (R3).
      if (line && line.archivedAt !== null)
        draft.put("line", { ...line, archivedAt: null, updatedAt: at });
    }
    for (const id of effects.archivedAccountIds) {
      const account = state.get("account", id);
      if (account && account.archivedAt !== null)
        draft.put("account", { ...account, archivedAt: null, updatedAt: at });
    }
    const close: MonthClose = {
      ...row,
      reopenedAt: at,
      effects: EMPTY_CLOSE_EFFECTS,
      lateChangesIn: {},
      updatedAt: at,
    };
    draft.put("monthClose", close);
    return done(draft.writes(), { close });
  },
};
