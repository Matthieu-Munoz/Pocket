// Every loading screen draws the real pocket and the real header from its
// first frame (findings ledger RC12; patterns § Loading).
import type { Id, IsoDate } from "@pocket/shared";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AccountsSkeleton as AccountsLoading } from "@/app/(app)/accounts/accounts-skeleton";
import { PlanSkeleton } from "@/app/(app)/plan/plan-skeleton";
import { LocalStoreProvider } from "@/local/react";
import { ActivitySkeleton } from "@/ui/activity/activity-skeleton";
import { HomeSkeleton } from "@/ui/home/home-skeleton";
import { LIST_DETAIL, MONTH_COLUMN } from "@/ui/objects/page-column";
import { SubscriptionsSkeleton } from "@/ui/subscriptions/subscriptions-skeleton";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

const MONTHS =
  /Janvier|Février|Mars|Avril|Mai|Juin|Juillet|Août|Septembre|Octobre|Novembre|Décembre/;

const screens: [string, ReactElement][] = [
  ["Home", <HomeSkeleton key="h" />],
  ["Activité", <ActivitySkeleton key="a" />],
  ["Plan", <PlanSkeleton key="p" />],
];

/** As the E2E suite pins it: 10 December 2026. */
const pinned = (node: ReactElement) =>
  renderToStaticMarkup(
    <LocalStoreProvider
      pocketId={"p" as Id}
      deviceId={"d" as Id}
      pinnedToday={"2026-12-10" as IsoDate}
    >
      {node}
    </LocalStoreProvider>,
  );

describe.each(screens)("%s loading", (_, screen) => {
  const html = pinned(screen);
  it("draws the real Pocket, not a grey shape of its own", () => {
    expect(html).toContain('class="obj-pocket');
    expect(html).not.toMatch(/rounded-b-\[50%_18%\]/);
  });
  it("draws the month header with the month's name as the page's h1", () => {
    expect(html).toMatch(/<header class="month-header /);
    const h1 = /<h1[^>]*>(.*?)<\/h1>/.exec(html)?.[1] ?? "";
    expect(h1).toMatch(MONTHS);
    expect(h1).toContain("Décembre");
  });
  it("a prerender, with no clock, holds the name's place with a block", () => {
    const bare = renderToStaticMarkup(screen);
    const h1 = /<h1[^>]*>(.*?)<\/h1>/.exec(bare)?.[1] ?? "";
    expect(h1).not.toMatch(MONTHS);
    expect(h1).toContain("h-8 w-36");
  });
  it("says it is loading once, quietly", () => {
    expect(html.match(/role="status"/g)).toHaveLength(1);
  });
});

describe("Comptes loading", () => {
  it("draws the real Pocket", () => {
    const html = renderToStaticMarkup(<AccountsLoading />);
    expect(html).toContain('class="obj-pocket');
  });
});

describe("Abonnements loading", () => {
  const html = renderToStaticMarkup(<SubscriptionsSkeleton />);
  it("stands in the screen's own column and list-detail grid", () => {
    expect(html).toContain(`class="${MONTH_COLUMN}"`);
    expect(html).toContain(LIST_DETAIL);
    expect(html).not.toContain("max-w-180");
  });
  it("draws the real Pocket and ForecastHeader's way back to Plan", () => {
    expect(html).toContain('class="obj-pocket');
    expect(html).toMatch(/<a[^>]*href="\/plan"/);
    expect(html).toContain("arrow_back");
  });
  it("says it is loading once, quietly", () => {
    expect(html.match(/role="status"/g)).toHaveLength(1);
  });
});
