// The accounts Home shows (home.md): which ones, in what order, and what is
// left on each at its own last day.
import { describe, expect, it } from "vitest";
import { CONFLICT_MESSAGES } from "../api/errors";
import { accountSchema } from "../domain/accounts";
import type { Id, IsoDate } from "../domain/primitives";
import { accountsLeft } from "../engine/account-left";
import { accountRules } from "../engine/account-months";
import { budgetMonthOf, budgetMonthRange } from "../engine/calendar";
import {
  type ExampleWorld,
  exampleWorld as W,
  exampleIds as X,
} from "../fixtures/example-world";
import { ownMonthWorld } from "../fixtures/own-month";
import { homePageAccounts } from "../ui/home-pages";
import { homeBundle } from "./home";
import { monthInputWithRules } from "./month-input";
import { TestStore } from "./testing";

const A = X.accounts;
const TODAY = "2026-12-10" as IsoDate;

/** The accounts Home shows, each with what is left on it and its own last day. */
function pagesOf(s: TestStore, today = TODAY) {
  const b = homeBundle(s.state, { today });
  if (b.kind !== "month") throw new Error("setup");
  const input = monthInputWithRules(s.state, b.rules, b.info.month);
  const shown = homePageAccounts(b.accounts, b.defaultAccountId);
  const left = accountsLeft(input, b.accounts, b.defaultAccountId, b.summary);
  const read = (account: (typeof b.accounts)[number]) => {
    const own = accountRules(account, b.rules);
    const figures = left.get(account.id);
    if (!figures) throw new Error(`nothing left for ${account.name}`);
    return {
      id: account.id,
      until: budgetMonthRange(budgetMonthOf(today, own), own).end,
      figures,
    };
  };
  return { pages: shown?.pages.map(read), recap: shown?.recap.map(read) };
}
type Read = NonNullable<ReturnType<typeof pagesOf>["pages"]>;
const of = (list: Read | undefined, id: Id) => {
  const found = list?.find((a) => a.id === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
};
const star = (s: TestStore, id: Id, starred = true) =>
  s.ok({ type: "account.star", id, body: { starred } });
/** The world with one line changed. */
const withLine = (
  world: ExampleWorld,
  id: Id,
  change: Partial<ExampleWorld["lines"][number]>,
): ExampleWorld => ({
  ...world,
  lines: world.lines.map((l) => (l.id === id ? { ...l, ...change } : l)),
});

describe("account.star", () => {
  it("stars, writes nothing when already so, and refuses a loan", () => {
    const s = new TestStore(W, TODAY);
    expect(star(s, A.especes).starred).toBe(true);
    expect(star(s, A.especes).starred).toBe(true);
    expect(star(s, A.especes, false).starred).toBe(false);
    expect(
      s.run({ type: "account.star", id: A.pretAuto, body: { starred: true } }),
    ).toMatchObject({ error: "conflict", message: CONFLICT_MESSAGES.loanStar });
  });

  it("an account from before the star reads as not starred", () => {
    const { starred: _, ...old } = W.accounts[0] as (typeof W.accounts)[number];
    expect(accountSchema.parse(old).starred).toBe(false);
  });
});

describe("the pages", () => {
  it("the main account, then the starred ones in list order; every everyday account in the recap", () => {
    const s = new TestStore(W, TODAY);
    expect(pagesOf(s).pages?.map((a) => a.id)).toEqual([A.compteCourant]);
    star(s, A.especes);
    star(s, A.livretA);
    const pages = pagesOf(s);
    expect(pages.pages?.map((a) => a.id)).toEqual([
      A.compteCourant,
      A.livretA,
      A.especes,
    ]);
    expect(pages.recap?.map((a) => a.id)).toEqual([
      A.compteCourant,
      A.carteTitresRestaurant,
      A.especes,
    ]);
  });

  it("a single account is visible, even without a main one", () => {
    const [main, livret, , cash] = W.accounts;
    if (!main || !livret || !cash) throw new Error("world");
    expect(homePageAccounts(W.accounts, null)?.pages).toEqual([main]);
    expect(homePageAccounts([main, livret], main.id)?.pages).toEqual([main]);
    expect(
      homePageAccounts([main, { ...livret, starred: true }], main.id)?.pages,
    ).toHaveLength(2);
    // Archived: no page and no row, its star kept for later.
    const gone = { ...cash, starred: true, archivedAt: "2026-12-01T00:00:00Z" };
    expect(
      homePageAccounts([main, gone as typeof cash], main.id)?.recap,
    ).toEqual([main]);
  });
});

describe("what is left on an account", () => {
  it("balance plus transfers less bills, savings and remaining flexible spending", () => {
    const { figures } = of(
      pagesOf(new TestStore(W, TODAY)).pages,
      A.compteCourant,
    );
    // Électricité 68, Téléphone 15,99, Netflix 13,49, Prêt étudiant 95,
    // Provision 29,17; the Voyage pot owes 180 back.
    expect(figures).toMatchObject({
      balance: 148235,
      incomeToCome: 0,
      transfersIn: 18000,
      committedToCome: 22165,
      transfersOut: 0,
      remaining: 18710,
      left: 125360,
    });
  });

  it("a line with no account is on the main one; an account's line is on it only", () => {
    const none = withLine(W, X.lines.electricite, { defaultAccountId: null });
    expect(
      of(pagesOf(new TestStore(none, TODAY)).pages, A.compteCourant).figures
        .left,
    ).toBe(125360);
    const onCash = withLine(W, X.lines.electricite, {
      defaultAccountId: A.especes,
    });
    const pages = pagesOf(new TestStore(onCash, TODAY));
    expect(of(pages.recap, A.compteCourant).figures.left).toBe(132160);
    expect(of(pages.recap, A.especes).figures.left).toBe(-2800);
  });

  it("a bill a pot pays counts only for what the pot can't cover", () => {
    const paid = withLine(W, X.lines.electricite, {
      paidFromPotId: X.pots.epargneGenerale,
    });
    expect(
      of(pagesOf(new TestStore(paid, TODAY)).pages, A.compteCourant).figures
        .committedToCome,
    ).toBe(22165 - 6800);
  });

  it("an account with its own month reads it, to its own last day", () => {
    const s = new TestStore(ownMonthWorld(11), TODAY);
    const card = of(pagesOf(s).recap, A.carteTitresRestaurant);
    expect(card.until).toBe("2026-12-10");
    expect(of(pagesOf(s).recap, A.especes).until).toBe("2027-01-04");
  });
});

describe("savings accounts", () => {
  it("savings include receipts into pots and repayments", () => {
    const s = new TestStore(W, TODAY);
    star(s, A.livretA);
    const a = of(pagesOf(s).pages, A.livretA);
    expect(a.figures).toMatchObject({
      balance: 620000,
      transfersIn: 2917,
      transfersOut: 18000,
      left: 604917,
    });
  });
  it("settling a repayment moves both balances and neither projection", () => {
    const s = new TestStore(W, TODAY);
    star(s, A.livretA);
    const b = homeBundle(s.state, { today: TODAY });
    if (b.kind !== "month" || !b.pendingTransfers[0])
      throw Error("missing transfer");
    s.ok({
      type: "transfer.done",
      id: b.pendingTransfers[0].id,
      body: { date: TODAY },
    });
    const pages = pagesOf(s).pages;
    expect(of(pages, A.livretA).figures).toMatchObject({
      balance: 602000,
      transfersOut: 0,
      left: 604917,
    });
    expect(of(pages, A.compteCourant).figures).toMatchObject({
      balance: 166235,
      transfersIn: 0,
      left: 125360,
    });
  });
});
