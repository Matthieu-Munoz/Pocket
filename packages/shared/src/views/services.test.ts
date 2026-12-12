// The services' reads over the local state against the server's JSON on the
// seeded database (fixtures/services.json: the web services run once on
// `insertBaselineWorld`, today 10 December 2026; lane commands-plan, P3).
import { describe, expect, it } from "vitest";
import type { TransactionsListQuery } from "../api/transactions";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { stateFromWorld } from "../fixtures/state-from-world";
import { closePreviewOf } from "./close";
import fixture from "./fixtures/services.json";
import { searchTransactions } from "./search";
import {
  allPendingTransfersOf,
  getTransactionOf,
  listAccountsOf,
  listCarriedIntoOf,
  listGroupsOf,
  listLinesOf,
  listMonthOverridesOf,
  listMonthsOf,
  listPendingTransfersOf,
  listPotsOf,
  listTagsOf,
  monthSummaryOf,
  settingsResponseOf,
  subscriptionsOf,
  transactionsForMonthsOf,
  transactionsOnInstalmentLinesOf,
} from "./services";
import { rulesOf } from "./support";
import { logAutomaticForTest, TestStore } from "./testing";

const today = fixture.today as IsoDate;
const state = stateFromWorld(W);
const m = (k: string) => k as MonthKey;
/** Through JSON, as the server answers. */
const json = <T>(v: T): unknown => JSON.parse(JSON.stringify(v));

describe("the services' reads equal the server's on the seeded database", () => {
  it("settings and rules", () => {
    expect(json(settingsResponseOf(state))).toEqual(fixture.settings);
  });

  it("groups, lines and overrides, accounts and pots with balances, tags", () => {
    expect(json(listGroupsOf(state))).toEqual(fixture.groups);
    expect(json(listGroupsOf(state, { archived: true }))).toEqual(
      fixture.archivedGroups,
    );
    expect(json(listLinesOf(state))).toEqual(fixture.lines);
    expect(json(listLinesOf(state, { archived: true }))).toEqual(
      fixture.archivedLines,
    );
    expect(json(listAccountsOf(state))).toEqual(fixture.accounts);
    expect(json(listAccountsOf(state, { archived: true }))).toEqual(
      fixture.archivedAccounts,
    );
    expect(json(listPotsOf(state))).toEqual(fixture.pots);
    expect(json(listPotsOf(state, { archived: true }))).toEqual(
      fixture.archivedPots,
    );
    expect(json(listTagsOf(state))).toEqual(fixture.tags);
  });

  it("months, summaries, carries and overrides", () => {
    expect(json(listMonthsOf(state, today))).toEqual(fixture.months);
    for (const [month, summary] of Object.entries(fixture.summaries)) {
      expect(json(monthSummaryOf(state, m(month), today)), month).toEqual(
        summary,
      );
    }
    for (const [month, carried] of Object.entries(fixture.carriedInto)) {
      expect(json(listCarriedIntoOf(state, m(month))), month).toEqual(carried);
    }
    expect(json(listMonthOverridesOf(state, m("2026-12")))).toEqual(
      fixture.monthOverrides["2026-12"],
    );
  });

  it("transactions and pending transfers", () => {
    const rules = rulesOf(state);
    expect(json(transactionsForMonthsOf(state, [m("2026-12")], rules))).toEqual(
      fixture.decembre,
    );
    expect(json(transactionsOnInstalmentLinesOf(state))).toEqual(
      fixture.instalmentTransactions,
    );
    expect(json(getTransactionOf(state, X.transactions.cadeaux as Id))).toEqual(
      fixture.transaction,
    );
    expect(json(listPendingTransfersOf(state))).toEqual(
      fixture.pendingTransfers,
    );
    expect(json(allPendingTransfersOf(state))).toEqual(
      fixture.allPendingTransfers,
    );
  });

  it("every list and search query, both pages", () => {
    for (const { query, first, next } of fixture.lists) {
      const page = searchTransactions(state, query as TransactionsListQuery);
      expect(json(page), JSON.stringify(query)).toEqual(first);
      if (next && "nextCursor" in page && page.nextCursor) {
        const more = searchTransactions(state, {
          ...(query as TransactionsListQuery),
          cursor: page.nextCursor,
        });
        expect(json(more), `${JSON.stringify(query)} page 2`).toEqual(next);
      }
    }
  });

  it("subscriptions and the close previews", () => {
    expect(json(subscriptionsOf(state, today))).toEqual(fixture.subscriptions);
    expect(json(closePreviewOf(state, m("2026-11"), today))).toEqual(
      fixture.closePreview["2026-11"],
    );
    // The server logs the automatic entries due by 6 January first, as the store will.
    const later = new TestStore(W, "2027-01-06" as IsoDate);
    logAutomaticForTest(later, "2027-01-06" as IsoDate);
    const dec = json(
      closePreviewOf(later.state, m("2026-12"), "2027-01-06" as IsoDate),
    );
    expect(dec).toEqual({
      ...fixture.closePreview["2026-12"],
      lines: fixture.closePreview["2026-12"].lines.map((l) => ({
        ...l,
        ...("transactionId" in l && l.transactionId
          ? { transactionId: expect.any(String) }
          : {}),
      })),
    });
  });
});
