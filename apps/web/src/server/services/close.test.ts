// The month close and its reopen (Phase 5 plan, Tasks A1 and A3; Decisions:
// months close in order, what the close writes, reopen, automatic lines and
// closes; Review Focus 3 and 4), on the example world with novembre's rows.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type Cents,
  closeFirstText,
  closeResponseSchema,
  dueItems,
  type Id,
  type IsoDate,
  type MonthKey,
  newId,
  reopenFirstText,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld as W,
} from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ServiceError } from "@/server/api";
import { ensureAutomaticLogged } from "./automatic";
import { closeMonth, getClosePreview, reopenMonth } from "./close";
import { DEC, insertWorldWithNovembre, NOV, OCT, today } from "./close.fixture";
import { validateDue } from "./due";
import { loadMonthInput } from "./months";
import { listPots } from "./pots";
import { upsertTransaction } from "./transactions";
import { markTransferDone } from "./transfers";

const {
  accounts,
  carriedEntries,
  lineOverrides,
  lines,
  monthCloses,
  pendingTransfers,
  transactions,
} = schema;
const A = exampleIds.accounts;
const L = exampleIds.lines;
const P = exampleIds.pots;
const stored = W.closes.find((c) => c.month === NOV)?.snapshot;
if (!stored) throw new Error("no novembre");

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});

async function rejection(promise: Promise<unknown>): Promise<ServiceError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ServiceError);
  return error as ServiceError;
}

/** Électricité validated at 71,20 € on 10 November, as in the example. */
function validateElectricite() {
  return validateDue(
    t.db,
    {
      lineId: L.electricite,
      month: NOV,
      amount: 7120 as Cents,
      date: "2026-11-10" as IsoDate,
      accountId: A.compteCourant,
      transactionId: newId(),
    },
    { today },
  );
}

/** A hors plan expense counting for novembre. */
function horsPlan(amount: number) {
  return upsertTransaction(
    t.db,
    newId(),
    {
      type: "expense",
      amount: amount as Cents,
      date: "2026-11-25" as IsoDate,
      countsFor: null,
      accountId: A.compteCourant,
      potId: null,
      toAccountId: null,
      toPotId: null,
      lineId: null,
      description: null,
      name: null,
      emoji: null,
      paidFromPotId: null,
      tags: [],
    },
    { today },
  );
}

const closeRows = (month: MonthKey) =>
  t.db.select().from(monthCloses).where(sql`${monthCloses.month} = ${month}`);
const carriedFrom = (month: MonthKey) =>
  t.db
    .select()
    .from(carriedEntries)
    .where(sql`${carriedEntries.fromMonth} = ${month}`)
    .orderBy(carriedEntries.reason);
const leftoverTransfers = (month: MonthKey) =>
  t.db
    .select()
    .from(pendingTransfers)
    .where(
      sql`${pendingTransfers.sourceMonth} = ${month} and ${pendingTransfers.kind} in ('leftoverToPot', 'coverFromPot')`,
    )
    .orderBy(pendingTransfers.createdAt);
const overrideOf = async (lineId: Id, month: MonthKey) =>
  (
    await t.db
      .select()
      .from(lineOverrides)
      .where(
        sql`${lineOverrides.lineId} = ${lineId} and ${lineOverrides.month} = ${month}`,
      )
  )[0];
async function voyageAvailable(): Promise<number> {
  const pot = (await listPots(t.db, {})).find((p) => p.id === P.voyage);
  if (!pot) throw new Error("no Voyage");
  return pot.balance - pot.owedBack;
}

describe("Task A1: novembre before its close", () => {
  beforeEach(async () => {
    await insertWorldWithNovembre(t.db, "beforeClose");
  });

  it("GET close gives the month-close example once Électricité is validated, closeFirst null", async () => {
    await validateElectricite();
    const preview = await getClosePreview(t.db, NOV, today);
    expect(preview).toMatchObject({
      ...stored,
      lines: expect.any(Array),
      unresolved: [],
      closeFirst: null,
      alreadySent: null,
      lateChange: 0,
    });
    expect(preview.lines).toEqual(stored.lines);
  });

  it("GET close lists Électricité still to validate, counted as skipped", async () => {
    const preview = await getClosePreview(t.db, NOV, today);
    expect(preview.unresolved.map((d) => d.lineId)).toEqual([L.electricite]);
    expect(preview.leftover).toBe(12640 + 7120);
  });

  it("octobre reopened too: novembre's closeFirst is octobre and the close is a 409", async () => {
    await t.db
      .update(monthCloses)
      .set({ reopenedAt: "2026-12-06T09:00:00.000Z" })
      .where(sql`${monthCloses.month} = ${OCT}`);
    expect((await getClosePreview(t.db, NOV, today)).closeFirst).toBe(OCT);
    const error = await rejection(
      closeMonth(t.db, NOV, { leftoverChoice: { kind: "carry" } }, today),
    );
    expect(error.status).toBe(409);
    expect(error.message).toBe(closeFirstText(OCT));
    expect(error.message).toBe("Clôture d’abord octobre.");
    expect(await closeRows(NOV)).toHaveLength(0);
  });

  it("décembre isn't over: 409 _Décembre se termine le 4 janvier._, preview and close", async () => {
    for (const call of [
      () => getClosePreview(t.db, DEC, today),
      () => closeMonth(t.db, DEC, { leftoverChoice: { kind: "carry" } }, today),
    ]) {
      const error = await rejection(call());
      expect(error.status).toBe(409);
      expect(error.message).toBe("Décembre se termine le 4 janvier.");
    }
  });

  it("a month before the first one is a 404", async () => {
    const error = await rejection(
      getClosePreview(t.db, "2026-06" as MonthKey, today),
    );
    expect(error.status).toBe(404);
  });

  it("to Voyage: one close, Cadeaux's rollover into décembre, one leftoverToPot of 126,40 € from Compte courant", async () => {
    await validateElectricite();
    const response = await closeMonth(
      t.db,
      NOV,
      { leftoverChoice: { kind: "pot", potId: P.voyage } },
      today,
    );
    expect(closeResponseSchema.parse(response)).toEqual(response);
    expect(response.close).toMatchObject({
      month: NOV,
      reopenedAt: null,
      leftoverChoice: { kind: "pot", potId: P.voyage },
      snapshot: stored,
      effects: {
        skippedLineIds: [],
        archivedLineIds: [],
        archivedAccountIds: [],
      },
    });
    expect(response.carried).toEqual([
      expect.objectContaining({
        intoMonth: DEC,
        fromMonth: NOV,
        reason: "rollover",
        amount: 3000,
        lineId: L.cadeaux,
      }),
    ]);
    expect(response.pendingTransfer).toMatchObject({
      kind: "leftoverToPot",
      fromAccountId: A.compteCourant,
      fromPotId: null,
      toAccountId: A.livretA,
      toPotId: P.voyage,
      amount: 12640,
      sourceMonth: NOV,
      doneAt: null,
      deletedAt: null,
    });
    expect(await closeRows(NOV)).toHaveLength(1);
    expect(await carriedFrom(NOV)).toHaveLength(1);
    expect(await leftoverTransfers(NOV)).toHaveLength(1);
    // A second POST (a retry) answers the stored close.
    expect(
      await closeMonth(t.db, NOV, { leftoverChoice: { kind: "carry" } }, today),
    ).toEqual(response);
  });

  it("Électricité left unresolved: skipped for real (an override 0), kept on the close", async () => {
    const response = await closeMonth(
      t.db,
      NOV,
      { leftoverChoice: { kind: "pot", potId: P.voyage } },
      today,
    );
    expect(await overrideOf(L.electricite, NOV)).toMatchObject({ amount: 0 });
    expect(response.close.effects.skippedLineIds).toEqual([L.electricite]);
    expect(response.close.snapshot.leftover).toBe(19760);
    expect(response.pendingTransfer?.amount).toBe(19760);
    // The stored snapshot is the recompute: no late change.
    expect((await getClosePreview(t.db, NOV, today)).lateChange).toBe(0);
  });

  it("the same POST twice at once: one close, one rollover, one transfer", async () => {
    await validateElectricite();
    const body = { leftoverChoice: { kind: "pot" as const, potId: P.voyage } };
    const [a, b] = await Promise.all([
      closeMonth(t.db, NOV, body, today),
      closeMonth(t.db, NOV, body, today),
    ]);
    expect(a).toEqual(b);
    expect(await closeRows(NOV)).toHaveLength(1);
    expect(await carriedFrom(NOV)).toHaveLength(1);
    expect(await leftoverTransfers(NOV)).toHaveLength(1);
  });

  it("kept for décembre: a leftover entry, no transfer", async () => {
    await validateElectricite();
    const response = await closeMonth(
      t.db,
      NOV,
      { leftoverChoice: { kind: "carry" } },
      today,
    );
    expect(response.pendingTransfer).toBeNull();
    expect(response.carried.map((c) => [c.reason, c.amount])).toEqual([
      ["rollover", 3000],
      ["leftover", 12640],
    ]);
    expect(await leftoverTransfers(NOV)).toHaveLength(0);
  });

  it("a negative leftover kept: a negative leftover entry", async () => {
    await validateElectricite();
    await horsPlan(20000);
    const response = await closeMonth(
      t.db,
      NOV,
      { leftoverChoice: { kind: "carry" } },
      today,
    );
    expect(response.close.snapshot.leftover).toBe(-7360);
    expect(response.carried.map((c) => [c.reason, c.amount])).toEqual([
      ["rollover", 3000],
      ["leftover", -7360],
    ]);
  });

  it("a negative leftover covered from Voyage: a coverFromPot to Compte courant", async () => {
    await validateElectricite();
    await horsPlan(20000);
    const response = await closeMonth(
      t.db,
      NOV,
      { leftoverChoice: { kind: "pot", potId: P.voyage } },
      today,
    );
    expect(response.pendingTransfer).toMatchObject({
      kind: "coverFromPot",
      fromAccountId: A.livretA,
      fromPotId: P.voyage,
      toAccountId: A.compteCourant,
      toPotId: null,
      amount: 7360,
      sourceMonth: NOV,
    });
    expect(response.carried.map((c) => c.reason)).toEqual(["rollover"]);
  });

  it("a pot holding less than the deficit covers what it has; the rest is kept for décembre", async () => {
    await validateElectricite();
    await horsPlan(500000);
    const available = await voyageAvailable();
    const deficit = 500000 - 12640;
    expect(available).toBeGreaterThan(0);
    expect(available).toBeLessThan(deficit);
    const response = await closeMonth(
      t.db,
      NOV,
      { leftoverChoice: { kind: "pot", potId: P.voyage } },
      today,
    );
    expect(response.pendingTransfer).toMatchObject({
      kind: "coverFromPot",
      amount: available,
    });
    expect(response.carried.map((c) => [c.reason, c.amount])).toEqual([
      ["rollover", 3000],
      ["leftover", available - deficit],
    ]);
  });

  it("an empty pot can't cover: 400, nothing written", async () => {
    await validateElectricite();
    await horsPlan(500000);
    const first = await closeMonth(
      t.db,
      NOV,
      { leftoverChoice: { kind: "pot", potId: P.voyage } },
      today,
    );
    // Voyage's cover done: the pot is empty.
    const cover = first.pendingTransfer;
    if (!cover) throw new Error("no cover");
    await markTransferDone(
      t.db,
      cover.id,
      { date: "2026-12-09" as IsoDate, transactionId: newId() },
      { today },
    );
    expect(await voyageAvailable()).toBe(0);
    await reopenMonth(t.db, NOV, today);
    const before = await leftoverTransfers(NOV);
    const error = await rejection(
      closeMonth(
        t.db,
        NOV,
        { leftoverChoice: { kind: "pot", potId: P.voyage } },
        today,
      ),
    );
    expect(error.status).toBe(400);
    expect(await leftoverTransfers(NOV)).toEqual(before);
    expect((await closeRows(NOV))[0]?.reopenedAt).not.toBeNull();
  });

  it("a zero leftover: no choice, nothing sent or kept", async () => {
    await validateElectricite();
    await horsPlan(12640);
    const response = await closeMonth(
      t.db,
      NOV,
      { leftoverChoice: null },
      today,
    );
    expect(response.close.leftoverChoice).toBeNull();
    expect(response.pendingTransfer).toBeNull();
    expect(response.carried.map((c) => c.reason)).toEqual(["rollover"]);
  });

  it("no choice for a leftover that isn't 0: 400", async () => {
    await validateElectricite();
    const error = await rejection(
      closeMonth(t.db, NOV, { leftoverChoice: null }, today),
    );
    expect(error.status).toBe(400);
    expect(await closeRows(NOV)).toHaveLength(0);
  });

  it("a paid-off loan and a finished instalment are archived, and a reopen brings them back", async () => {
    // Prêt étudiant: 95 € left before 15 November's payment.
    await t.db
      .update(accounts)
      .set({ startingBalance: 9500, startingDate: "2026-11-01" as IsoDate })
      .where(sql`${accounts.id} = ${A.pretEtudiant}`);
    const ordinateur = W.lines.find((l) => l.id === L.ordinateur);
    if (!ordinateur) throw new Error("no Ordinateur");
    await t.db.insert(lines).values({
      ...ordinateur,
      startMonth: "2026-08" as MonthKey,
      endMonth: NOV,
      // Not logged by itself: novembre's payment stays to validate.
      automatic: false,
    });
    await validateElectricite();
    const response = await closeMonth(
      t.db,
      NOV,
      { leftoverChoice: { kind: "carry" } },
      today,
    );
    expect(response.close.effects).toEqual({
      skippedLineIds: [L.ordinateur],
      replacedOverrides: [],
      archivedLineIds: [L.ordinateur, L.pretEtudiant].sort(),
      archivedAccountIds: [A.pretEtudiant],
    });
    const archived = async () => ({
      lines: (
        await t.db
          .select({ id: lines.id })
          .from(lines)
          .where(sql`${lines.archivedAt} is not null`)
      )
        .map((r) => r.id)
        .sort(),
      accounts: (
        await t.db
          .select({ id: accounts.id })
          .from(accounts)
          .where(sql`${accounts.archivedAt} is not null`)
      ).map((r) => r.id),
    });
    expect(await archived()).toEqual({
      lines: [L.ordinateur, L.pretEtudiant].sort(),
      accounts: [A.pretEtudiant],
    });

    await reopenMonth(t.db, NOV, today);
    expect(await archived()).toEqual({ lines: [], accounts: [] });
    expect(await overrideOf(L.ordinateur, NOV)).toBeUndefined();
  });
});

describe("Task A3: reopen", () => {
  it("an undone transfer is soft-deleted, the carries and the skip undone", async () => {
    await insertWorldWithNovembre(t.db, "beforeClose");
    await closeMonth(
      t.db,
      NOV,
      { leftoverChoice: { kind: "pot", potId: P.voyage } },
      today,
    );
    const { close } = await reopenMonth(t.db, NOV, today);
    expect(close.month).toBe(NOV);
    expect(close.reopenedAt).not.toBeNull();
    expect(await carriedFrom(NOV)).toEqual([]);
    const [transfer] = await leftoverTransfers(NOV);
    expect(transfer?.deletedAt).not.toBeNull();
    expect(await overrideOf(L.electricite, NOV)).toBeUndefined();
    // A retry answers the reopened close.
    expect((await reopenMonth(t.db, NOV, today)).close).toEqual(close);
  });

  it("Électricité's own 80 € for novembre, left unresolved: the close skips it, the reopen gives the 80 € back", async () => {
    await insertWorldWithNovembre(t.db, "beforeClose");
    const at = new Date().toISOString();
    await t.db.insert(lineOverrides).values({
      id: newId(),
      lineId: L.electricite,
      month: NOV,
      amount: 8000,
      createdAt: at,
      updatedAt: at,
    });
    const response = await closeMonth(
      t.db,
      NOV,
      { leftoverChoice: { kind: "carry" } },
      today,
    );
    expect(response.close.effects.skippedLineIds).toEqual([L.electricite]);
    expect(response.close.effects.replacedOverrides).toEqual([
      { lineId: L.electricite, amount: 8000 },
    ]);
    expect(await overrideOf(L.electricite, NOV)).toMatchObject({ amount: 0 });

    await reopenMonth(t.db, NOV, today);
    expect(await overrideOf(L.electricite, NOV)).toMatchObject({
      amount: 8000,
    });
  });

  describe("novembre closed, its leftover moved to Voyage on 7 December", () => {
    beforeEach(async () => {
      await insertWorldWithNovembre(t.db, "closed");
    });

    it("reopen: the done transfer kept, the rollover and the late change gone", async () => {
      await reopenMonth(t.db, NOV, today);
      expect(await carriedFrom(NOV)).toEqual([]);
      const transfers = await leftoverTransfers(NOV);
      expect(transfers).toHaveLength(1);
      expect(transfers[0]).toMatchObject({
        id: exampleIds.pendingTransfers.resteNovembre,
        deletedAt: null,
      });
    });

    it("octobre can't be reopened while novembre is closed: 409 _Rouvre d’abord novembre._", async () => {
      const error = await rejection(reopenMonth(t.db, OCT, today));
      expect(error.status).toBe(409);
      expect(error.message).toBe(reopenFirstText(NOV));
      expect(error.message).toBe("Rouvre d’abord novembre.");
    });

    it("a month never closed: 404", async () => {
      const error = await rejection(reopenMonth(t.db, DEC, today));
      expect(error.status).toBe(404);
    });

    it("closed again: 126,40 € already sent, only the difference makes a transfer", async () => {
      await reopenMonth(t.db, NOV, today);
      const preview = await getClosePreview(t.db, NOV, today);
      expect(preview.alreadySent).toEqual({ potId: P.voyage, amount: 12640 });
      // The 12 € added after the first close now counts in the leftover.
      expect(preview.leftover).toBe(12640 - 1200);
      expect(preview.lateChange).toBe(0);

      const response = await closeMonth(
        t.db,
        NOV,
        { leftoverChoice: { kind: "pot", potId: P.voyage } },
        today,
      );
      expect(response.pendingTransfer).toMatchObject({
        kind: "coverFromPot",
        fromPotId: P.voyage,
        amount: 1200,
      });
      const transfers = await leftoverTransfers(NOV);
      expect(transfers.map((p) => [p.kind, p.amount])).toEqual([
        ["leftoverToPot", 12640],
        ["coverFromPot", 1200],
      ]);
    });

    it("closed again with the same leftover: nothing to choose, nothing written", async () => {
      // The 12 € gone: the leftover is the 126,40 € already sent.
      await t.db
        .delete(transactions)
        .where(
          sql`${transactions.id} = ${exampleIds.transactions.horsPlanApresCloture}`,
        );
      await reopenMonth(t.db, NOV, today);
      const response = await closeMonth(
        t.db,
        NOV,
        { leftoverChoice: null },
        today,
      );
      expect(response.close.leftoverChoice).toBeNull();
      expect(response.pendingTransfer).toBeNull();
      expect(response.carried.map((c) => c.reason)).toEqual(["rollover"]);
    });

    it("past the purge, a deleted automatic Loyer is never logged again in the reopened month: it is due", async () => {
      await reopenMonth(t.db, NOV, today);
      // Novembre's Loyer deleted, then purged: no row left on the line.
      await t.db
        .delete(transactions)
        .where(
          sql`${transactions.lineId} = ${L.loyer} and ${transactions.occurrenceMonth} = ${NOV}`,
        );
      expect(await ensureAutomaticLogged(t.db, today)).toBe(0);
      const rows = await t.db
        .select()
        .from(transactions)
        .where(
          sql`${transactions.lineId} = ${L.loyer} and ${transactions.occurrenceMonth} = ${NOV}`,
        );
      expect(rows).toEqual([]);
      const input = await loadMonthInput(t.db, NOV, today);
      const loyer = dueItems(input, today).find((d) => d.lineId === L.loyer);
      expect(loyer?.status).toBe("due");
      expect(
        (await getClosePreview(t.db, NOV, today)).unresolved.map(
          (d) => d.lineId,
        ),
      ).toContain(L.loyer);
    });
  });
});
