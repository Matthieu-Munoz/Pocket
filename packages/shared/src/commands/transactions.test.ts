// Transactions as commands (Task L1): the service's tests
// (`transactions.test.ts`, `tags.test.ts`'s writes, `create-once.test.ts`'s
// rule for a transaction, `pot-payments.test.ts`), run against the state in
// memory. Same cases, figures and French errors; the cases that tested locks
// and savepoints are gone (one serial command queue per device), replaced by
// their local-first counterparts: two devices making the same tag, a line
// deleted on another device.
import { beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  VALIDATION_MESSAGES,
} from "../api/errors";
import type { Id, IsoDate } from "../domain/primitives";
import type { transactionUpsertSchema } from "../domain/transactions";
import { exampleIds as X } from "../fixtures/example-world";
import { idFor } from "../local/ids";
import type { LocalRecord } from "../local/types";
import { accountsBundle } from "../views/accounts";
import { homeBundle } from "../views/home";
import { DEC, DEVICE_B, Ledger, NOT_FOUND, NOV } from "./ledger.testkit";
import { ledgerRefuse, ledgerWithWrites, lineGoneNotes } from "./transactions";

const A = X.accounts;
const L = X.lines;
const P = X.pots;
const T = X.transactions;
const PT = X.pendingTransfers;
const today = "2026-12-10" as IsoDate;

type Body = Partial<z.input<typeof transactionUpsertSchema>>;

let ledger: Ledger;
beforeEach(() => {
  ledger = new Ledger();
});

const body = (fields: Body = {}): z.input<typeof transactionUpsertSchema> => ({
  type: "expense",
  amount: 1290,
  date: "2026-12-10",
  accountId: A.compteCourant,
  lineId: L.animaux,
  description: "Croquettes",
  ...fields,
});

const upsert = (id: Id, fields: Body = {}) =>
  ledger.run({ type: "transaction.upsert", id, body: body(fields) });
const put = (id: Id, fields: Body = {}) =>
  ledger.ok({ type: "transaction.upsert", id, body: body(fields) });
const del = (id: Id) => ledger.ok({ type: "transaction.delete", id });
const restore = (id: Id) => ledger.ok({ type: "transaction.restore", id });
const refusedPut = (id: Id, fields: Body = {}) =>
  ledger.refused({ type: "transaction.upsert", id, body: body(fields) });

const tagNames = () =>
  ledger.state
    .all("tag")
    .map((t) => t.name)
    .sort();

it("the fixture: décembre's left to spend is the golden 785,65 €", () => {
  expect(ledger.summary(DEC).figures.leftToSpend).toBe(78565);
});

describe("transaction.upsert: creating", () => {
  it("creates a manual row with the server's fields, then answers the same row for the same upsert, writing nothing", () => {
    const id = ledger.newId();
    const first = upsert(id);
    if ("error" in first) throw new Error(first.message);
    expect(first.result.notes).toEqual([]);
    expect(first.result.transaction).toMatchObject({
      id,
      type: "expense",
      amount: 1290,
      date: "2026-12-10",
      countsFor: "2026-12",
      accountId: A.compteCourant,
      lineId: L.animaux,
      description: "Croquettes",
      tags: [],
      source: "manual",
      beforePocket: false,
      occurrenceMonth: null,
      deletedAt: null,
      clientOpId: null,
    });

    const second = upsert(id);
    if ("error" in second) throw new Error(second.message);
    expect(second.writes).toEqual([]);
    expect(second.result).toEqual(first.result);
    expect(ledger.transactions().filter((t) => t.id === id)).toHaveLength(1);
  });

  it("stores the client's operation id from the body", () => {
    const opId = ledger.newId();
    expect(
      put(ledger.newId(), { clientOpId: opId }).transaction.clientOpId,
    ).toBe(opId);
  });

  it("refuses a date after today, accepts today", () => {
    expect(refusedPut(ledger.newId(), { date: "2026-12-11" })).toEqual({
      error: "invalid",
      message: VALIDATION_MESSAGES.futureDate,
    });
    expect(put(ledger.newId(), { date: today }).transaction.date).toBe(today);
  });

  it("answers not_found for an unknown account, destination or pot", () => {
    for (const fields of [
      { accountId: ledger.newId() },
      { type: "transfer" as const, lineId: null, toAccountId: ledger.newId() },
      { paidFromPotId: ledger.newId() },
    ]) {
      expect(refusedPut(ledger.newId(), fields)).toEqual({
        error: "not_found",
        message: NOT_FOUND,
      });
    }
  });

  it("a pot outside its account is invalid", () => {
    expect(
      refusedPut(ledger.newId(), {
        type: "transfer",
        lineId: null,
        accountId: A.compteCourant,
        potId: P.voyage,
        toAccountId: A.especes,
      }),
    ).toEqual({ error: "invalid", message: ERROR_MESSAGES.invalid });
  });

  it("a body that fails its schema is invalid with the first issue's French message", () => {
    expect(refusedPut(ledger.newId(), { amount: 0 })).toEqual({
      error: "invalid",
      message: "Le montant doit être supérieur à 0",
    });
  });
});

describe("transaction.upsert: counts for", () => {
  it("stores the month it counts for, resolved", () => {
    expect(
      put(ledger.newId(), { date: "2026-12-04" }).transaction.countsFor,
    ).toBe(NOV);
    const salary = put(ledger.newId(), {
      type: "income",
      amount: 240_000,
      date: "2026-12-04",
      lineId: L.salaire,
      countsFor: DEC,
    });
    expect(salary.transaction.countsFor).toBe(DEC);
  });

  it("keeps a manual choice of the date's own month through an edit", () => {
    const id = ledger.newId();
    put(id, { date: "2026-12-04", countsFor: NOV });
    const edited = put(id, {
      date: "2026-12-04",
      countsFor: NOV,
      description: "Croquettes chat",
    });
    expect(edited.transaction.countsFor).toBe(NOV);
    expect(edited.transaction.description).toBe("Croquettes chat");
  });
});

describe("transaction.upsert: lines", () => {
  it("saves hors plan with note lineGone when its line isn't there", () => {
    const id = ledger.newId();
    const out = upsert(id, { lineId: ledger.newId() });
    if ("error" in out) throw new Error(out.message);
    expect(out.result.transaction.lineId).toBeNull();
    expect(out.result.notes).toEqual(["lineGone"]);
    expect(out.notes).toEqual([{ code: "lineGone", transactionId: id }]);
  });

  it("an archived payer can keep a saved row but cannot take a new charge", () => {
    const id = ledger.newId();
    const saved = put(id);
    ledger.ok({ type: "account.archive", id: A.compteCourant });
    expect(refusedPut(ledger.newId()).error).toBe("invalid");
    expect(put(id)).toEqual(saved);
    del(id);
    restore(id);
    expect(ledger.tx(id)?.deletedAt).toBeNull();
  });

  it("an archived backing account excludes a new pot payment", () => {
    ledger.ok({ type: "account.archive", id: A.livretA });
    expect(refusedPut(ledger.newId(), { paidFromPotId: P.voyage }).error).toBe(
      "invalid",
    );
  });

  it("accepts an archived line", () => {
    ledger.edit("line", L.animaux, { archivedAt: "2026-12-09T10:00:00.000Z" });
    const { transaction, notes } = put(ledger.newId());
    expect(transaction.lineId).toBe(L.animaux);
    expect(notes).toEqual([]);
  });

  it("a line deleted on another device: the merge's lineGone note, and the row reads hors plan", () => {
    const id = ledger.newId();
    put(id, { lineId: L.animaux, name: "Pharmacie", emoji: "💊" });
    const other = ledger.fork(DEVICE_B);
    other.apply(
      [{ kind: "line", id: L.animaux, data: null }],
      "2026-12-10T19:00:00.000Z",
    );
    const tombstone = other.records.get(`line:${L.animaux}`) as LocalRecord;
    ledger.receive([tombstone]);

    // Every live row on Animaux: the seed's Croquettes, novembre's, and this one.
    const onAnimaux = ledger.state
      .all("transaction")
      .filter((t) => t.lineId === L.animaux)
      .map((t) => ({ code: "lineGone", transactionId: t.id }));
    expect(onAnimaux).toContainEqual({ code: "lineGone", transactionId: id });
    expect(lineGoneNotes(ledger.state, [tombstone])).toEqual(onAnimaux);
    // Read tolerantly: the row keeps its line id, the engine reads it as none.
    expect(ledger.tx(id)).toMatchObject({
      lineId: L.animaux,
      name: "Pharmacie",
      emoji: "💊",
    });
    expect(ledger.transactions().find((t) => t.id === id)?.lineId).toBeNull();
    // A live line coming in says nothing.
    expect(
      lineGoneNotes(ledger.state, [
        ledger.records.get(`line:${L.courses}`) as LocalRecord,
      ]),
    ).toEqual([]);
  });
});

describe("transaction.upsert: tags", () => {
  it("folds tags into the row as tag ids, created once, case-insensitively, keeping the first spelling", () => {
    const id = ledger.newId();
    const first = put(id, { tags: ["Bretagne", "bretagne", "Vacances"] });
    expect(first.transaction.tags).toEqual(["Bretagne", "Vacances"]);
    expect(ledger.state.get("transaction", id)?.tags).toEqual([
      idFor("tag", ["Bretagne"]),
      idFor("tag", ["Vacances"]),
    ]);
    const second = put(ledger.newId(), {
      tags: ["VACANCES", "anniversaire léa"],
    });
    expect(second.transaction.tags).toEqual(["Anniversaire Léa", "Vacances"]);
    expect(tagNames()).toEqual(["Anniversaire Léa", "Bretagne", "Vacances"]);
    // The seed's tag keeps its own id.
    expect(ledger.state.get("tag", X.tags.anniversaireLea)?.name).toBe(
      "Anniversaire Léa",
    );
  });

  it("an edit replaces the tags", () => {
    const id = ledger.newId();
    put(id, { tags: ["Bretagne", "Vacances"] });
    const edited = put(id, { tags: ["Vacances", "Noël"] });
    expect(edited.transaction.tags).toEqual(["Noël", "Vacances"]);
    expect(ledger.tx(id)?.tags).toEqual(["Noël", "Vacances"]);
  });

  it("two devices creating the same new tag offline make one record", () => {
    const phone = ledger.fork(DEVICE_B);
    put(ledger.newId(), { tags: ["Courses"] });
    phone.ok({
      type: "transaction.upsert",
      id: phone.newId(),
      body: body({ tags: ["courses"] }),
    });
    Ledger.sync(ledger, phone);
    const tags = ledger.state
      .all("tag")
      .filter((t) => t.name.toLowerCase() === "courses");
    expect(tags.map((t) => t.id)).toEqual([idFor("tag", ["Courses"])]);
    expect(phone.state.all("tag")).toEqual(ledger.state.all("tag"));
  });
});

describe("transaction.upsert: editing", () => {
  it("keeps source, before-Pocket and occurrence month on an automatic row", () => {
    const loyer = ledger.tx(T.loyer);
    if (!loyer) throw new Error("Loyer missing");
    const { transaction } = put(T.loyer, {
      amount: 79_000,
      date: loyer.date,
      lineId: L.loyer,
      description: null,
    });
    expect(transaction).toMatchObject({
      amount: 79_000,
      source: "automatic",
      beforePocket: false,
      occurrenceMonth: DEC,
      createdAt: loyer.createdAt,
    });
  });

  it("an upsert on a soft-deleted row restores it with the edit", () => {
    const id = ledger.newId();
    put(id);
    del(id);
    const { transaction } = put(id, { amount: 1490 });
    expect(transaction.deletedAt).toBeNull();
    expect(transaction.amount).toBe(1490);
  });
});

describe("transaction.delete and transaction.restore", () => {
  it("delete is soft and repeatable; restore gives back the identical row, tags included", () => {
    const id = ledger.newId();
    const created = put(id, { tags: ["Vacances"] });

    const deleted = del(id);
    expect(deleted.transaction.deletedAt).not.toBeNull();
    expect(deleted.transaction.tags).toEqual(["Vacances"]);
    // A tombstone that keeps its row, its deletedAt the record's.
    const record = ledger.state.record("transaction", id);
    expect(record?.deletedAt).toBe(deleted.transaction.deletedAt);
    expect(record?.data?.deletedAt).toBe(deleted.transaction.deletedAt);
    const again = ledger.run({ type: "transaction.delete", id });
    if ("error" in again) throw new Error(again.message);
    expect(again.writes).toEqual([]);
    expect(again.result.transaction.deletedAt).toBe(
      deleted.transaction.deletedAt,
    );

    const restored = restore(id);
    const { updatedAt: _a, ...before } = created.transaction;
    const { updatedAt: _b, ...after } = restored.transaction;
    expect(after).toEqual(before);
    expect(restored.notes).toEqual([]);
  });

  it("a delete then a restore keep the row's clientOpId: the row comes back identical", () => {
    const id = ledger.newId();
    const opId = ledger.newId();
    const synced = put(id, { tags: ["Vacances"], clientOpId: opId });
    expect(del(id).transaction.clientOpId).toBe(opId);
    const { updatedAt: _a, ...before } = synced.transaction;
    const { updatedAt: _b, ...after } = restore(id).transaction;
    expect(after).toEqual(before);
  });

  it("answers not_found for an unknown id", () => {
    for (const type of ["transaction.delete", "transaction.restore"] as const) {
      expect(ledger.refused({ type, id: ledger.newId() })).toEqual({
        error: "not_found",
        message: NOT_FOUND,
      });
    }
  });

  it("refuses everything before setup's start day: setupNotStarted", () => {
    for (const rule of ledger.state.all("monthStartRule")) {
      ledger.drop("monthStartRule", rule.id);
    }
    expect(
      ledger.refused({ type: "transaction.delete", id: T.croquettes }),
    ).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.setupNotStarted,
    });
    expect(refusedPut(ledger.newId())).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.setupNotStarted,
    });
  });
});

describe("automatic entries: one live per line and occurrence", () => {
  /** Two automatic entries for Électricité in décembre, the first soft-deleted. */
  function automaticPair(): { deleted: Id; live: Id } {
    const deleted = ledger.newId();
    const live = ledger.newId();
    const entry = (id: Id, deletedAt: string | null) => ({
      id,
      createdAt: "2026-12-05T08:00:00.000Z",
      updatedAt: "2026-12-05T08:00:00.000Z",
      type: "expense",
      amount: 6800,
      date: "2026-12-05",
      countsFor: DEC,
      accountId: A.compteCourant,
      potId: null,
      toAccountId: null,
      toPotId: null,
      lineId: L.electricite,
      description: null,
      paidFromPotId: null,
      tags: [],
      beforePocket: false,
      source: "automatic",
      occurrenceMonth: DEC,
      deletedAt,
      clientOpId: null,
    });
    ledger.apply(
      [
        {
          kind: "transaction",
          id: deleted,
          data: entry(deleted, "2026-12-06T08:00:00.000Z") as never,
          deletedAt: "2026-12-06T08:00:00.000Z",
        },
        { kind: "transaction", id: live, data: entry(live, null) as never },
      ],
      "2026-12-06T08:00:00.000Z",
    );
    return { deleted, live };
  }

  it("restoring a deleted automatic entry while another is live is a conflict, nothing written", () => {
    const { deleted } = automaticPair();
    const before = ledger.tx(deleted);
    expect(
      ledger.refused({ type: "transaction.restore", id: deleted }),
    ).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.automaticEntryExists,
    });
    expect(ledger.tx(deleted)).toEqual(before);
  });

  it("an upsert of that deleted entry is a conflict too", () => {
    const { deleted } = automaticPair();
    expect(
      refusedPut(deleted, {
        amount: 7000,
        date: "2026-12-05",
        lineId: L.electricite,
      }),
    ).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.automaticEntryExists,
    });
  });
});

describe("note closedMonth", () => {
  it("when the month counted before or after the write is closed", () => {
    // Novembre (5 Nov → 4 Dec) is closed in the example world.
    const id = ledger.newId();
    const late = upsert(id, { date: "2026-11-20" });
    if ("error" in late) throw new Error(late.message);
    expect(late.result.notes).toEqual(["closedMonth"]);
    expect(late.notes).toEqual([{ code: "closedMonth", month: NOV }]);
    const moved = put(id, { date: "2026-12-06" });
    expect(moved.transaction.countsFor).toBe(DEC);
    expect(moved.notes).toEqual(["closedMonth"]);
    expect(put(id, { date: "2026-12-07" }).notes).toEqual([]);
    expect(del(T.horsPlanApresCloture).notes).toEqual(["closedMonth"]);
  });

  it("not when the month was reopened", () => {
    ledger.edit("monthClose", X.closes.novembre, {
      reopenedAt: "2026-12-09T10:00:00.000Z",
    });
    expect(put(ledger.newId(), { date: "2026-11-20" }).notes).toEqual([]);
  });

  it("with lineGone first", () => {
    expect(
      put(ledger.newId(), { date: "2026-11-20", lineId: ledger.newId() }).notes,
    ).toEqual(["lineGone", "closedMonth"]);
  });
});

describe("an expense's name and emoji (owner round, Task A2)", () => {
  const pharmacie = (fields: Body = {}): Body => ({
    amount: 1850,
    lineId: null,
    description: null,
    name: "Pharmacie",
    emoji: "💊",
    ...fields,
  });

  it("an upsert with a name and an emoji and no line stores both", () => {
    const id = ledger.newId();
    expect(put(id, pharmacie()).transaction).toMatchObject({
      lineId: null,
      description: null,
      name: "Pharmacie",
      emoji: "💊",
    });
    expect(ledger.state.get("transaction", id)).toMatchObject({
      name: "Pharmacie",
      emoji: "💊",
    });
  });

  it("the same upsert again changes nothing; another name or emoji updates it", () => {
    const id = ledger.newId();
    const first = put(id, pharmacie());
    const again = put(id, pharmacie());
    expect(again).toEqual(first);

    const renamed = put(id, pharmacie({ name: "Pharmacie de garde" }));
    expect(renamed.transaction).toMatchObject({
      name: "Pharmacie de garde",
      emoji: "💊",
    });
    expect(renamed.transaction.updatedAt).not.toBe(first.transaction.updatedAt);
    const otherEmoji = put(
      id,
      pharmacie({ name: "Pharmacie de garde", emoji: "🩺" }),
    );
    expect(otherEmoji.transaction.emoji).toBe("🩺");
    expect(otherEmoji.transaction.updatedAt).not.toBe(
      renamed.transaction.updatedAt,
    );
    expect(
      put(id, pharmacie({ name: null, emoji: null })).transaction,
    ).toMatchObject({ name: null, emoji: null });
  });

  it("a name only, an emoji only, a refund: each stored as given", () => {
    expect(
      put(ledger.newId(), pharmacie({ emoji: null })).transaction,
    ).toMatchObject({
      name: "Pharmacie",
      emoji: null,
    });
    expect(
      put(ledger.newId(), pharmacie({ name: null })).transaction,
    ).toMatchObject({
      name: null,
      emoji: "💊",
    });
    expect(
      put(ledger.newId(), pharmacie({ type: "refund", name: "Mutuelle" }))
        .transaction,
    ).toMatchObject({ type: "refund", name: "Mutuelle", emoji: "💊" });
  });

  it("an expense on a line and an income carry a name too (quick add)", () => {
    expect(
      put(ledger.newId(), {
        lineId: L.courses,
        description: null,
        name: "Carrefour",
        emoji: "🛒",
      }).transaction,
    ).toMatchObject({ lineId: L.courses, name: "Carrefour", emoji: "🛒" });
    expect(
      put(ledger.newId(), {
        type: "income",
        amount: 2500,
        lineId: null,
        description: null,
        name: "Vinted",
        emoji: "👕",
      }).transaction,
    ).toMatchObject({ type: "income", name: "Vinted", emoji: "👕" });
  });

  it("an upsert that omits both keys (a phone from before the round) stores null", () => {
    const id = ledger.newId();
    put(id, pharmacie());
    const { name: _n, emoji: _e, ...old } = body(pharmacie());
    const { transaction } = ledger.ok({
      type: "transaction.upsert",
      id,
      body: old,
    });
    expect(transaction).toMatchObject({ name: null, emoji: null });
  });

  it("an emoji outside the list is invalid", () => {
    expect(refusedPut(ledger.newId(), pharmacie({ emoji: "x" })).error).toBe(
      "invalid",
    );
  });
});

describe("an expense paid from a pot writes its potRepay (pot-payments)", () => {
  const expense = (fields: Body = {}): Body => ({
    amount: 25000,
    lineId: null,
    description: "Hôtel",
    paidFromPotId: P.voyage,
    ...fields,
  });
  const live = <R extends { deletedAt: string | null }>(rows: R[]) =>
    rows.filter((r) => r.deletedAt === null);
  const storedPot = (id: Id) => ledger.tx(id)?.paidFromPotId ?? null;
  /** Empties Provision (116,68 €) with a transfer out of it. */
  const emptyProvision = () =>
    put(ledger.newId(), {
      type: "transfer",
      amount: 11668,
      accountId: A.livretA,
      potId: P.provision,
      toAccountId: A.compteCourant,
      lineId: null,
      description: null,
    });

  it("25 000 from Voyage (available 162 000) on Compte courant: one repay of 25 000 with the given id", () => {
    const id = ledger.newId();
    const pendingTransferId = ledger.newId();
    expect(
      put(id, expense({ pendingTransferId })).transaction.paidFromPotId,
    ).toBe(P.voyage);
    const repays = ledger.repaysOf(id);
    expect(repays).toHaveLength(1);
    expect(repays[0]).toMatchObject({
      id: pendingTransferId,
      kind: "potRepay",
      fromAccountId: A.livretA,
      fromPotId: P.voyage,
      toAccountId: A.compteCourant,
      toPotId: null,
      amount: 25000,
      sourceTransactionId: id,
      sourceMonth: DEC,
      doneAt: null,
      transferTransactionId: null,
      deletedAt: null,
    });
  });

  it("the repay's sourceMonth is the expense's counted month", () => {
    const id = ledger.newId();
    put(id, expense({ date: "2026-12-03" }));
    expect(ledger.repaysOf(id)[0]?.sourceMonth).toBe(NOV);
  });

  it("15 000 from Provision (116,68 €) repays 11 668: the pot covers what it has", () => {
    const id = ledger.newId();
    put(id, expense({ amount: 15000, paidFromPotId: P.provision }));
    expect(ledger.repaysOf(id).map((r) => r.amount)).toEqual([11668]);
    expect(storedPot(id)).toBe(P.provision);
  });

  it("from a pot emptied first: no repay, and the expense isn't pot-paid", () => {
    emptyProvision();
    const id = ledger.newId();
    const res = put(id, expense({ amount: 5000, paidFromPotId: P.provision }));
    expect(res.transaction.paidFromPotId).toBeNull();
    expect(ledger.repaysOf(id)).toEqual([]);
  });

  it("the same upsert twice gives one repay, with or without its pendingTransferId", () => {
    const id = ledger.newId();
    const pendingTransferId = ledger.newId();
    put(id, expense({ pendingTransferId }));
    expect(
      put(id, expense({ pendingTransferId })).transaction.paidFromPotId,
    ).toBe(P.voyage);
    expect(ledger.repaysOf(id).map((r) => [r.id, r.amount])).toEqual([
      [pendingTransferId, 25000],
    ]);
    const other = ledger.newId();
    put(other, expense());
    put(other, expense());
    expect(ledger.repaysOf(other)).toHaveLength(1);
  });

  it("editing the amount re-checks: the repay follows, capped at available + its own", () => {
    const id = ledger.newId();
    put(id, expense({ amount: 5000, paidFromPotId: P.provision }));
    expect(ledger.repaysOf(id).map((r) => r.amount)).toEqual([5000]);
    put(id, expense({ amount: 15000, paidFromPotId: P.provision }));
    expect(ledger.repaysOf(id).map((r) => r.amount)).toEqual([11668]);
    const big = ledger.newId();
    put(big, expense({ amount: 100000 }));
    put(big, expense({ amount: 170000 }));
    expect(ledger.repaysOf(big).map((r) => r.amount)).toEqual([162000]);
    put(big, expense({ amount: 20000 }));
    expect(ledger.repaysOf(big).map((r) => r.amount)).toEqual([20000]);
  });

  it("editing the seed's Billets de train (description) keeps its repay as it is", () => {
    put(
      T.billetsDeTrain,
      expense({
        amount: 18000,
        date: "2026-12-01",
        description: "Billets de train aller-retour",
      }),
    );
    expect(ledger.repaysOf(T.billetsDeTrain)).toEqual([
      expect.objectContaining({
        id: PT.voyageBilletsDeTrain,
        amount: 18000,
        sourceMonth: NOV,
        deletedAt: null,
      }),
    ]);
  });

  it("switching pots moves the repay (same row, new pot and amount); another account moves its destination", () => {
    const id = ledger.newId();
    const pendingTransferId = ledger.newId();
    put(id, expense({ pendingTransferId }));
    put(id, expense({ paidFromPotId: P.provision }));
    expect(ledger.repaysOf(id)).toEqual([
      expect.objectContaining({
        id: pendingTransferId,
        fromPotId: P.provision,
        fromAccountId: A.livretA,
        amount: 11668,
        deletedAt: null,
      }),
    ]);
    put(id, expense({ paidFromPotId: P.provision, accountId: A.especes }));
    expect(ledger.repaysOf(id)[0]?.toAccountId).toBe(A.especes);
  });

  it("clearing the pot soft-deletes the repay; choosing it again gives a live one", () => {
    const id = ledger.newId();
    put(id, expense());
    expect(
      put(id, expense({ paidFromPotId: null })).transaction.paidFromPotId,
    ).toBeNull();
    const repays = ledger.repaysOf(id);
    expect(repays).toHaveLength(1);
    expect(repays[0]?.deletedAt).not.toBeNull();
    put(id, expense());
    expect(live(ledger.repaysOf(id))).toHaveLength(1);
  });

  it("a pot in another account is fine; an archived pot is invalid", () => {
    expect(put(ledger.newId(), expense()).transaction.paidFromPotId).toBe(
      P.voyage,
    );
    ledger.edit("pot", P.epargneGenerale, {
      archivedAt: "2026-12-10T10:00:00.000Z",
    });
    expect(
      refusedPut(ledger.newId(), expense({ paidFromPotId: P.epargneGenerale })),
    ).toEqual({ error: "invalid", message: ERROR_MESSAGES.invalid });
  });

  it("only an expense can be paid from a pot: a refund with paidFromPotId is invalid", () => {
    expect(refusedPut(ledger.newId(), expense({ type: "refund" })).error).toBe(
      "invalid",
    );
  });

  it("two pot payments on Provision in turn never cover more than it has", () => {
    const a = ledger.newId();
    const b = ledger.newId();
    put(a, expense({ amount: 10000, paidFromPotId: P.provision }));
    put(b, expense({ amount: 10000, paidFromPotId: P.provision }));
    expect(
      [...ledger.repaysOf(a), ...ledger.repaysOf(b)].map((r) => r.amount),
    ).toEqual([10000, 1668]);
  });

  it("delete: its undone repay is deleted with the same deletedAt; restore: back, same id", () => {
    const id = ledger.newId();
    const pendingTransferId = ledger.newId();
    put(id, expense({ pendingTransferId }));
    const deleted = del(id);
    expect(ledger.repaysOf(id)[0]?.deletedAt).toBe(
      deleted.transaction.deletedAt,
    );
    expect(restore(id).transaction.paidFromPotId).toBe(P.voyage);
    expect(ledger.repaysOf(id)).toEqual([
      expect.objectContaining({
        id: pendingTransferId,
        amount: 25000,
        deletedAt: null,
      }),
    ]);
  });

  it("a repay deleted on its own before the expense stays deleted when the expense comes back", () => {
    const id = ledger.newId();
    put(id, expense());
    put(id, expense({ paidFromPotId: null }));
    del(id);
    restore(id);
    expect(live(ledger.repaysOf(id))).toEqual([]);
  });

  it("restoring re-checks the repay against what the pot has now; nothing left: not pot-paid", () => {
    const first = ledger.newId();
    put(first, expense({ amount: 11668, paidFromPotId: P.provision }));
    del(first);
    put(ledger.newId(), expense({ amount: 10000, paidFromPotId: P.provision }));
    restore(first);
    expect(live(ledger.repaysOf(first)).map((r) => r.amount)).toEqual([1668]);

    ledger = new Ledger();
    const second = ledger.newId();
    put(second, expense({ amount: 5000, paidFromPotId: P.provision }));
    del(second);
    emptyProvision();
    expect(restore(second).transaction.paidFromPotId).toBeNull();
    expect(live(ledger.repaysOf(second))).toEqual([]);
  });

  it("an upsert on the deleted expense (a replay) brings back the same repay", () => {
    const id = ledger.newId();
    const pendingTransferId = ledger.newId();
    put(id, expense({ pendingTransferId }));
    del(id);
    put(id, expense({ pendingTransferId }));
    expect(ledger.repaysOf(id)).toEqual([
      expect.objectContaining({ id: pendingTransferId, deletedAt: null }),
    ]);
  });

  describe("once its repay is done", () => {
    function doneExpense(): Id {
      const id = ledger.newId();
      put(id, expense());
      const repay = ledger.repaysOf(id)[0];
      if (!repay) throw new Error("No repay");
      ledger.edit("pendingTransfer", repay.id, {
        doneAt: "2026-12-10T10:00:00.000Z",
      });
      return id;
    }

    it("it survives the expense's delete", () => {
      const id = doneExpense();
      del(id);
      expect(ledger.repaysOf(id)[0]).toMatchObject({ deletedAt: null });
      expect(ledger.repaysOf(id)[0]?.doneAt).not.toBeNull();
    });

    it("changing or clearing the expense's pot is a conflict", () => {
      const id = doneExpense();
      for (const paidFromPotId of [P.provision, null]) {
        expect(refusedPut(id, expense({ paidFromPotId }))).toEqual({
          error: "conflict",
          message: ERROR_MESSAGES.invalid,
        });
      }
    });

    it("its amount can still change; the done repay stays as it is", () => {
      const id = doneExpense();
      const res = put(id, expense({ amount: 20000 }));
      expect(res.transaction).toMatchObject({
        amount: 20000,
        paidFromPotId: P.voyage,
      });
      expect(ledger.repaysOf(id).map((r) => [r.amount, r.deletedAt])).toEqual([
        [25000, null],
      ]);
    });
  });

  describe("the month counts only what the pot didn't cover", () => {
    it("unplanned counts only the uncovered part", () => {
      const before = ledger.summary(DEC);
      put(ledger.newId(), expense());
      expect(ledger.summary(DEC).unplanned).toEqual(before.unplanned);
      put(
        ledger.newId(),
        expense({ amount: 15000, paidFromPotId: P.provision }),
      );
      expect(ledger.summary(DEC).unplanned).toEqual({
        amount: before.unplanned.amount + 3332,
        count: before.unplanned.count + 1,
      });
    });

    it("clearing the pot makes the whole expense count in unplanned", () => {
      const before = ledger.summary(DEC);
      const id = ledger.newId();
      put(id, expense());
      put(id, expense({ paidFromPotId: null }));
      expect(ledger.summary(DEC).unplanned).toEqual({
        amount: before.unplanned.amount + 25000,
        count: before.unplanned.count + 1,
      });
    });

    it("250 € from Voyage leaves spent and left to spend as they were; from Provision adds 133,32 €", () => {
      const before = ledger.summary(DEC).figures;
      put(ledger.newId(), expense());
      const voyage = ledger.summary(DEC).figures;
      expect(voyage.spent).toBe(before.spent);
      expect(voyage.leftToSpend).toBe(before.leftToSpend);
      put(ledger.newId(), expense({ paidFromPotId: P.provision }));
      expect(ledger.summary(DEC).figures.spent).toBe(before.spent + 13332);
    });
  });
});

describe("ledgerWithWrites", () => {
  it("reads a command's writes as the store applies them", () => {
    const id = ledger.newId();
    const out = upsert(id, { tags: ["Bretagne"] });
    if ("error" in out) throw new Error(out.message);
    const fresh = new Ledger();
    const after = ledgerWithWrites(fresh.state, out.writes, fresh.ctx());
    expect(after.get("transaction", id)).toEqual(
      ledger.state.get("transaction", id),
    );
    expect(after.all("tag")).toEqual(ledger.state.all("tag"));
  });

  it("refusals carry the services' messages", () => {
    expect(ledgerRefuse.notFound().message).toBe(NOT_FOUND);
    expect(ledgerRefuse.invalid().message).toBe(ERROR_MESSAGES.invalid);
  });
});

it.each([null, P.voyage])(
  "only the winning expense can request a pot repayment (%s)",
  (pot) => {
    const id = ledger.newId();
    const before = ledger.potBalance(P.voyage).owedBack;
    put(id, { amount: 1000, lineId: null });
    const peer = ledger.fork(DEVICE_B);
    put(id, { amount: 1000, lineId: null, paidFromPotId: P.voyage });
    const stale = ledger.repaysOf(id)[0];
    if (!stale) throw new Error("Missing repayment");
    peer.at("2026-12-11" as IsoDate);
    peer.ok({
      type: "transaction.upsert",
      id,
      body: body({ amount: 1100, lineId: null, paidFromPotId: pot }),
    });
    const expected = peer.summary(DEC).figures.leftToSpend;
    for (const copy of [ledger, peer]) {
      Ledger.sync(ledger, peer);
      expect(copy.tx(id)?.amount).toBe(1100);
      expect(copy.repaysOf(id).map((p) => p.amount)).toEqual(pot ? [1100] : []);
      expect(copy.potBalance(P.voyage).owedBack).toBe(
        before + (pot ? 1100 : 0),
      );
      expect(copy.summary(DEC).figures.leftToSpend).toBe(expected);
      expect(
        copy.refused({
          type: "transfer.done",
          id: stale.id,
          body: { date: today },
        }).message,
      ).toBe(NOT_FOUND);
      expect(copy.state.record("pendingTransfer", stale.id)?.data?.amount).toBe(
        1000,
      );
    }
  },
);

it("does not revive a losing repayment when the expense tombstone is purged", () => {
  const id = ledger.newId();
  put(id, { lineId: null, paidFromPotId: P.voyage });
  const [repay] = ledger.repaysOf(id);
  if (!repay) throw new Error("Missing repayment");
  ledger.apply(
    [{ kind: "transaction", id, data: null, purge: true }],
    ledger.ctx().now,
  );
  expect(ledger.repaysOf(id)).toEqual([]);
  expect(
    ledger.refused({
      type: "transfer.done",
      id: repay.id,
      body: { date: today },
    }).message,
  ).toBe(NOT_FOUND);
});

it("uses the winning expense amount to resolve simultaneous repayment instructions", () => {
  const id = ledger.newId();
  put(id, { lineId: null, amount: 1100, paidFromPotId: P.voyage });
  const [repay] = ledger.repaysOf(id);
  if (!repay) throw new Error("Missing repayment");
  const other = ledger.newId();
  ledger.apply(
    [
      {
        kind: "pendingTransfer",
        id: other,
        data: { ...repay, id: other, amount: 1000 },
      },
    ],
    ledger.ctx().now,
  );
  expect(ledger.repaysOf(id).map((p) => p.amount)).toEqual([1100]);
});

it("a late edit to a losing repayment cannot settle more than the winning expense", () => {
  const id = ledger.newId();
  put(id, { lineId: null, amount: 1100, paidFromPotId: P.voyage });
  const [repay] = ledger.repaysOf(id);
  if (!repay) throw new Error("Missing repayment");
  const other = ledger.newId();
  ledger.at("2026-12-11" as IsoDate);
  const now = ledger.ctx().now;
  ledger.apply(
    [
      {
        kind: "pendingTransfer",
        id: other,
        data: { ...repay, id: other, amount: 1500, updatedAt: now },
      },
    ],
    now,
  );
  expect(ledger.repaysOf(id).map((p) => p.amount)).toEqual([1100]);
  expect(
    ledger.refused({ type: "transfer.done", id: other, body: { date: today } })
      .message,
  ).toBe(NOT_FOUND);
  ledger.ok({ type: "transfer.update", id: repay.id, body: { amount: 550 } });
  expect(ledger.repaysOf(id).map((p) => p.amount)).toEqual([550]);
});

it.each([7000, 11668])(
  "reserves a shared pot only once across distinct offline purchases (first %i)",
  (first) => {
    const before = ledger.summary(DEC).figures.leftToSpend;
    const peer = ledger.fork(DEVICE_B);
    const a = ledger.newId();
    const b = peer.newId();
    const pot = { lineId: null, paidFromPotId: P.provision };
    put(a, { ...pot, amount: first });
    peer.at("2026-12-11" as IsoDate);
    peer.ok({
      type: "transaction.upsert",
      id: b,
      body: body({ ...pot, amount: 5000 }),
    });
    const [slip] = peer.repaysOf(b);
    if (!slip) throw new Error("Missing repayment");
    Ledger.sync(peer, ledger);
    const remaining = 11668 - first;
    for (const copy of [peer, ledger]) {
      expect(copy.tx(a)?.amount).toBe(first);
      expect(copy.tx(b)?.amount).toBe(5000);
      expect(copy.repaysOf(a).map((p) => p.amount)).toEqual([first]);
      expect(copy.repaysOf(b).map((p) => p.amount)).toEqual(
        remaining ? [remaining] : [],
      );
      expect(copy.state.get("pendingTransfer", slip.id)?.amount).toBe(5000);
      expect(copy.potBalance(P.provision)).toEqual({
        balance: 11668,
        owedBack: 11668,
      });
      expect(copy.summary(DEC).figures.leftToSpend).toBe(
        before - (5000 - remaining),
      );
      // The test ledger applies local writes by wall time, so advance
      // beyond both peers' records before the next confirmation.
      copy.at("2026-12-12" as IsoDate);
      const stale = { id: slip.id, expectedAmount: slip.amount };
      expect(
        copy.refused({ type: "transfer.done", ...stale, body: { date: today } })
          .message,
      ).toBe(CONFLICT_MESSAGES.changedTransfer);
      expect(copy.refused({ type: "transfer.delete", ...stale }).message).toBe(
        CONFLICT_MESSAGES.changedTransfer,
      );
      if (remaining) {
        const settled = copy.ok({
          type: "transfer.done",
          id: slip.id,
          expectedAmount: remaining,
          body: { date: today },
        });
        expect(settled.transaction.amount).toBe(remaining);
        expect(copy.potBalance(P.provision)).toEqual({
          balance: first,
          owedBack: first,
        });
        expect(copy.summary(DEC).figures.leftToSpend).toBe(
          before - (5000 - remaining),
        );
      }
    }
  },
);

function concurrentPurchases(first = 7000, settled = false) {
  const peer = ledger.fork(DEVICE_B);
  const a = ledger.newId(),
    b = peer.newId();
  const expense = { lineId: null, paidFromPotId: P.provision };
  const before = ledger.summary(DEC).figures.leftToSpend;
  put(a, { ...expense, amount: first });
  peer.at("2026-12-11" as IsoDate);
  peer.ok({
    type: "transaction.upsert",
    id: b,
    body: body({ ...expense, amount: 5000 }),
  });
  const firstId = ledger.repaysOf(a)[0]?.id;
  const secondId = peer.repaysOf(b)[0]?.id;
  if (!firstId || !secondId) throw new Error("Missing repayment");
  if (settled) {
    ledger.ok({ type: "transfer.done", id: firstId, body: { date: today } });
    peer.ok({ type: "transfer.done", id: secondId, body: { date: today } });
  }
  Ledger.sync(ledger, peer);
  ledger.at("2026-12-12" as IsoDate);
  const deposit = () =>
    put(ledger.newId(), {
      type: "transfer",
      lineId: null,
      amount: 3000,
      toAccountId: A.livretA,
      toPotId: P.provision,
    });
  return { a, b, firstId, secondId, before, deposit };
}
it.each([7000, 11668])(
  "later deposits must not fund old purchases again (%i)",
  (first) => {
    const { b, before, deposit } = concurrentPurchases(first);
    deposit();
    expect(
      ledger
        .repaysOf(b)
        .filter((p) => !p.deletedAt)
        .map((p) => p.amount),
    ).toEqual(first === 7000 ? [4668] : []);
    expect(ledger.potBalance(P.provision)).toEqual({
      balance: 14668,
      owedBack: 11668,
    });
    expect(ledger.summary(DEC).figures.leftToSpend).toBe(
      before - (first + 5000 - 11668),
    );
  },
);
it("changing or temporarily deleting one claim does not raise its sibling", () => {
  const { a, b, firstId } = concurrentPurchases();
  ledger.ok({ type: "transfer.update", id: firstId, body: { amount: 6000 } });
  expect(ledger.repaysOf(b).map((p) => p.amount)).toEqual([4668]);
  ledger.ok({ type: "transfer.update", id: firstId, body: { amount: 7000 } });
  del(a);
  expect(ledger.repaysOf(b).map((p) => p.amount)).toEqual([4668]);
  restore(a);
  expect(ledger.repaysOf(a).map((p) => p.amount)).toEqual([7000]);
});
it("keeps every real bank transfer while counting only the available pot as coverage", () => {
  const { a, b, before, deposit } = concurrentPurchases(7000, true);
  for (const [id, amount] of [
    [a, 7000],
    [b, 5000],
  ] as const) {
    const [p] = ledger.repaysOf(id);
    if (!p?.transferTransactionId) throw new Error("Missing posted transfer");
    expect(p.amount).toBe(amount);
    expect(ledger.tx(p.transferTransactionId)?.amount).toBe(amount);
  }
  expect(ledger.potBalance(P.provision)).toEqual({ balance: 0, owedBack: 0 });
  expect(ledger.summary(DEC).figures.leftToSpend).toBe(before - 332);
  deposit();
  expect(ledger.potBalance(P.provision)).toEqual({
    balance: 3000,
    owedBack: 0,
  });
  expect(ledger.summary(DEC).figures.leftToSpend).toBe(before - 332);
});

it("projects real bank debits and partial pot coverage through Home and Comptes", () => {
  const before = accountsBundle(ledger.state, { today });
  concurrentPurchases(7000, true);
  const app = accountsBundle(ledger.state, { today });
  const home = homeBundle(ledger.state, { today });
  if (!("potNames" in home)) throw new Error("Missing Home");
  const account = (b: typeof app, id: Id) =>
    b.accounts.find((a) => a.id === id)?.balance ?? NaN;
  expect(account(app, A.compteCourant)).toBe(account(before, A.compteCourant));
  expect(account(app, A.livretA)).toBe(account(before, A.livretA) - 12000);
  expect(app.pots.find((p) => p.id === P.provision)?.balance).toBe(0);
  expect(app.pending.filter((p) => p.fromPotId === P.provision)).toEqual([]);
  expect(home.potNames.find((p) => p.id === P.provision)?.available).toBe(0);
});

it.each([true, false])(
  "a later remote deposit cannot reopen a settled repayment (custom client id %s)",
  (custom) => {
    const { secondId, deposit } = concurrentPurchases();
    const peer = ledger.fork(DEVICE_B);
    const settled = peer.ok({
      type: "transfer.done",
      id: secondId,
      expectedAmount: 4668,
      body: { date: today, transactionId: custom ? ledger.newId() : undefined },
    });
    ledger.at("2026-12-13" as IsoDate);
    deposit();
    Ledger.sync(ledger, peer);
    for (const copy of [ledger, peer]) {
      expect(copy.potBalance(P.provision)).toEqual({
        balance: 10000,
        owedBack: 7000,
      });
      expect(copy.pending(secondId).transferTransactionId).toBe(
        settled.transaction.id,
      );
      expect(copy.listPending().find((p) => p.id === secondId)).toBeUndefined();
      const repeat = copy.run({
        type: "transfer.done",
        id: secondId,
        expectedAmount: 4668,
        body: { date: today, transactionId: copy.newId() },
      });
      expect(repeat).toMatchObject({
        writes: [],
        result: { transaction: { id: settled.transaction.id } },
      });
    }
    del(settled.transaction.id);
    expect(ledger.potBalance(P.provision)).toEqual({
      balance: 14668,
      owedBack: 11668,
    });
    expect(ledger.listPending().find((p) => p.id === secondId)?.amount).toBe(
      4668,
    );
  },
);

it.each([0, -1])(
  "a causally later deposit with %i ms wall skew cannot cover a posted shortfall",
  (skew) => {
    const { secondId, deposit } = concurrentPurchases(7000, true);
    const id = ledger.pending(secondId).transferTransactionId;
    const movement = id && ledger.state.get("transaction", id);
    if (!movement) throw new Error("Missing repayment");
    const added = deposit().transaction;
    const record = ledger.state.record("transaction", added.id);
    if (!record?.data) throw new Error("Missing deposit");
    const when = new Date(Date.parse(movement.createdAt) + skew).toISOString();
    ledger.put({
      ...record,
      data: { ...record.data, createdAt: when, updatedAt: when },
    });
    expect(ledger.potBalance(P.provision).balance).toBe(3000);
    const spent = ledger.summary(DEC).figures.leftToSpend;
    put(added.id, {
      type: "transfer",
      lineId: null,
      amount: 3000,
      toAccountId: A.livretA,
      toPotId: P.provision,
      description: "Après le remboursement",
    });
    expect(ledger.potBalance(P.provision).balance).toBe(3000);
    expect(ledger.summary(DEC).figures.leftToSpend).toBe(spent);
    ledger.ok({ type: "transaction.delete", id: added.id });
    ledger.ok({ type: "transaction.restore", id: added.id });
    expect(ledger.potBalance(P.provision).balance).toBe(3000);
    expect(ledger.summary(DEC).figures.leftToSpend).toBe(spent);
  },
);
