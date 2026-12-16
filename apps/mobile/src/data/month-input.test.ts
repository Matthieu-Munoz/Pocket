import {
  type BootstrapResponse,
  budgetMonthRange,
  buildMonthInput,
  leftToSpend,
  type MonthInput,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { monthFiguresState, monthInputFor } from "./month-input";
import { enqueueUpsert, enqueueValidate, type QueueContext } from "./queue";
import { emptyQueue } from "./storage";
import {
  bootstrapFixture,
  date,
  ids,
  month,
  tid,
  upsertBody,
} from "./test-fixtures";
import { applyQueue } from "./view";

// The phone's MonthInput (plan 2026-12-09, Task D3): built from the cache
// with the queue applied, it must be the server's input for the same data.
const DEC = month("2026-12");
const TODAY = date("2026-12-10");
const QUEUED = tid(1);

function context(b: BootstrapResponse): QueueContext {
  let n = 0;
  return {
    serverIds: new Set(b.transactions.map((t) => t.id)),
    newId: () => tid(`a${++n}`),
    now: "2026-12-10T09:00:00.000Z",
  };
}

/** The cache with a 42,50 € Courses expense queued today. */
function withQueuedExpense() {
  const b = bootstrapFixture();
  const q = enqueueUpsert(
    emptyQueue(),
    QUEUED,
    upsertBody({ amount: 4250, lineId: ids.lines.courses, description: null }),
    context(b),
  );
  return applyQueue(b, q);
}

describe("monthInputFor", () => {
  it("from the example world's bootstrap, equals buildMonthInput field by field", () => {
    const local = applyQueue(bootstrapFixture(), emptyQueue());
    const input = monthInputFor(local, DEC, TODAY);
    const expected = buildMonthInput(exampleWorld, DEC);
    expect(input).not.toBeNull();
    for (const key of Object.keys(expected) as (keyof MonthInput)[]) {
      expect({ [key]: input?.[key] }).toEqual({ [key]: expected[key] });
    }
    expect(Object.keys(input ?? {}).sort()).toEqual(
      Object.keys(expected).sort(),
    );
  });

  it("holds a queued expense, counting for the month", () => {
    const input = monthInputFor(withQueuedExpense(), DEC, TODAY);
    expect(input?.transactions.find((t) => t.id === QUEUED)).toMatchObject({
      amount: 4250,
      countsFor: DEC,
      lineId: ids.lines.courses,
    });
  });

  it("holds the overrides of queued skips", () => {
    const b = bootstrapFixture();
    const local = applyQueue(b, {
      ...emptyQueue(),
      pending: [
        {
          op: {
            opId: tid("s1"),
            kind: "due.skip",
            body: { lineId: ids.lines.telephone, month: DEC },
          },
          queuedAt: "2026-12-10T09:00:00.000Z",
          attempted: false,
          earlierAttempt: false,
          failure: null,
        },
      ],
    });
    expect(monthInputFor(local, DEC, TODAY)?.overrides).toEqual([
      expect.objectContaining({ lineId: ids.lines.telephone, amount: 0 }),
    ]);
  });

  // Review Focus 1: a week straddling two budget months (start day 5, week
  // Monday 2027-01-04 → Sunday 2027-01-10).
  describe("a week across two budget months", () => {
    /** The cache as fetched on Monday 4 January 2027 (décembre's last day). */
    function cacheOnMonday4(): BootstrapResponse {
      const b = bootstrapFixture();
      b.today = date("2027-01-04");
      b.months = [
        month("2025-12"),
        ...Array.from({ length: 12 }, (_, i) =>
          month(`2026-${String(i + 1).padStart(2, "0")}`),
        ),
      ];
      return b;
    }
    const monday = upsertBody({
      amount: 1000,
      lineId: ids.lines.courses,
      date: date("2027-01-04"),
      description: null,
    });

    it("on Tuesday 5 January, janvier's input holds Monday's row, which counts for décembre", () => {
      const b = cacheOnMonday4();
      const local = applyQueue(
        b,
        enqueueUpsert(emptyQueue(), QUEUED, monday, context(b)),
      );
      const input = monthInputFor(local, month("2027-01"), date("2027-01-05"));
      expect(input?.range).toEqual(
        budgetMonthRange(month("2027-01"), exampleWorld.rules),
      );
      expect(input?.transactions.find((t) => t.id === QUEUED)).toMatchObject({
        date: "2027-01-04",
        countsFor: "2026-12",
      });
    });

    it("on Monday 4 January, décembre's input holds this week's rows counting for janvier", () => {
      const b = cacheOnMonday4();
      const early = upsertBody({
        type: "income",
        amount: 240000,
        lineId: ids.lines.salaire,
        date: date("2027-01-04"),
        countsFor: month("2027-01"),
        description: null,
      });
      const local = applyQueue(
        b,
        enqueueUpsert(emptyQueue(), QUEUED, early, context(b)),
      );
      const input = monthInputFor(local, DEC, date("2027-01-04"));
      expect(input?.transactions.find((t) => t.id === QUEUED)).toMatchObject({
        countsFor: "2027-01",
      });
    });
  });

  it("a past month before the 13 cached ones → null (fetched online)", () => {
    const local = applyQueue(bootstrapFixture(), emptyQueue());
    expect(monthInputFor(local, month("2025-11"), TODAY)).toBeNull();
    expect(monthInputFor(local, month("2025-12"), TODAY)).not.toBeNull();
  });

  it("a future month builds from the plan", () => {
    const local = applyQueue(bootstrapFixture(), emptyQueue());
    const input = monthInputFor(local, month("2027-03"), TODAY);
    expect(input?.month).toBe("2027-03");
    expect(input?.range).toEqual(
      budgetMonthRange(month("2027-03"), exampleWorld.rules),
    );
    expect(input?.lines).toEqual(local.lines);
  });

  it("before setup chose a start day (no rules) → null, never a throw", () => {
    const b: BootstrapResponse = {
      ...bootstrapFixture(),
      months: [],
      rules: [],
      transactions: [],
    };
    expect(monthInputFor(applyQueue(b, emptyQueue()), DEC, TODAY)).toBeNull();
  });

  it("with rules but no cached month yet (setup under way), this month and later build, earlier ones don't", () => {
    const b: BootstrapResponse = {
      ...bootstrapFixture(),
      months: [],
      transactions: [],
    };
    const local = applyQueue(b, emptyQueue());
    expect(monthInputFor(local, DEC, TODAY)?.month).toBe(DEC);
    expect(monthInputFor(local, month("2026-11"), TODAY)).toBeNull();
  });

  // Task E1's golden figures, through the phone's input (turned on after engine-month merged).
  it("leftToSpend(monthInputFor(example bootstrap, 2026-12, 2026-12-10), 2026-12-10).leftToSpend = 78565", () => {
    const local = applyQueue(bootstrapFixture(), emptyQueue());
    const input = monthInputFor(local, DEC, TODAY);
    if (!input) throw new Error("no month input");
    expect(leftToSpend(input, TODAY)).toMatchObject({
      expectedIncome: 258000,
      carriedIn: 1800,
      committed: 151765,
      spent: 29470,
      leftToSpend: 78565,
      // − 27780 still planned; ÷ 26; × 4 ÷ 26
      forecast: 50785,
      perDay: 1953,
      leftThisWeek: 7813,
    });
  });

  it("with a queued 42,50 € Courses expense today, leftToSpend = 74315 (78565 − 4250)", () => {
    const input = monthInputFor(withQueuedExpense(), DEC, TODAY);
    if (!input) throw new Error("no month input");
    expect(leftToSpend(input, TODAY).leftToSpend).toBe(74315);
  });

  it("with Électricité validated at 71,20 € in the queue, committed = 152085 and leftToSpend = 78245", () => {
    const b = bootstrapFixture();
    const q = enqueueValidate(
      emptyQueue(),
      {
        lineId: ids.lines.electricite,
        month: DEC,
        amount: 7120,
        accountId: ids.accounts.compteCourant,
        date: TODAY,
        transactionId: tid(50),
      },
      context(b),
    );
    const input = monthInputFor(applyQueue(b, q), DEC, TODAY);
    if (!input) throw new Error("no month input");
    expect(leftToSpend(input, TODAY)).toMatchObject({
      committed: 152085,
      leftToSpend: 78245,
    });
  });
});

describe("monthFiguresState", () => {
  const input = buildMonthInput(exampleWorld, DEC);
  const summary = { month: DEC } as never;

  it("a cached month is local, whatever the network", () => {
    for (const online of [true, false])
      expect(
        monthFiguresState({ input, loading: false, online, fetched: null }),
      ).toEqual({ input, summary: null, state: "local" });
  });

  it("a month outside the cache, offline → offline (Disponible en ligne)", () => {
    expect(
      monthFiguresState({
        input: null,
        loading: false,
        online: false,
        fetched: null,
      }),
    ).toEqual({ input: null, summary: null, state: "offline" });
  });

  it("online: fetching, then the server's summary, or error", () => {
    const base = { input: null, loading: false, online: true };
    expect(monthFiguresState({ ...base, fetched: null }).state).toBe(
      "fetching",
    );
    expect(
      monthFiguresState({ ...base, fetched: { summary, error: null } }),
    ).toEqual({ input: null, summary, state: "online" });
    expect(
      monthFiguresState({ ...base, fetched: { summary: null, error: "error" } })
        .state,
    ).toBe("error");
    expect(
      monthFiguresState({
        ...base,
        fetched: { summary: null, error: "offline" },
      }).state,
    ).toBe("offline");
  });

  it("a summary already fetched stays shown when the phone goes offline", () => {
    expect(
      monthFiguresState({
        input: null,
        loading: false,
        online: false,
        fetched: { summary, error: null },
      }),
    ).toEqual({ input: null, summary, state: "online" });
  });

  it("first launch, the bootstrap still on its way → fetching", () => {
    expect(
      monthFiguresState({
        input: null,
        loading: true,
        online: true,
        fetched: null,
      }).state,
    ).toBe("fetching");
  });
});
