// Due items as commands (Task L1): the service's tests (`due.test.ts`, and
// `pot-payments.test.ts`'s validated set-aside bills) against the state in
// memory. The sync's op-id replay is gone: a command runs once, and the same
// `transactionId` answers the stored row.
import { beforeEach, describe, expect, it } from "vitest";
import {
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  monthClosedMessage,
  VALIDATION_MESSAGES,
} from "../api/errors";
import type { DueValidateRequest } from "../api/months";
import { SCHEMA_MESSAGES } from "../domain/messages";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleIds as X } from "../fixtures/example-world";
import { idFor } from "../local/ids";
import { lateChangeCarries } from "./late-changes";
import { DEC, DEVICE_B, Ledger, NOT_FOUND, NOV } from "./ledger.testkit";

const A = X.accounts;
const P = X.pots;
const L = X.lines;
const today = "2026-12-10" as IsoDate;

let ledger: Ledger;
beforeEach(() => {
  ledger = new Ledger();
});

const electricite = (
  fields: Partial<DueValidateRequest> = {},
): DueValidateRequest => ({
  lineId: L.electricite,
  month: DEC,
  amount: 7120,
  accountId: A.compteCourant,
  date: today,
  ...fields,
});
const validate = (body: DueValidateRequest) =>
  ledger.ok({ type: "due.validate", body });
const skip = (lineId: Id, month = DEC) =>
  ledger.run({ type: "due.skip", body: { lineId, month } });
const rowsOn = (lineId: Id) =>
  ledger.transactions().filter((t) => t.lineId === lineId);
const reopenNovembre = () =>
  ledger.edit("monthClose", X.closes.novembre, {
    reopenedAt: "2026-12-06T09:00:00.000Z",
  });

describe("due.validate", () => {
  it("Électricité at 71,20 €: one expense for the month, then the stored row again, nothing written", () => {
    const id = ledger.newId();
    const first = validate(electricite({ transactionId: id }));
    expect(first.transaction).toMatchObject({
      id,
      type: "expense",
      amount: 7120,
      date: today,
      countsFor: DEC,
      occurrenceMonth: DEC,
      source: "due",
      lineId: L.electricite,
      accountId: A.compteCourant,
      toAccountId: null,
      toPotId: null,
      potId: null,
      paidFromPotId: null,
      description: null,
      name: null,
      emoji: null,
      beforePocket: false,
      deletedAt: null,
      tags: [],
    });

    const again = ledger.run({
      type: "due.validate",
      body: electricite({ transactionId: id }),
    });
    expect(again).toEqual({ writes: [], result: first, notes: [] });
    expect(
      rowsOn(L.electricite).filter((t) => t.countsFor === DEC),
    ).toHaveLength(1);

    const summary = ledger.summary(DEC);
    expect(summary.figures.committed).toBe(152085);
    expect(summary.due.find((d) => d.lineId === L.electricite)).toMatchObject({
      status: "settled",
      actual: 7120,
      transactionId: id,
    });
  });

  it("a pending payment cannot be confirmed or skipped after settlement", () => {
    const body = electricite({ transactionId: ledger.newId() });
    const first = ledger.ok({ type: "due.validate", pendingOnly: true, body });
    const balance = ledger.accountBalance(A.compteCourant);
    expect(
      ledger.run({ type: "due.validate", pendingOnly: true, body }),
    ).toEqual({
      writes: [],
      result: first,
      notes: [],
    });
    const refusal = {
      error: "conflict",
      message: CONFLICT_MESSAGES.automaticEntryExists,
    };
    expect(
      ledger.refused({
        type: "due.validate",
        pendingOnly: true,
        body: electricite({ transactionId: ledger.newId() }),
      }),
    ).toEqual(refusal);
    expect(
      ledger.refused({
        type: "due.skip",
        pendingOnly: true,
        body: { lineId: L.electricite, month: DEC },
      }),
    ).toEqual(refusal);
    expect(ledger.accountBalance(A.compteCourant)).toBe(balance);
    expect(
      rowsOn(L.electricite).filter((t) => t.countsFor === DEC),
    ).toHaveLength(1);
    ledger.ok({ type: "transaction.delete", id: first.transaction.id });
    const replacement = ledger.ok({
      type: "due.validate",
      pendingOnly: true,
      body: electricite(),
    });
    expect(replacement.transaction.id).not.toBe(first.transaction.id);
    expect(ledger.accountBalance(A.compteCourant)).toBe(balance);
  });

  it("a stale savings confirmation after a skip cannot move either balance", () => {
    const body = electricite({ lineId: L.provision, amount: 2917 });
    const balances = () =>
      [A.compteCourant, A.livretA].map((id) => ledger.accountBalance(id));
    const before = balances();
    const skipCommand = {
      type: "due.skip",
      pendingOnly: true,
      body: { lineId: L.provision, month: DEC },
    } as const;
    ledger.ok(skipCommand);
    const refusal = {
      error: "conflict",
      message: CONFLICT_MESSAGES.changedDue,
    };
    expect(
      ledger.refused({ type: "due.validate", pendingOnly: true, body }),
    ).toEqual(refusal);
    expect(ledger.refused(skipCommand)).toEqual(refusal);
    expect(balances()).toEqual(before);
  });

  it.each(["deleted", "skipped", "replaced"] as const)(
    "a lost reply cannot revive a %s payment, even with an edited amount",
    (outcome) => {
      const body = electricite({
        transactionId: ledger.newId(),
        lineId: L.provision,
        amount: 10000,
      });
      const first = ledger.ok({
        type: "due.validate",
        pendingOnly: true,
        body,
      });
      ledger.ok({ type: "transaction.delete", id: first.transaction.id });
      if (outcome === "skipped") skip(L.provision);
      if (outcome === "replaced")
        validate({ ...body, transactionId: ledger.newId() });
      const balances = () =>
        [A.compteCourant, A.livretA].map((id) => ledger.accountBalance(id));
      const before = balances();
      for (const amount of [10000, 12500]) {
        expect(
          ledger.refused({
            type: "due.validate",
            pendingOnly: true,
            body: { ...body, amount },
          }),
        ).toEqual({ error: "conflict", message: CONFLICT_MESSAGES.changedDue });
        expect(balances()).toEqual(before);
        expect(
          ledger.state.get("transaction", first.transaction.id),
        ).toBeNull();
      }
    },
  );

  it("corrects an edited retry on the same live payment in a single command", () => {
    const body = electricite({
      transactionId: ledger.newId(),
      lineId: L.provision,
      amount: 10000,
    });
    const first = ledger.ok({ type: "due.validate", pendingOnly: true, body });
    const before = ledger.accountBalance(A.compteCourant);
    expect(
      ledger.refused({
        type: "due.validate",
        pendingOnly: true,
        body: { ...body, accountId: A.especes },
      }),
    ).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.automaticEntryExists,
    });
    const corrected = ledger.ok({
      type: "due.validate",
      pendingOnly: true,
      body: { ...body, amount: 12500 },
    });
    expect(corrected.transaction).toMatchObject({
      id: first.transaction.id,
      source: "due",
      occurrenceMonth: DEC,
      countsFor: DEC,
      amount: 12500,
      accountId: A.compteCourant,
      toAccountId: A.livretA,
      toPotId: P.provision,
    });
    expect(ledger.accountBalance(A.compteCourant)).toBe(before - 2500);
  });

  it("without a client id it makes one", () => {
    const { transaction } = validate(electricite());
    expect(ledger.tx(transaction.id)).toMatchObject({
      source: "due",
      amount: 7120,
    });
  });

  it("novembre's salary validated on 7 décembre, novembre open, counts for novembre", () => {
    reopenNovembre();
    expect(
      validate({
        lineId: L.salaire,
        month: NOV,
        amount: 240000,
        accountId: A.compteCourant,
        date: "2026-12-07" as IsoDate,
      }).transaction,
    ).toMatchObject({
      type: "income",
      countsFor: NOV,
      occurrenceMonth: NOV,
      date: "2026-12-07",
    });
  });

  it("a savings line writes a transfer into its pot's account and pot", () => {
    expect(
      validate(electricite({ lineId: L.provision, amount: 2917 })).transaction,
    ).toMatchObject({
      type: "transfer",
      accountId: A.compteCourant,
      toAccountId: A.livretA,
      toPotId: P.provision,
      source: "due",
    });
  });

  it.each(["account", "pot"] as const)(
    "rejects an archived savings destination (%s) without moving money",
    (target) => {
      const body = electricite({ lineId: L.provision, amount: 2917 });
      if (target === "account")
        ledger.ok({ type: "account.archive", id: A.livretA });
      else ledger.ok({ type: "pot.archive", id: P.provision });
      const before = [A.compteCourant, A.livretA].map((id) =>
        ledger.accountBalance(id),
      );
      expect(ledger.refused({ type: "due.validate", body }).error).toBe(
        "invalid",
      );
      expect(
        [A.compteCourant, A.livretA].map((id) => ledger.accountBalance(id)),
      ).toEqual(before);
      if (target === "account")
        ledger.ok({ type: "account.unarchive", id: A.livretA });
      else ledger.ok({ type: "pot.unarchive", id: P.provision });
      expect(validate(body).transaction.amount).toBe(2917);
    },
  );

  it("a savings transfer from the pot's own account: invalid", () => {
    expect(
      ledger.refused({
        type: "due.validate",
        body: electricite({
          lineId: L.provision,
          amount: 2917,
          accountId: A.livretA,
        }),
      }),
    ).toEqual({
      error: "invalid",
      message: SCHEMA_MESSAGES.transferSameAccount,
    });
  });

  it("validating early is allowed; a date after today is invalid futureDate", () => {
    expect(
      validate(electricite({ lineId: L.telephone, amount: 1599 })).transaction
        .date,
    ).toBe(today);
    expect(
      ledger.refused({
        type: "due.validate",
        body: electricite({ date: "2026-12-11" as IsoDate }),
      }),
    ).toEqual({ error: "invalid", message: VALIDATION_MESSAGES.futureDate });
  });

  it("a closed month is taken: the row counts for it, its late change derived, its note and log", () => {
    const out = ledger.run({
      type: "due.validate",
      body: electricite({ month: NOV, date: "2026-12-01" as IsoDate }),
    });
    if ("error" in out) throw new Error(out.message);
    expect(out.result.transaction).toMatchObject({
      countsFor: NOV,
      source: "due",
    });
    expect(out.notes).toEqual([{ code: "closedMonth", month: NOV }]);
    expect(
      lateChangeCarries(ledger.state, DEC).map((c) => [
        c.fromMonth,
        c.intoMonth,
        c.amount,
      ]),
    ).toEqual([[NOV, DEC, -1200 - 7120]]);
    expect(ledger.log()).toEqual([[NOV, "added", out.result.transaction.id]]);
  });

  it("a spending line is invalid; an unknown line or account not_found", () => {
    expect(
      ledger.refused({
        type: "due.validate",
        body: electricite({ lineId: L.courses }),
      }),
    ).toEqual({ error: "invalid", message: ERROR_MESSAGES.invalid });
    for (const body of [
      electricite({ lineId: ledger.newId() }),
      electricite({ accountId: ledger.newId() }),
    ]) {
      expect(ledger.refused({ type: "due.validate", body })).toEqual({
        error: "not_found",
        message: NOT_FOUND,
      });
    }
  });

  it("archiving a payer blocks a new write but leaves a previously saved retry idempotent", () => {
    const body = electricite({ transactionId: ledger.newId() });
    const saved = validate(body);
    ledger.ok({ type: "account.archive", id: body.accountId });
    const balance = ledger.accountBalance(body.accountId);
    expect(
      ledger.refused({ type: "due.validate", body: electricite() }).error,
    ).toBe("invalid");
    expect(validate(body)).toEqual(saved);
    expect(ledger.accountBalance(body.accountId)).toBe(balance);
  });
  it("before setup's start day: setupNotStarted", () => {
    for (const rule of ledger.state.all("monthStartRule")) {
      ledger.drop("monthStartRule", rule.id);
    }
    expect(
      ledger.refused({ type: "due.validate", body: electricite() }),
    ).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.setupNotStarted,
    });
  });
});

describe("due.skip", () => {
  it("_Pas ce mois-ci_: an override of 0 with its natural-key id, previous null", () => {
    const out = skip(L.electricite);
    if ("error" in out) throw new Error(out.message);
    expect(out.result.previous).toBeNull();
    expect(out.result.override).toMatchObject({
      id: idFor("lineOverride", [L.electricite, DEC]),
      lineId: L.electricite,
      month: DEC,
      amount: 0,
    });
    expect(
      ledger.summary(DEC).due.find((d) => d.lineId === L.electricite),
    ).toMatchObject({ status: "skipped", planned: 0 });
  });

  it("replaces an earlier override, keeping its id, and answers its amount", () => {
    const earlier = ledger.newId();
    ledger.apply(
      [
        {
          kind: "lineOverride",
          id: earlier,
          data: {
            id: earlier,
            createdAt: "2026-12-08T10:00:00.000Z",
            updatedAt: "2026-12-08T10:00:00.000Z",
            lineId: L.electricite,
            month: DEC,
            amount: 7500,
          },
        },
      ],
      "2026-12-08T10:00:00.000Z",
    );
    const out = skip(L.electricite);
    if ("error" in out) throw new Error(out.message);
    expect(out.result.previous).toBe(7500);
    expect(out.result.override).toMatchObject({ id: earlier, amount: 0 });
    expect(
      ledger.state
        .all("lineOverride")
        .filter((o) => o.lineId === L.electricite && o.month === DEC),
    ).toHaveLength(1);
  });

  it("two devices skipping the same item offline make one override", () => {
    const phone = ledger.fork(DEVICE_B);
    skip(L.electricite);
    phone.run({
      type: "due.skip",
      body: { lineId: L.electricite, month: DEC },
    });
    Ledger.sync(ledger, phone);
    expect(
      ledger.state
        .all("lineOverride")
        .filter((o) => o.lineId === L.electricite && o.month === DEC),
    ).toHaveLength(1);
  });

  it("a closed month: conflict with the month's name, nothing written", () => {
    expect(
      ledger.refused({
        type: "due.skip",
        body: { lineId: L.electricite, month: NOV },
      }),
    ).toEqual({ error: "conflict", message: monthClosedMessage(NOV) });
    expect(monthClosedMessage(NOV)).toBe(
      "Novembre est clôturé : ses montants ne changeront pas.",
    );
  });

  it("a spending line is invalid; an unknown line not_found", () => {
    expect(
      ledger.refused({
        type: "due.skip",
        body: { lineId: L.sorties, month: DEC },
      }).error,
    ).toBe("invalid");
    expect(
      ledger.refused({
        type: "due.skip",
        body: { lineId: ledger.newId(), month: DEC },
      }).error,
    ).toBe("not_found");
  });

  it("a skip made offline before the entry's day stops it being materialized", () => {
    // Offline on 14 December the phone skips Netflix (due the 15th); on the 16th the store materializes.
    ledger.today = "2026-12-14" as IsoDate;
    skip(L.netflix);
    ledger.today = "2026-12-16" as IsoDate;
    ledger.materialize();
    expect(rowsOn(L.netflix).filter((t) => t.countsFor === DEC)).toEqual([]);
    expect(
      ledger.summary(DEC).due.find((d) => d.lineId === L.netflix),
    ).toMatchObject({ status: "skipped" });
  });
});

describe("a pot-paid bill validated writes its potRepay (pot-payments)", () => {
  const assurance = (fields: Partial<DueValidateRequest> = {}) =>
    electricite({ lineId: L.assuranceAuto, amount: 35000, ...fields });
  const live = <T extends { deletedAt: string | null }>(rows: T[]) =>
    rows.filter((r) => r.deletedAt === null);

  it("validated: the expense is paid from Provision, once per transactionId", () => {
    const id = ledger.newId();
    const first = validate(assurance({ transactionId: id }));
    validate(assurance({ transactionId: id }));
    expect(first.transaction).toMatchObject({
      source: "due",
      paidFromPotId: P.provision,
    });
    expect(live(ledger.repaysOf(id))).toEqual([
      expect.objectContaining({ amount: 11668, sourceMonth: DEC }),
    ]);
  });

  it("validated with a pendingTransferId: the repay takes that id", () => {
    const id = ledger.newId();
    const repayId = ledger.newId();
    validate(assurance({ transactionId: id, pendingTransferId: repayId }));
    expect(live(ledger.repaysOf(id)).map((r) => r.id)).toEqual([repayId]);
  });

  it("a pot backed by an archived account cannot create a new repayment", () => {
    ledger.ok({ type: "account.archive", id: A.livretA });
    const id = ledger.newId();
    expect(
      validate(assurance({ transactionId: id })).transaction.paidFromPotId,
    ).toBeNull();
    expect(ledger.repaysOf(id)).toEqual([]);
  });

  it("validated from an archived pot: a plain bill", () => {
    ledger.edit("pot", P.provision, { archivedAt: "2026-12-10T10:00:00.000Z" });
    const id = ledger.newId();
    expect(
      validate(assurance({ transactionId: id })).transaction.paidFromPotId,
    ).toBeNull();
    expect(ledger.repaysOf(id)).toEqual([]);
  });

  it("a set-aside bill paid in full by its pot adds 0 to committed; one Provision can't cover adds only the rest", () => {
    const before = ledger.summary(DEC).figures.committed;
    // Assurance auto falls due on 11 December instead of 30 July.
    ledger.edit("line", L.assuranceAuto, { anchorMonth: DEC, dueDay: 11 });
    // Not paid yet: what Provision can't cover counts already.
    expect(ledger.summary(DEC).figures.committed).toBe(before + 23332);
    validate(assurance());
    expect(ledger.summary(DEC).figures.committed).toBe(before + 23332);

    ledger = new Ledger();
    ledger.edit("line", L.assuranceAuto, { anchorMonth: DEC, dueDay: 11 });
    validate(assurance({ amount: 10000 }));
    expect(ledger.summary(DEC).figures.committed).toBe(before);
  });
});
