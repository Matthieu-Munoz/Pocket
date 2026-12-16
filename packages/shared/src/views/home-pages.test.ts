// Home's account pages (specs/2026-12-16-home-account-pages-design.md): who
// has a page, what is left on each account, its words and its breakdown.
import { describe, expect, it } from "vitest";
import { CONFLICT_MESSAGES } from "../api/errors";
import { accountSchema } from "../domain/accounts";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import {
  type ExampleWorld,
  exampleWorld as W,
  exampleIds as X,
} from "../fixtures/example-world";
import { ownMonthWorld } from "../fixtures/own-month";
import {
  accountBreakdown,
  accountHeroView,
  type HomeAccount,
  homePageAccounts,
  recapRows,
} from "../ui/home-pages";
import { homeBundle } from "./home";
import { TestStore } from "./testing";

const A = X.accounts;
const TODAY = "2026-12-10" as IsoDate;

function pagesOf(s: TestStore, today = TODAY, month?: MonthKey) {
  const b = homeBundle(s.state, { today, month });
  if (b.kind !== "month") throw new Error("setup");
  return b.accountPages;
}
const of = (list: HomeAccount[] | undefined, id: Id) => {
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
    expect(pagesOf(s)?.pages.map((a) => a.id)).toEqual([A.compteCourant]);
    star(s, A.especes);
    star(s, A.livretA);
    const pages = pagesOf(s);
    expect(pages?.pages.map((a) => a.id)).toEqual([
      A.compteCourant,
      A.livretA,
      A.especes,
    ]);
    expect(pages?.recap.map((a) => a.id)).toEqual([
      A.compteCourant,
      A.carteTitresRestaurant,
      A.especes,
    ]);
  });

  it("none on another month", () => {
    const s = new TestStore(W, TODAY);
    expect(pagesOf(s, TODAY, "2026-11" as MonthKey)).toBeNull();
    expect(pagesOf(s, TODAY, "2027-01" as MonthKey)).toBeNull();
  });

  it("none without a main account, or with nothing but it to show", () => {
    const [main, livret, , cash] = W.accounts;
    if (!main || !livret || !cash) throw new Error("world");
    expect(homePageAccounts(W.accounts, null)).toBeNull();
    expect(homePageAccounts([main, livret], main.id)).toBeNull();
    expect(
      homePageAccounts([main, { ...livret, starred: true }], main.id)?.pages,
    ).toHaveLength(2);
    // Archived: no page and no row, its star kept for later.
    const gone = { ...cash, starred: true, archivedAt: "2026-12-01T00:00:00Z" };
    expect(homePageAccounts([main, gone as typeof cash], main.id)).toBeNull();
  });
});

describe("what is left on an account", () => {
  it("balance + transfers in − the bills and savings still to come", () => {
    const { figures } = of(
      pagesOf(new TestStore(W, TODAY))?.pages,
      A.compteCourant,
    );
    // Électricité 68, Téléphone 15,99, Netflix 13,49, Prêt étudiant 95,
    // Provision 29,17; the Voyage pot owes 180 back.
    expect(figures).toEqual({
      balance: 148235,
      incomeToCome: 0,
      transfersIn: 18000,
      committedToCome: 22165,
      transfersOut: 0,
      left: 144070,
    });
  });

  it("a line with no account is on the main one; an account's line is on it only", () => {
    const none = withLine(W, X.lines.electricite, { defaultAccountId: null });
    expect(
      of(pagesOf(new TestStore(none, TODAY))?.pages, A.compteCourant).figures
        .left,
    ).toBe(144070);
    const onCash = withLine(W, X.lines.electricite, {
      defaultAccountId: A.especes,
    });
    const pages = pagesOf(new TestStore(onCash, TODAY));
    expect(of(pages?.recap, A.compteCourant).figures.left).toBe(150870);
    expect(of(pages?.recap, A.especes).figures.left).toBe(-2800);
  });

  it("a bill a pot pays counts only for what the pot can't cover", () => {
    const paid = withLine(W, X.lines.electricite, {
      paidFromPotId: X.pots.epargneGenerale,
    });
    expect(
      of(pagesOf(new TestStore(paid, TODAY))?.pages, A.compteCourant).figures
        .committedToCome,
    ).toBe(22165 - 6800);
  });

  it("an account with its own month reads it, to its own last day", () => {
    const s = new TestStore(ownMonthWorld(11), TODAY);
    const card = of(pagesOf(s)?.recap, A.carteTitresRestaurant);
    expect(card.until).toBe("2026-12-10");
    expect(of(pagesOf(s)?.recap, A.especes).until).toBe("2027-01-04");
  });
});

describe("the words", () => {
  const NB = " ";
  const page = (left: number, kind: HomeAccount["kind"] = "current") =>
    ({
      id: A.compteCourant,
      name: "Compte courant",
      kind,
      until: "2027-01-04",
      figures: {
        balance: 148235,
        incomeToCome: 0,
        transfersIn: 18000,
        committedToCome: 22165,
        transfersOut: 0,
        left,
      },
    }) as HomeAccount;

  it("a page: name, what is left on the swipe, the balance", () => {
    const view = accountHeroView(page(144070));
    expect(view).toMatchObject({
      title: "Compte courant",
      label: "Reste sur ce compte",
      look: "swipe",
      sentence: null,
      button: null,
      summary: null,
    });
    expect(view.text).toMatch(/^1.440,70.€$/);
    expect(view.status).toMatch(/^Solde 1.482,35.€$/);
    expect(view.spoken).toContain("d’ici le 4 janvier");
  });

  it("short: hatched, with what is missing; zero: on the card", () => {
    const short = accountHeroView(page(-2800));
    expect(short.look).toBe("over");
    expect(short.sentence).toBe(
      `Il manque 28${NB}€ sur ce compte d’ici le 4 janvier.`,
    );
    expect(accountHeroView(page(0))).toMatchObject({
      look: "ink",
      sentence: "Plus rien de libre sur ce compte d’ici le 4 janvier.",
    });
  });

  it("savings: the balance, and no breakdown", () => {
    const view = accountHeroView(page(144070, "savings"));
    expect(view).toMatchObject({
      label: "Solde",
      amount: 148235,
      status: null,
    });
    expect(accountBreakdown(page(144070, "savings"))).toBeNull();
  });

  it("the breakdown leaves out what is 0 and adds up", () => {
    const rows = accountBreakdown(page(144070))?.rows ?? [];
    expect(rows.map((r) => r.key)).toEqual([
      "balance",
      "transfersIn",
      "committed",
      "left",
    ]);
    const parts = rows.slice(0, -1).reduce((sum, r) => sum + r.amount, 0);
    expect(parts).toBe(rows.at(-1)?.amount);
  });

  it("the recap's rows say what is left on each", () => {
    const rows = recapRows({ pages: [], recap: [page(144070)] });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "Compte courant", amount: 144070 });
  });
});
