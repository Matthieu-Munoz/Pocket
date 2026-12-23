import { afterEach, describe, expect, it, vi } from "vitest";
import { bootstrapFixture, date, ids, month, tid } from "@/data/test-fixtures";
import { live, mount } from "@/test/live-render";
import { SIGNED_IN_ROUTES } from "../account/routes";
import {
  type ActivityFilters,
  filterTransactions,
  NO_FILTERS,
  searchContext,
} from "./filters";
import { useSessionFilters, useSessionSearchOpen } from "./session";

const nav = vi.hoisted(() => ({
  params: {} as Record<string, string | string[] | undefined>,
  back: vi.fn(),
  replace: vi.fn(),
  redirect: vi.fn(),
  stacked: true,
}));
vi.mock("expo-router", () => ({
  router: {
    back: nav.back,
    replace: nav.replace,
    canGoBack: () => nav.stacked,
  },
  useLocalSearchParams: () => nav.params,
  Redirect: ({ href }: { href: string }) => {
    nav.redirect(href);
    return null;
  },
}));
vi.mock("react-native", () =>
  import("@/test/native-host").then((m) => m.reactNative),
);
vi.mock("react-native-gesture-handler", async () => ({
  GestureHandlerRootView: (await import("@/test/native-host")).View,
}));
vi.mock("@/data/today", () => ({ deviceToday: () => "2026-12-10" }));
vi.mock("../home/store-data", () => ({
  useStoreData: () => ({ data: bootstrapFixture() }),
}));
vi.mock("../system/Screen", async () => ({
  Screen: (await import("@/test/native-host")).View,
}));
vi.mock("../system/Button", () => ({ Button: () => null }));
vi.mock("../plan/pocket-store", () => ({ retryOpen: vi.fn() }));
vi.mock("../pocket/EmptyState", () => ({ EmptyState: () => null }));
vi.mock("./ActivitySkeleton", () => ({ ActivitySkeleton: () => null }));
type Search = {
  filters: ActivityFilters;
  onFilters: (f: ActivityFilters) => void;
  onClose: () => void;
};
let search: Search;
vi.mock("./SearchView", () => ({
  SearchView: (props: Search) => {
    search = props;
    return null;
  },
}));
const { default: HistoryRoute } = await import("@/app/activity/history");
let previous: ReturnType<typeof useSessionFilters>;
let opened: ReturnType<typeof useSessionSearchOpen>;
function Tab() {
  previous = useSessionFilters();
  opened = useSessionSearchOpen();
  return null;
}

afterEach(() => {
  nav.params = {};
  nav.stacked = true;
  vi.clearAllMocks();
});

describe("Rapports → Activité", () => {
  it.each(["fixed", "everyday", "saved", "unplanned"] as const)(
    "filters %s across history or by counted month, preserving tab search",
    async (report) => {
      const tab = await mount(<Tab />);
      const initial = { ...NO_FILTERS, query: "courses" };
      await live(() => {
        previous[1](initial);
        opened[1](true);
      });
      const data = bootstrapFixture();
      const base = data.transactions.find(
        (t) => t.id === ids.transactions.croquettes,
      );
      if (!base) throw new Error("Missing expense");
      const lineId = report === "unplanned" ? null : ids.lines.courses;
      const match = { ...base, lineId, countsFor: month("2026-10") };
      const other = { ...match, id: tid(22), countsFor: month("2026-12") };
      const unrelated = { ...match, id: tid(23), lineId: ids.lines.pretAuto };
      const matches = () =>
        filterTransactions(
          [match, other, unrelated],
          search.filters,
          searchContext(data),
        ).results;
      try {
        for (const reading of [true, false]) {
          nav.params = {
            report,
            ...(reading ? { month: "2026-10" } : {}),
            ...(lineId ? { lines: [ids.lines.sorties, lineId].join(",") } : {}),
          };
          const screen = await mount(<HistoryRoute />);
          try {
            expect(search.filters.report).toEqual({
              bar: report,
              month: reading ? "2026-10" : null,
            });
            expect(matches()).toEqual(reading ? [match] : [match, other]);
            await live(() =>
              search.onFilters({ ...search.filters, query: "absent" }),
            );
            expect(matches()).toEqual([]);
            await live(() =>
              search.onFilters({ ...search.filters, query: "" }),
            );
            expect(matches()).toEqual(reading ? [match] : [match, other]);
            await live(search.onClose);
            expect(previous[0]).toBe(initial);
            expect(opened[0]).toBe(true);
          } finally {
            await screen.unmount();
          }
        }
        expect(nav.back).toHaveBeenCalledTimes(2);
      } finally {
        await live(() => {
          previous[1](NO_FILTERS);
          opened[1](false);
        });
        await tab.unmount();
      }
    },
  );
  it("a figure over every month shown keeps older operations out (HZ-33)", async () => {
    const data = bootstrapFixture();
    const base = data.transactions.find(
      (t) => t.id === ids.transactions.croquettes,
    );
    if (!base) throw new Error("Missing expense");
    const lineId = ids.lines.courses;
    const at = (n: number, m: string) => ({
      ...base,
      id: tid(n),
      lineId,
      countsFor: month(m),
    });
    const [before, first] = [at(31, "2025-12"), at(32, "2026-01")];
    for (const params of [
      { report: "everyday", lines: lineId, since: "2026-01" },
      { line: lineId, since: "2026-01" },
    ]) {
      nav.params = params;
      const screen = await mount(<HistoryRoute />);
      expect(
        filterTransactions([before, first], search.filters, searchContext(data))
          .results,
      ).toEqual([first]);
      await screen.unmount();
    }
  });
  it("never broadens an empty savings bar to the entire ledger", async () => {
    nav.params = { report: "saved" };
    const screen = await mount(<HistoryRoute />);
    const data = bootstrapFixture();
    expect(
      filterTransactions(data.transactions, search.filters, searchContext(data))
        .results,
    ).toEqual([]);
    await screen.unmount();
  });
  it.each([
    { report: "unknown" },
    { report: "saved", month: "invalid" },
    { report: "fixed", lines: "invalid" },
    { report: "unplanned", line: ids.lines.courses },
  ])("rejects malformed or mixed reports (%o)", async (params) => {
    nav.params = params;
    const screen = await mount(<HistoryRoute />);
    expect(nav.redirect).toHaveBeenCalledWith("/reports");
    await screen.unmount();
  });
});

describe("Comptes → Activité", () => {
  it("registers the filtered route inside the signed-in stack", () => {
    expect(SIGNED_IN_ROUTES).toContain("activity/history");
  });

  it.each([
    {
      kind: "account",
      field: "accounts",
      id: ids.accounts.livretA,
      row: ids.transactions.virementVoyage,
    },
    {
      kind: "pot",
      field: "pots",
      id: ids.pots.voyage,
      row: ids.transactions.billetsDeTrain,
    },
    {
      kind: "line",
      field: "lines",
      id: ids.lines.pretAuto,
      row: ids.transactions.pretAuto,
    },
  ])(
    "an isolated search for $kind sees past and current months and leaves the prior search intact",
    async ({ kind, field, id, row }) => {
      const tab = await mount(<Tab />);
      const initial: ActivityFilters = {
        ...NO_FILTERS,
        query: "courses",
        period: "thisMonth",
        tags: [ids.tags.anniversaireLea],
      };
      await live(() => {
        previous[1](initial);
        opened[1](true);
      });
      nav.params = { [kind]: [id] };
      const screen = await mount(<HistoryRoute />);
      try {
        expect(search.filters).toEqual({ ...NO_FILTERS, [field]: [id] });
        const data = bootstrapFixture();
        const current = data.transactions.find((t) => t.id === row);
        if (!current) throw new Error("Missing example operation");
        const old = {
          ...current,
          id: tid(30),
          date: date("2024-01-08"),
          countsFor: null,
        };
        const { results } = filterTransactions(
          [...data.transactions, old],
          search.filters,
          searchContext(data),
        );
        expect(results).toContain(current);
        expect(results).toContain(old);
        expect(results.some((t) => t.id === ids.transactions.croquettes)).toBe(
          false,
        );
        await live(() => search.onFilters({ ...NO_FILTERS, query: "train" }));
        // A store update, or returning from a transaction, keeps local edits.
        await screen.rerender(<HistoryRoute />);
        expect(search.filters.query).toBe("train");
        await live(search.onClose);
        expect(nav.back).toHaveBeenCalledOnce();
        expect(nav.replace).not.toHaveBeenCalled();
        expect(previous[0]).toBe(initial);
        expect(opened[0]).toBe(true);
      } finally {
        await screen.unmount();
        await live(() => {
          previous[1](NO_FILTERS);
          opened[1](false);
        });
        await tab.unmount();
      }
    },
  );

  it("a fresh stack has a way back to Comptes", async () => {
    nav.params = { account: ids.accounts.compteCourant };
    nav.stacked = false;
    const screen = await mount(<HistoryRoute />);
    try {
      await live(search.onClose);
      expect(nav.replace).toHaveBeenCalledWith("/accounts");
    } finally {
      await screen.unmount();
    }
  });

  it.each([
    {},
    { pot: "invalid" },
    { line: ids.lines.pretAuto, pot: ids.pots.voyage },
  ])(
    "an incomplete or ambiguous address falls back to Comptes (%o)",
    async (params) => {
      nav.params = params;
      const screen = await mount(<HistoryRoute />);
      expect(nav.redirect).toHaveBeenCalledWith("/accounts");
      await screen.unmount();
    },
  );
});
