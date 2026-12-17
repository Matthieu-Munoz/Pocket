import { describe, expect, it } from "vitest";
import type { Id } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleIds as X } from "../fixtures/example-world";
import { fixtureRecord } from "../fixtures/state-from-world";
import { idFor } from "../local/ids";
import { activityEditPreview } from "../views/edit-preview";
import { activityEditBody } from "./activity-edits";
import { ledgerCalendar } from "./late-changes";
import { DEC, DEVICE_B, Ledger, NOV } from "./ledger.testkit";
import type { CommandOf, ResultOf } from "./types";

const { lines, transactions, accounts } = X;
const command = (
  transaction: Transaction,
  action: CommandOf<"transaction.activity">["action"],
) => ({ type: "transaction.activity", transaction, action }) as const;
const receipt = ({ transaction, undo }: ResultOf<"transaction.activity">) =>
  command(transaction, undo);
const read = (ledger: Ledger, id: Id = transactions.pharmacie) => {
  const tx = ledger.tx(id);
  if (!tx) throw new Error("Missing test purchase");
  return tx;
};

describe("Activity corrections", () => {
  it("uses only the pot's available funds for an edited transfer and refuses stale Undo after they are spent", () => {
    const ledger = new Ledger();
    const pot = ledger.potBalance(X.pots.voyage);
    const available = pot.balance - pot.owedBack;
    const body = {
      type: "transfer" as const,
      date: ledger.today,
      amount: available,
      accountId: accounts.livretA,
      potId: X.pots.voyage,
      toAccountId: accounts.compteCourant,
    };
    const tx = ledger.ok({
      type: "transaction.upsert",
      id: ledger.newId(),
      body,
    }).transaction;
    const patch = activityEditBody(tx);
    const excessive = { ...patch, amount: available + 1 };
    expect(
      activityEditPreview(ledger.state, ledger.today, tx, excessive),
    ).toBeNull();
    ledger.refused(command(tx, { kind: "edit", body: excessive }));
    const saved = ledger.ok(
      command(tx, { kind: "edit", body: { ...patch, amount: available - 1 } }),
    );
    ledger.ok({
      type: "transaction.upsert",
      id: ledger.newId(),
      body: { ...body, amount: 1 },
    });
    expect(ledger.refused(receipt(saved)).error).toBe("conflict");
    expect(read(ledger, tx.id).amount).toBe(available - 1);
  });

  it("limits an opening entry to amount and line and never repeats or splits it", () => {
    const ledger = new Ledger();
    ledger.edit("transaction", transactions.pharmacie, { beforePocket: true });
    const tx = read(ledger);
    ledger.refused(command(tx, { kind: "repeat" }));
    ledger.refused(
      command(tx, { kind: "split", lineId: lines.courses, amount: 10 }),
    );
    ledger.refused(
      command(tx, {
        kind: "edit",
        body: { ...activityEditBody(tx), date: ledger.today },
      }),
    );
    const saved = ledger.ok(
      command(tx, {
        kind: "edit",
        body: { ...activityEditBody(tx), amount: 532, lineId: lines.courses },
      }),
    );
    expect(saved.transaction).toMatchObject({
      beforePocket: true,
      amount: 532,
      lineId: lines.courses,
    });
  });

  it("allows correcting the date of an expense backdated before restart and guards a split of rows held by the opening", () => {
    const ledger = new Ledger();
    const at = "2026-12-10T09:00:00.000Z";
    ledger.put(
      fixtureRecord("firstMonth", {
        id: idFor("firstMonth", []),
        at,
        day: ledger.today,
        opening: 123456,
        passed: [],
        later: [],
        held: [],
        createdAt: at,
        updatedAt: at,
        month: DEC,
        made: { transactionIds: [], overrides: [] },
      }),
    );
    const original = read(ledger);
    expect(original.beforePocket).toBe(false);
    ledger.refused(
      command(original, { kind: "split", amount: 220, lineId: lines.courses }),
    );
    const tx = ledger.ok({
      type: "transaction.upsert",
      id: ledger.newId(),
      body: activityEditBody(original),
    }).transaction;
    expect(tx.beforePocket).toBe(true);
    ledger.refused(command(tx, { kind: "repeat" }));
    const before = ledger.accountBalance(tx.accountId);
    const body = { ...activityEditBody(tx), date: ledger.today };
    const preview = activityEditPreview(ledger.state, ledger.today, tx, body);
    const saved = ledger.ok(command(tx, { kind: "edit", body }));
    expect(saved.transaction.beforePocket).toBe(false);
    expect(ledger.accountBalance(tx.accountId)).toBe(before - tx.amount);
    expect(ledger.summary().figures.forecast).toBe(preview?.forecast);
    ledger.ok(receipt(saved));
    expect(ledger.accountBalance(tx.accountId)).toBe(before);
  });
  function partialRepayment(ledger: Ledger) {
    const tx = ledger.ok({
      type: "transaction.upsert",
      id: ledger.newId(),
      body: { ...activityEditBody(read(ledger)), paidFromPotId: X.pots.voyage },
    }).transaction;
    const pending = ledger.repaysOf(tx.id)[0];
    if (!pending) throw new Error("Missing repayment");
    const { pendingTransfer } = ledger.ok({
      type: "transfer.update",
      id: pending.id,
      body: { amount: 300 },
    });
    return { tx, pendingTransfer };
  }

  it("renaming a partially repaid expense keeps its chosen repayment and forecast, including Undo", () => {
    const ledger = new Ledger();
    const { tx, pendingTransfer } = partialRepayment(ledger);
    const before = ledger.summary().figures.forecast;
    const body = { ...activityEditBody(tx), name: "Médicaments" };
    expect(
      activityEditPreview(ledger.state, ledger.today, tx, body)?.forecast,
    ).toBe(before);
    const saved = ledger.ok(command(tx, { kind: "edit", body }));
    expect(ledger.pending(pendingTransfer.id)).toEqual(pendingTransfer);
    ledger.ok(receipt(saved));
    expect(ledger.pending(pendingTransfer.id)).toEqual(pendingTransfer);
  });

  it.each([220, 600])(
    "splits %i without expanding the chosen repayment or losing its amount on Undo",
    (amount) => {
      const ledger = new Ledger();
      const { tx, pendingTransfer } = partialRepayment(ledger);
      const pot = ledger.potBalance(X.pots.voyage);
      const saved = ledger.ok(
        command(tx, { kind: "split", lineId: lines.courses, amount }),
      );
      expect(ledger.potBalance(X.pots.voyage)).toEqual(pot);
      const pending = ledger
        .listPending()
        .filter(
          (p) =>
            p.sourceTransactionId === tx.id ||
            p.sourceTransactionId === saved.transaction.id,
        );
      expect(pending.reduce((sum, p) => sum + p.amount, 0)).toBe(
        pendingTransfer.amount,
      );
      for (const p of pending) {
        if (!p.sourceTransactionId) throw new Error("Missing source");
        expect(p.amount).toBeLessThanOrEqual(
          read(ledger, p.sourceTransactionId).amount,
        );
      }
      ledger.ok(receipt(saved));
      expect(ledger.potBalance(X.pots.voyage)).toEqual(pot);
      expect(ledger.pending(pendingTransfer.id).amount).toBe(
        pendingTransfer.amount,
      );
      expect(read(ledger, tx.id).amount).toBe(tx.amount);
    },
  );

  it("restores the chosen amount when undoing a change of funding", () => {
    const ledger = new Ledger();
    const { tx, pendingTransfer } = partialRepayment(ledger);
    const saved = ledger.ok(
      command(tx, {
        kind: "edit",
        body: { ...activityEditBody(tx), paidFromPotId: null },
      }),
    );
    expect(ledger.pending(pendingTransfer.id).deletedAt).not.toBeNull();
    ledger.ok(receipt(saved));
    expect(ledger.pending(pendingTransfer.id)).toMatchObject({
      amount: 300,
      deletedAt: null,
    });
  });

  it("refuses a repeat when the chosen pot cannot cover any of it", () => {
    const ledger = new Ledger();
    const { tx } = partialRepayment(ledger);
    const pot = ledger.potBalance(X.pots.voyage);
    ledger.ok({
      type: "transaction.upsert",
      id: ledger.newId(),
      body: {
        type: "transfer",
        date: ledger.today,
        amount: pot.balance - pot.owedBack,
        accountId: accounts.livretA,
        potId: X.pots.voyage,
        toAccountId: accounts.compteCourant,
      },
    });
    const balance = ledger.accountBalance(tx.accountId);
    ledger.refused(command(tx, { kind: "repeat" }));
    expect(ledger.accountBalance(tx.accountId)).toBe(balance);
  });

  it("restores the same repayment when undoing a change of funding", () => {
    const ledger = new Ledger();
    const tx = ledger.ok({
      type: "transaction.upsert",
      id: ledger.newId(),
      body: { ...activityEditBody(read(ledger)), paidFromPotId: X.pots.voyage },
    }).transaction;
    const pending = ledger.repaysOf(tx.id)[0];
    if (!pending) throw new Error("Missing repayment");
    const saved = ledger.ok(
      command(tx, {
        kind: "edit",
        body: { ...activityEditBody(tx), paidFromPotId: null },
      }),
    );
    expect(ledger.pending(pending.id).deletedAt).not.toBeNull();
    ledger.ok(receipt(saved));
    expect(ledger.repaysOf(tx.id)).toMatchObject([
      { id: pending.id, deletedAt: null, amount: tx.amount },
    ]);
  });

  it("uses the account calendar when a date changes, keeping explicit overrides", () => {
    const ledger = new Ledger();
    const calendar = ledgerCalendar(ledger.state);
    const tx = read(ledger);
    const natural = activityEditBody({ ...tx, countsFor: DEC }, calendar);
    const explicit = activityEditBody({ ...tx, countsFor: NOV }, calendar);
    expect(natural.countsFor).toBeNull();
    expect(explicit.countsFor).toBe(NOV);
    expect(
      activityEditPreview(ledger.state, ledger.today, tx, {
        ...natural,
        date: "2026-12-04" as Transaction["date"],
      })?.month,
    ).toBe(NOV);
  });

  it("protects the balance of a pot when a repayment has been confirmed since saving", () => {
    const ledger = new Ledger();
    const tx = read(ledger);
    const saved = ledger.ok(
      command(tx, {
        kind: "edit",
        body: { ...activityEditBody(tx), paidFromPotId: X.pots.voyage },
      }),
    );
    const pending = ledger.repaysOf(tx.id)[0];
    if (!pending) throw new Error("Missing repayment");
    ledger.ok({
      type: "transfer.done",
      id: pending.id,
      body: { date: ledger.today },
    });
    expect(ledger.refused(receipt(saved)).error).toBe("conflict");
    expect(
      ledger.refused(
        command(saved.transaction, {
          kind: "split",
          lineId: lines.courses,
          amount: 200,
        }),
      ).error,
    ).toBe("invalid");
    expect(read(ledger).paidFromPotId).toBe(X.pots.voyage);
  });

  it("previews the actual Home figure and selected line without writing and undoes the saved edit", () => {
    const ledger = new Ledger();
    const tx = read(ledger);
    const original = ledger.summary().figures.forecast;
    const body = { ...activityEditBody(tx), lineId: lines.coiffeur };
    const preview = activityEditPreview(ledger.state, ledger.today, tx, body);
    expect(preview).toEqual({
      previous: original,
      forecast: original + 740,
      month: DEC,
      line: { remaining: 1760, planned: 2500 },
    });
    expect(read(ledger)).toEqual(tx);
    const saved = ledger.ok(command(tx, { kind: "edit", body }));
    expect(ledger.summary().figures.forecast).toBe(preview?.forecast);
    ledger.ok(receipt(saved));
    expect(ledger.summary().figures.forecast).toBe(original);
    // Upsert resolves the legacy null countsFor on the row's own calendar.
    expect(activityEditBody(read(ledger))).toEqual({
      ...activityEditBody(tx),
      countsFor: DEC,
    });
  });

  it("can correct a purchase into a refund, but does not convert transfers or balance adjustments", () => {
    const ledger = new Ledger();
    const tx = read(ledger);
    const saved = ledger.ok(
      command(tx, {
        kind: "edit",
        body: { ...activityEditBody(tx), type: "refund" },
      }),
    );
    expect(saved.transaction.type).toBe("refund");
    ledger.ok(receipt(saved));
    expect(read(ledger).type).toBe("expense");
    const transfer = read(ledger, transactions.virementResteNovembre);
    ledger.refused(
      command(transfer, { kind: "edit", body: activityEditBody(tx) }),
    );
    ledger.refused(
      command(tx, {
        kind: "edit",
        body: { ...activityEditBody(tx), type: "adjustment" },
      }),
    );
  });

  it("treats a line deleted before the editor opened as hors plan and refuses a disappeared target", () => {
    const ledger = new Ledger();
    const old = read(ledger, transactions.sortiesResto);
    ledger.drop("line", lines.sorties);
    const tx = { ...old, lineId: null };
    const body = { ...activityEditBody(tx), lineId: lines.coiffeur };
    expect(
      activityEditPreview(ledger.state, ledger.today, tx, body),
    ).not.toBeNull();
    ledger.drop("line", lines.coiffeur);
    expect(ledger.refused(command(tx, { kind: "edit", body })).error).toBe(
      "conflict",
    );
  });

  it("retains a legacy purchase description as the split title and clears one-off tags on repeat", () => {
    const ledger = new Ledger();
    const tx = read(ledger, transactions.sortiesResto);
    const saved = ledger.ok(
      command(tx, { kind: "split", lineId: lines.courses, amount: 500 }),
    );
    expect(saved.transaction.name ?? saved.transaction.description).toBe(
      "Resto",
    );
    expect(saved.transaction.tags).toEqual(tx.tags);
    const again = ledger.ok(command(saved.transaction, { kind: "repeat" }));
    expect(again.transaction.tags).toEqual([]);
  });

  it("reflects closed-month corrections in today's forecast and shows a signed overrun", () => {
    const ledger = new Ledger();
    const tx = read(ledger);
    const extra = {
      ...activityEditBody(tx),
      lineId: lines.coiffeur,
      amount: 3001,
    };
    expect(
      activityEditPreview(ledger.state, ledger.today, tx, extra)?.line
        ?.remaining,
    ).toBe(-501);
    const body = { ...activityEditBody(tx), countsFor: NOV, amount: 1100 };
    const preview = activityEditPreview(ledger.state, ledger.today, tx, body);
    expect(preview?.month).toBe(NOV);
    const saved = ledger.ok(command(tx, { kind: "edit", body }));
    expect(ledger.summary().figures.forecast).toBe(preview?.forecast);
    expect(ledger.logOf([NOV]).length).toBeGreaterThan(0);
    ledger.ok(receipt(saved));
    expect(ledger.summary().figures.forecast).toBe(preview?.previous);
  });

  it("refuses an edit after another tab deletes the row and a stale undo after another change", () => {
    const ledger = new Ledger();
    const tx = read(ledger);
    const edit = command(tx, {
      kind: "edit",
      body: { ...activityEditBody(tx), name: "Test" },
    });
    const saved = ledger.ok(edit);
    ledger.edit("transaction", tx.id, { name: "Autre" });
    expect(ledger.refused(receipt(saved)).error).toBe("conflict");
    ledger.ok({ type: "transaction.delete", id: tx.id });
    expect(ledger.refused(edit).error).toBe("conflict");
    expect(read(ledger).deletedAt).not.toBeNull();
  });

  it("repeats today as a distinct manual transaction, without copying month overrides", () => {
    const ledger = new Ledger();
    const tx = read(ledger);
    ledger.edit("transaction", tx.id, { countsFor: NOV });
    const saved = ledger.ok(command(read(ledger), { kind: "repeat" }));
    expect(saved.transaction).toMatchObject({
      name: tx.name,
      amount: tx.amount,
      date: ledger.today,
      countsFor: DEC,
      source: "manual",
      occurrenceMonth: null,
    });
    expect(saved.transaction.id).not.toBe(tx.id);
    ledger.ok(receipt(saved));
    expect(read(ledger, saved.transaction.id).deletedAt).not.toBeNull();
    expect(read(ledger).countsFor).toBe(NOV);
  });

  it("splits exactly once, in integer cents, preserving account, month, description and tags", () => {
    const ledger = new Ledger();
    const tx = ledger.ok({
      type: "transaction.upsert",
      id: ledger.newId(),
      body: {
        ...activityEditBody(read(ledger)),
        tags: ["Léa"],
        description: "Test",
        countsFor: NOV,
      },
    }).transaction;
    const start = ledger.accountBalance(tx.accountId);
    const split = command(tx, {
      kind: "split",
      lineId: lines.coiffeur,
      amount: 739,
    });
    const saved = ledger.ok(split);
    expect(read(ledger, tx.id).amount).toBe(1);
    expect(saved.transaction).toMatchObject({
      amount: 739,
      tags: tx.tags,
      description: tx.description,
      name: tx.name,
      lineId: lines.coiffeur,
      date: tx.date,
      countsFor: NOV,
      accountId: accounts.compteCourant,
    });
    expect(ledger.accountBalance(tx.accountId)).toBe(start);
    expect(ledger.refused(split).error).toBe("conflict");
    ledger.ok(receipt(saved));
    expect(read(ledger, tx.id).amount).toBe(740);
    expect(read(ledger, saved.transaction.id).deletedAt).not.toBeNull();
    expect(ledger.accountBalance(tx.accountId)).toBe(start);
  });

  it.each([0, -1, 0.5, 740, 1000])("refuses to split off %i", (amount) => {
    const ledger = new Ledger();
    ledger.refused(
      command(read(ledger), { kind: "split", lineId: lines.courses, amount }),
    );
    expect(read(ledger).amount).toBe(740);
  });

  it("does not split into the same, missing, archived or non-spending line", () => {
    const ledger = new Ledger();
    ledger.edit("line", lines.coiffeur, { archivedAt: ledger.ctx().now });
    for (const lineId of [null, ledger.newId(), lines.coiffeur, lines.loyer]) {
      ledger.refused(
        command(read(ledger), { kind: "split", lineId, amount: 300 }),
      );
    }
    expect(read(ledger).amount).toBe(740);
  });

  it("checks both halves before undo and never partially deletes a split", () => {
    const ledger = new Ledger();
    const tx = read(ledger);
    const saved = ledger.ok(
      command(tx, { kind: "split", amount: 220, lineId: lines.courses }),
    );
    ledger.edit("transaction", tx.id, { name: "Nouveau" });
    expect(ledger.refused(receipt(saved)).error).toBe("conflict");
    expect(read(ledger, saved.transaction.id).deletedAt).toBeNull();
  });

  it("converges on one pair for two offline splits of the same original revision", () => {
    const a = new Ledger();
    const b = a.fork(DEVICE_B);
    const tx = read(a);
    const first = a.ok(
      command(tx, { kind: "split", amount: 220, lineId: lines.courses }),
    );
    const second = b.ok(
      command(tx, { kind: "split", amount: 111, lineId: lines.coiffeur }),
    );
    expect(first.transaction.id).toBe(second.transaction.id);
    Ledger.sync(a, b);
    for (const device of [a, b])
      expect(
        read(device).amount + read(device, first.transaction.id).amount,
      ).toBe(tx.amount);
  });

  it("keeps a pot's total coverage when splitting and restores it on undo", () => {
    const ledger = new Ledger();
    const pot = X.pots.voyage;
    const tx = ledger.ok({
      type: "transaction.upsert",
      id: ledger.newId(),
      body: { ...activityEditBody(read(ledger)), paidFromPotId: pot },
    }).transaction;
    const before = ledger.potBalance(pot);
    const saved = ledger.ok(
      command(tx, { kind: "split", amount: 220, lineId: lines.courses }),
    );
    expect(ledger.potBalance(pot)).toEqual(before);
    ledger.ok(receipt(saved));
    expect(ledger.potBalance(pot)).toEqual(before);
    expect(read(ledger, tx.id).amount).toBe(tx.amount);
  });
});
