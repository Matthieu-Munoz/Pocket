// Every loading screen draws the real pocket and the real header from its
// first frame (findings ledger RC12; patterns § Loading).
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AccountsSkeleton as AccountsLoading } from "@/app/(app)/accounts/accounts-skeleton";
import { PlanSkeleton } from "@/app/(app)/plan/plan-skeleton";
import { ActivitySkeleton } from "@/ui/activity/activity-skeleton";
import { HomeSkeleton } from "@/ui/home/home-skeleton";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

const MONTHS =
  /Janvier|Février|Mars|Avril|Mai|Juin|Juillet|Août|Septembre|Octobre|Novembre|Décembre/;

const screens: [string, ReactElement][] = [
  ["Home", <HomeSkeleton key="h" />],
  ["Activité", <ActivitySkeleton key="a" />],
  ["Plan", <PlanSkeleton key="p" />],
];

describe.each(screens)("%s loading", (_, screen) => {
  const html = renderToStaticMarkup(screen);
  it("draws the real Pocket, not a grey shape of its own", () => {
    expect(html).toContain('class="obj-pocket');
    expect(html).not.toMatch(/rounded-b-\[50%_18%\]/);
  });
  it("draws the month header with the month's name as the page's h1", () => {
    expect(html).toMatch(/<header class="month-header /);
    const h1 = /<h1[^>]*>(.*?)<\/h1>/.exec(html)?.[1] ?? "";
    expect(h1).toMatch(MONTHS);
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
