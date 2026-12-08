import type { Cents, MonthKey, PotWithBalance } from "@pocket/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PotTile, potTargetLine } from "./pot-tile";

const DEC = "2026-12" as MonthKey;
const pot = {
  id: "p1",
  name: "Voyage",
  icon: "flight",
  accountId: "a1",
  balance: 180000 as Cents,
  targetAmount: 300000 as Cents,
  targetMonth: "2026-06" as MonthKey,
} as unknown as PotWithBalance;
const plain = (s: string) => s.replace(/[  ]/g, " ");

describe("potTargetLine (pocket-components § Pot tile)", () => {
  it("balance sur target, the month in brackets", () => {
    expect(plain(potTargetLine(pot, DEC) ?? "")).toBe(
      "1 800,00 € sur 3 000 € (objectif juin)",
    );
  });
  it("no month: no brackets; no target: no line", () => {
    expect(plain(potTargetLine({ ...pot, targetMonth: null }, DEC) ?? "")).toBe(
      "1 800,00 € sur 3 000 €",
    );
    expect(potTargetLine({ ...pot, targetAmount: null }, DEC)).toBeNull();
  });
});

describe("PotTile", () => {
  const html = renderToStaticMarkup(
    <PotTile pot={pot} account="Livret A" current={DEC} onOpen={() => {}} />,
  );
  it("is one button that opens the pot sheet", () => {
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toContain('aria-haspopup="dialog"');
  });
  it("names the pot in titleMedium and the account in bodySmall", () => {
    expect(html).toMatch(/text-title-medium[^"]*">Voyage</);
    expect(html).toMatch(/text-body-small[^"]*">Livret A</);
  });
  it("draws a white pocket, no shadow or border", () => {
    expect(html).toContain("bg-object");
    expect(html).not.toMatch(/shadow|class="[^"]*\bborder/);
  });
});
