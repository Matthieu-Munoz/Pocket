// Exercise the command boundary with a small independent state model. A
// failure reports both the seed and the minimal failing prefix after shrinking.
import * as fc from "fast-check";
import { expect, it } from "vitest";
import { exampleIds as X } from "../fixtures/example-world";
import type { LocalRecord } from "../local/types";
import { DEVICE_B, Ledger, worldRecords } from "./ledger.testkit";

const actions = [
  "confirm",
  "undo",
  "ignore",
  "restore",
  "resize",
  "oversize",
] as const;
const id = X.pendingTransfers.voyageBilletsDeTrain;
const account = X.accounts.compteCourant;

it("repayment retries, refusal, delete and undo conserve cents across a restart", () => {
  const world = worldRecords();
  fc.assert(
    fc.property(
      fc.array(
        fc.tuple(
          fc.constantFrom(...actions),
          fc.integer({ min: 1, max: 18000 }),
        ),
        { minLength: 18, maxLength: 32 },
      ),
      (steps) => {
        const l = new Ledger(world);
        const before = l.accountBalance(account);
        let mode: "open" | "ignored" | "done" = "open";
        let amount = 18000;
        const transactionId = l.newId();
        for (const [event, cents] of steps) {
          const was = mode;
          const command = () => {
            switch (event) {
              case "confirm":
                return l.run({
                  type: "transfer.done",
                  id,
                  body: { date: l.today, transactionId },
                });
              case "undo":
                return l.run({ type: "transaction.delete", id: transactionId });
              case "ignore":
                return l.run({ type: "transfer.delete", id });
              case "restore":
                return l.run({ type: "transfer.restore", id });
              case "resize":
              case "oversize":
                return l.run({
                  type: "transfer.update",
                  id,
                  body: {
                    amount: event === "oversize" ? 18000 + cents : cents,
                  },
                });
            }
          };
          const seen = !!l.tx(transactionId);
          const refused =
            event === "confirm"
              ? was === "ignored"
              : event === "undo"
                ? !seen
                : event === "ignore"
                  ? was === "done"
                  : event === "oversize" ||
                    (event === "resize" && was !== "open");
          const result = command();
          expect("error" in result).toBe(refused);
          if (!refused) {
            if (event === "confirm") mode = "done";
            if (event === "ignore") mode = "ignored";
            if (event === "restore" && was === "ignored") mode = "open";
            if (event === "undo" && was === "done") mode = "open";
            if (event === "resize") amount = cents;
            expect(command()).toMatchObject({ writes: [] });
          }
          const row = l.pending(id);
          expect(row.doneAt !== null).toBe(mode === "done");
          expect(row.deletedAt !== null).toBe(mode === "ignored");
          expect(row.amount).toBe(amount);
          expect(l.accountBalance(account)).toBe(
            before + (mode === "done" ? amount : 0),
          );
          expect(l.potBalance(X.pots.voyage)).toEqual({
            balance: 180000 - (mode === "done" ? amount : 0),
            owedBack: mode === "open" ? amount : 0,
          });
        }
        const restart = new Ledger([...l.records.values()]);
        expect(restart.accountBalance(account)).toBe(l.accountBalance(account));
        expect(restart.pending(id)).toEqual(l.pending(id));
      },
    ),
    { seed: 17122026, numRuns: 64 },
  );
}, 30000);

it("distinct offline purchases converge through shuffled duplicate delivery", () => {
  const world = worldRecords();
  fc.assert(
    fc.property(
      fc.array(fc.integer({ min: 1, max: 100000 }), {
        minLength: 8,
        maxLength: 32,
      }),
      (amounts) => {
        const a = new Ledger(world);
        const b = a.fork(DEVICE_B);
        const before = a.accountBalance(account);
        const shuffled: LocalRecord[] = [];
        for (const [i, amount] of amounts.entries()) {
          const l = i % 2 ? a : b;
          const tx = l.newId();
          l.ok({
            type: "transaction.upsert",
            id: tx,
            body: {
              type: "expense",
              amount,
              accountId: account,
              date: l.today,
            },
          });
          const row = l.state.record("transaction", tx);
          if (!row) throw new Error("Missing purchase");
          shuffled.splice((i * 7) % (shuffled.length + 1), 0, row);
        }
        a.receive(shuffled);
        b.receive([...shuffled, ...shuffled].reverse());
        const expected = before - amounts.reduce((sum, n) => sum + n, 0);
        expect(a.accountBalance(account)).toBe(expected);
        expect(b.accountBalance(account)).toBe(expected);
        expect(a.summary()).toEqual(b.summary());
      },
    ),
    { seed: 71122026, numRuns: 64 },
  );
}, 30000);

it("two offline confirmations of one pending repayment settle it once, including after undo", () => {
  const a = new Ledger(worldRecords());
  const b = a.fork(DEVICE_B);
  const initial = a.accountBalance(account);
  const used = new Set<string>();
  for (let pass = 0; pass < 2; pass++) {
    for (const device of [a, b]) {
      device.ok({ type: "transfer.done", id, body: { date: device.today } });
    }
    Ledger.sync(a, b);
    for (const device of [a, b]) {
      expect(device.accountBalance(account)).toBe(initial + 18000);
      expect(device.potBalance(X.pots.voyage)).toEqual({
        balance: 162000,
        owedBack: 0,
      });
    }
    const tx = a.pending(id).transferTransactionId;
    if (!tx) throw new Error("Missing repayment");
    expect(used.has(tx)).toBe(false);
    used.add(tx);
    a.ok({ type: "transaction.delete", id: tx });
    Ledger.sync(a, b);
    expect(b.accountBalance(account)).toBe(initial);
  }
});
