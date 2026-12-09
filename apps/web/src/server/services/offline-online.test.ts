// Offline equals online (phase 3 plan, Orchestrator between waves): the
// phone's Home figures, computed from a real bootstrap of the seeded database
// with its queue applied, are the server's summary for the same month, before
// and after a queued expense, a validate and a skip are synced.
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  dueItems,
  type Id,
  type IsoDate,
  leftToSpend,
  lineProgress,
  type MonthKey,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { monthInputFor } from "../../../../mobile/src/data/month-input";
import {
  enqueueSkip,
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
import { getMonthSummary } from "./months";
import { runSync } from "./sync";

const A = exampleIds.accounts;
const L = exampleIds.lines;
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
  const input = monthInputFor(applyQueue(bootstrap, q), DEC, today);
  if (!input) throw new Error("the phone can't build December");
  return {
    figures: leftToSpend(input, today),
    lines: lineProgress(input, today),
    due: dueItems(input, today),
    ops: sendable(q),
  };
}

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
  return phone.figures;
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
          paidFromPotId: null,
          tags: [],
        },
        ctx,
      ),
    );
    expect(figures.leftToSpend).toBe(74315);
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
    expect(figures).toMatchObject({ committed: 152085, leftToSpend: 78245 });
  });

  it("Téléphone skipped for December: the same figures on both sides", async () => {
    await expectSameAfterSync((ctx) =>
      enqueueSkip(emptyQueue(), { lineId: L.telephone, month: DEC }, ctx),
    );
  });
});
