// Setup step 3's pots (setup.md § Step 3): shown the way Comptes does, the
// savings account as the header, its pots nested, _Non attribué_ last.
import type { AccountWithBalance, Cents } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { unassignedOf } from "@/ui/accounts/accounts-view";
import { seedAccountsData } from "@/ui/accounts/seed-data";
import { SavingsPots, setupPots } from "./pot-tile";

const plain = (s: string | null | undefined) =>
  (s ?? "").replace(/[\u00a0\u202f]/g, " ");
const text = (html: string) =>
  plain(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");

const world = seedAccountsData();
const livret = world.accounts.find(
  (a) => a.id === X.accounts.livretA,
) as AccountWithBalance;

describe("setupPots", () => {
  const rows = setupPots(livret, world);

  it("the account leads with its balance and its pot count", () => {
    expect(rows.account.view.name).toBe("Livret A");
    expect(rows.account.view.meta).toBe("Compte épargne, 3 poches");
    expect(plain(rows.account.view.balance)).toBe("6 200,00 €");
  });

  it("its pots in their order, closed by Non attribué 203,32 €", () => {
    expect(rows.pots.map((p) => p.pot.name)).toEqual([
      "Voyage",
      "Épargne générale",
      "Provision assurance auto",
    ]);
    expect(rows.unassigned?.amount).toBe(20332);
  });

  it("each pot with its target line, from its own fields", () => {
    expect(plain(rows.pots[0]?.view.target)).toBe(
      "1 800,00 € sur 3 000 € (objectif juin)",
    );
    expect(rows.pots[1]?.view.bar).toBeNull();
  });

  it("pots over the balance: the last row carries Comptes' sentence, no Non attribué figure (decided at the merge of 7b)", () => {
    const account = { ...livret, balance: 500000 as Cents };
    const over = setupPots(account, world);
    const inside = world.pots.filter(
      (p) => p.accountId === livret.id && p.archivedAt === null,
    );
    expect(over.unassigned).toEqual(unassignedOf(account, inside));
    expect(over.unassigned?.amount).toBeLessThan(0);
    const html = renderToStaticMarkup(
      <SavingsPots account={account} world={world} onOpen={() => {}} />,
    );
    const flat = text(html);
    expect(flat).toContain(plain(over.unassigned?.excess));
    expect(flat).not.toContain("Non attribué");
    expect(flat.lastIndexOf(plain(over.unassigned?.excess))).toBeGreaterThan(
      flat.lastIndexOf("Provision assurance auto"),
    );
  });
});

describe("SavingsPots", () => {
  const html = renderToStaticMarkup(
    <SavingsPots account={livret} world={world} onOpen={() => {}} />,
  );

  it("names the account as a heading, its balance beside it", () => {
    expect(html).toMatch(/<h2[^>]*>Livret A<\/h2>/);
    expect(text(html)).toContain("Compte épargne, 3 poches");
  });

  it("each pot is one button that opens the pot sheet", () => {
    expect(html.match(/<button/g)).toHaveLength(3);
    expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(3);
  });

  it("nested in a list, one balance style, no tile", () => {
    expect(html).toMatch(/<ul[^>]*><li>/);
    expect(html).not.toContain("text-amount-title");
    expect(html).not.toContain("bg-object");
    const amounts = [...html.matchAll(/class="([^"]*text-amount-[^"]*)"/g)];
    for (const [, cls] of amounts) expect(cls).toContain("text-amount-body");
  });

  it("ends with Non attribué", () => {
    const flat = text(html);
    expect(flat).toContain("Non attribué 203,32 €");
    expect(flat.lastIndexOf("Non attribué")).toBeGreaterThan(
      flat.lastIndexOf("Provision assurance auto"),
    );
  });
});
