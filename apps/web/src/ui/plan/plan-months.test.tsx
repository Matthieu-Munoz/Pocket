// Plan's horizon: what it opens has an address, so a new tab can too (PL-23).
import {
  type IsoDate,
  type MonthKey,
  monthInputFor,
  planBoard,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlanMonths } from "./plan-months";

const DEC = "2026-12" as MonthKey;
const TODAY = "2026-12-10" as IsoDate;
const board = planBoard(
  monthInputFor(new TestStore(exampleWorld, TODAY).state, DEC),
  TODAY,
);

describe("PlanMonths", () => {
  const html = renderToStaticMarkup(
    <PlanMonths
      month={DEC}
      board={board}
      empty={false}
      onMonth={() => {}}
      changeHref={(id, month) => `/plan?month=${month}&line=${id}`}
      onOpen={() => {}}
      archivesHref="/plan?archived=1"
      compact={false}
    />,
  ).replaceAll("&amp;", "&");

  it("links Abonnements and Lignes archivées", () => {
    expect(html).toMatch(/<a[^>]*href="\/subscriptions"[^>]*>/);
    expect(html).toMatch(/<a[^>]*href="\/plan\?archived=1"[^>]*>/);
  });

  it("a change opens its line on the month it changes (PL-11)", () => {
    const change = board.changes[0];
    if (!change) throw new Error("the example has changes");
    expect(html).toContain(
      `href="/plan?month=${change.month}&line=${change.line.id}"`,
    );
  });
});
