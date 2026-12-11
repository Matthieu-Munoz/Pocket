// Home's banner as the server draws it (wave 5d): the server can't know what
// ✕ closed, so it keeps the banner's room, invisible, and the page doesn't
// jump when the browser shows it (a click aimed at the hero before then
// landed on the banner).
import type { MonthKey, PendingTransfer } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HomeBanner } from "./home-banner";

const pending = W.pendingTransfers.filter(
  (p) => p.deletedAt === null && p.doneAt === null,
) as PendingTransfer[];
const pots = W.pots.map((p) => ({ id: p.id, name: p.name }));

describe("HomeBanner on the server", () => {
  it("keeps the pending transfers' banner's room, invisible until the browser says", () => {
    const html = renderToStaticMarkup(
      <HomeBanner pending={pending} pots={pots} />,
    );
    expect(html).toContain("à reprendre de la poche Voyage");
    expect(html).toMatch(/^<div class="[^"]*\binvisible\b/);
  });

  it("the month to close too", () => {
    const html = renderToStaticMarkup(
      <HomeBanner
        pending={[]}
        pots={pots}
        monthToClose={"2026-11" as MonthKey}
      />,
    );
    expect(html).toContain("Novembre est terminé");
    expect(html).toMatch(/^<div class="[^"]*\binvisible\b/);
  });

  it("no banner: nothing", () => {
    expect(renderToStaticMarkup(<HomeBanner pending={[]} pots={pots} />)).toBe(
      "",
    );
  });
});
