// Offline equals online (phase 3 plan, Orchestrator between waves): the
// phone's Home figures, computed from a real bootstrap of the seeded database
// with its queue applied, are the server's summary for the same month, before
// and after a queued expense, a validate and a skip are synced.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  dueItems,
  type Id,
  type IsoDate,
  leftToSpend,
  lineProgress,
  type MonthKey,
  type PendingTransfer,
  type PotWithBalance,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { monthInputFor } from "../../../../mobile/src/data/month-input";
import {
  enqueueSkip,
  enqueueTransferDone,
  enqueueUpsert,
  enqueueValidate,
  type QueueContext,
  type QueueState,
  sendable,
} from "../../../../mobile/src/data/queue";
import { emptyQueue } from "../../../../mobile/src/data/storage";
import { applyQueue } from "../../../../mobile/src/data/view";
import { insertBaselineWorld } from "./baseline.fixture";
import { getBootstrap } from "./bootstrap";
import { patchLine } from "./lines";
import { getMonthSummary } from "./months";
import { runSync } from "./sync";

const A = exampleIds.accounts;
const L = exampleIds.lines;
const P = exampleIds.pots;
const PT = exampleIds.pendingTransfers;
const today = "2026-12-10" as IsoDate;
const now = new Date("2026-12-10T09:00:00.000Z");
const DEC = "2026-12" as MonthKey;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertBaselineWorld(t.db);
});

function context(serverIds: Iterable<Id>): QueueContext {
  let n = 0;
  return {
    serverIds: new Set(serverIds),
    newId: () =>
      `00000000-0000-4000-8000-0000000a${String(++n).padStart(4, "0")}` as Id,
    now: now.toISOString(),
  };
}

/** The phone's Home figures for December from a bootstrap and a queue. */
async function phoneFigures(queue: (ctx: QueueContext) => QueueState) {
  const bootstrap = await getBootstrap(t.db, { today, now });
  const q = queue(context(bootstrap.transactions.map((tx) => tx.id)));
  const local = applyQueue(bootstrap, q);
  const input = monthInputFor(local, DEC, today);
  if (!input) throw new Error("the phone can't build December");
  return {
    figures: leftToSpend(input, today),
    lines: lineProgress(input, today),
    due: dueItems(input, today),
    pots: potFigures(local.pots),
    pending: pendingOf(local.pendingTransfers),
    ops: sendable(q),
  };
}

/** What Comptes shows of each pot. */
const potFigures = (pots: PotWithBalance[]) =>
  pots.map((p) => ({ id: p.id, balance: p.balance, owedBack: p.owedBack }));

/** _Virements à faire_: live and undone, without the server's timestamps. */
const pendingOf = (rows: PendingTransfer[]) =>
  rows
    .filter((p) => p.deletedAt === null && p.doneAt === null)
    .map((p) => ({
      id: p.id,
      kind: p.kind,
      fromPotId: p.fromPotId,
      amount: p.amount,
      sourceTransactionId: p.sourceTransactionId,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));

async function serverFigures() {
  const summary = await getMonthSummary(t.db, DEC, today);
  return { figures: summary.figures, lines: summary.lines, due: summary.due };
}

async function expectSameAfterSync(queue: (ctx: QueueContext) => QueueState) {
  const phone = await phoneFigures(queue);
  expect(phone.ops.length).toBeGreaterThan(0);
  const results = await runSync(t.db, phone.ops, { today });
  expect(results.results.map((r) => r.status)).not.toContain("rejected");
  const server = await serverFigures();
  expect(phone.figures).toEqual(server.figures);
  expect(phone.lines).toEqual(server.lines);
  expect(phone.due).toEqual(server.due);
  const after = await getBootstrap(t.db, { today, now });
  expect(phone.pots).toEqual(potFigures(after.pots));
  expect(phone.pending).toEqual(pendingOf(after.pendingTransfers));
  return phone;
}

describe("offline equals online, December at 2026-12-10", () => {
  it("with an empty queue: the golden figures on both sides", async () => {
    const phone = await phoneFigures(() => emptyQueue());
    const server = await serverFigures();
    expect(phone.figures).toEqual(server.figures);
    expect(phone.lines).toEqual(server.lines);
    expect(phone.due).toEqual(server.due);
    expect(server.figures.leftToSpend).toBe(78565);
  });

  it("a queued 42,50 € Courses expense: 74315 on both sides", async () => {
    const figures = await expectSameAfterSync((ctx) =>
      enqueueUpsert(
        emptyQueue(),
        "00000000-0000-4000-8000-0000000b0001" as Id,
        {
          type: "expense",
          amount: 4250,
          date: today,
          countsFor: null,
          accountId: A.compteCourant,
          potId: null,
          toAccountId: null,
          toPotId: null,
          lineId: L.courses,
          description: null,
          name: null,
          emoji: null,
          paidFromPotId: null,
          tags: [],
        },
        ctx,
      ),
    );
    expect(figures.figures.leftToSpend).toBe(74315);
  });

  it("Électricité validated at 71,20 €: committed 152085, left 78245 on both sides", async () => {
    const figures = await expectSameAfterSync((ctx) =>
      enqueueValidate(
        emptyQueue(),
        {
          lineId: L.electricite,
          month: DEC,
          amount: 7120,
          accountId: A.compteCourant,
          date: today,
          transactionId: "00000000-0000-4000-8000-0000000b0002" as Id,
        },
        ctx,
      ),
    );
    expect(figures.figures).toMatchObject({
      committed: 152085,
      leftToSpend: 78245,
    });
  });

  it("Téléphone skipped for December: the same figures on both sides", async () => {
    await expectSameAfterSync((ctx) =>
      enqueueSkip(emptyQueue(), { lineId: L.telephone, month: DEC }, ctx),
    );
  });

  it("a queued 250 € Voyage expense: Voyage owes back 430 €, left to spend unchanged, on both sides", async () => {
    const phone = await expectSameAfterSync((ctx) =>
      enqueueUpsert(
        emptyQueue(),
        "00000000-0000-4000-8000-0000000b0003" as Id,
        {
          type: "expense",
          amount: 25000,
          date: today,
          countsFor: null,
          accountId: A.compteCourant,
          potId: null,
          toAccountId: null,
          toPotId: null,
          lineId: L.sorties,
          description: "Hôtel",
          name: null,
          emoji: null,
          paidFromPotId: P.voyage,
          pendingTransferId: "00000000-0000-4000-8000-0000000c0003" as Id,
          tags: [],
        },
        ctx,
      ),
    );
    expect(phone.figures.leftToSpend).toBe(78565);
    expect(phone.pots.find((p) => p.id === P.voyage)).toEqual({
      id: P.voyage,
      balance: 180000,
      owedBack: 43000,
    });
    expect(phone.pending.map((p) => p.amount).sort()).toEqual([18000, 25000]);
  });

  it("C’est fait on Billets de train: Voyage drops to 1 620 €, owes nothing, on both sides", async () => {
    const phone = await expectSameAfterSync((ctx) =>
      enqueueTransferDone(
        emptyQueue(),
        PT.voyageBilletsDeTrain,
        {
          date: today,
          transactionId: "00000000-0000-4000-8000-0000000b0004" as Id,
        },
        ctx,
      ),
    );
    expect(phone.pots.find((p) => p.id === P.voyage)).toEqual({
      id: P.voyage,
      balance: 162000,
      owedBack: 0,
    });
    expect(phone.pending).toEqual([]);
  });

  it("Assurance auto validated from Provision (116,68 €): the pot pays its part, on both sides", async () => {
    // Due on 11 December instead of in July.
    await t.db
      .update(schema.lines)
      .set({ anchorMonth: DEC, dueDay: 11 })
      .where(sql`${schema.lines.id} = ${L.assuranceAuto}`);
    const phone = await expectSameAfterSync((ctx) =>
      enqueueValidate(
        emptyQueue(),
        {
          lineId: L.assuranceAuto,
          month: DEC,
          amount: 35000,
          accountId: A.compteCourant,
          date: today,
          transactionId: "00000000-0000-4000-8000-0000000b0005" as Id,
        },
        ctx,
      ),
    );
    expect(phone.pots.find((p) => p.id === P.provision)).toEqual({
      id: P.provision,
      balance: 11668,
      owedBack: 11668,
    });
    expect(phone.pending.map((p) => p.amount).sort()).toEqual([11668, 18000]);
  });
  // Owner round, between the waves: a weekly line's day and a named expense
  // with no line, offline then synced.
  it("Courses on Wednesdays and a queued Pharmacie 💊 of 7,40 €: Courses plans 14000, the same figures and the same row on both sides", async () => {
    await patchLine(t.db, L.courses, { weekDay: 3 });
    const id = "00000000-0000-4000-8000-0000000b0009" as Id;
    const bootstrap = await getBootstrap(t.db, { today, now });
    const q = enqueueUpsert(
      emptyQueue(),
      id,
      {
        type: "expense",
        amount: 740,
        date: today,
        countsFor: null,
        accountId: A.compteCourant,
        potId: null,
        toAccountId: null,
        toPotId: null,
        lineId: null,
        description: null,
        name: "Pharmacie",
        emoji: "💊",
        paidFromPotId: null,
        tags: [],
      },
      context(bootstrap.transactions.map((tx) => tx.id)),
    );
    const local = applyQueue(bootstrap, q);
    const input = monthInputFor(local, DEC, today);
    if (!input) throw new Error("the phone can't build December");
    const phoneLines = lineProgress(input, today);
    const phoneFiguresNow = leftToSpend(input, today);
    expect(phoneLines.find((l) => l.lineId === L.courses)?.planned).toBe(14000);
    const queued = local.transactions.find((tx) => tx.id === id);
    expect([queued?.name, queued?.emoji]).toEqual(["Pharmacie", "💊"]);

    const results = await runSync(t.db, sendable(q), { today });
    expect(results.results.map((r) => r.status)).toEqual(["ok"]);
    const server = await serverFigures();
    expect(phoneFiguresNow).toEqual(server.figures);
    expect(phoneLines).toEqual(server.lines);
    // Hors plan is in leftToSpend: 78565 − 740.
    expect(server.figures.leftToSpend).toBe(77825);
    const after = await getBootstrap(t.db, { today, now });
    const stored = after.transactions.find((tx) => tx.id === id);
    expect([stored?.name, stored?.emoji, stored?.lineId]).toEqual([
      "Pharmacie",
      "💊",
      null,
    ]);
    expect(after.lines.find((l) => l.id === L.courses)?.weekDay).toBe(3);
  });
});
