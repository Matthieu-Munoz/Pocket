// _Historique_ on the seed (accounts.md § Account detail): signed both ways
// for the account or pot it is shown on.
import type { Id, IsoDate, MonthKey } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import type { ActivityWorld } from "@/ui/activity/rows";
import { historyDays, leftoverMonths, movement } from "./history";

const plain = (s: string) => s.replace(/[  ]/g, " ");
const world: ActivityWorld = {
  today: "2026-12-10" as IsoDate,
  rules: W.rules,
  lines: W.lines,
  groups: W.groups,
  accounts: W.accounts,
  pots: W.pots,
  defaultAccountId: W.settings.defaultAccountId,
};
const tx = (id: string) => {
  const found = W.transactions.find((t) => t.id === id);
  if (!found) throw new Error(`no transaction ${id}`);
  return found;
};
const T = X.transactions;

describe("movement", () => {
  it("a transfer into Livret A is + on Livret A, − on Compte courant", () => {
    const t = tx(T.virementVoyage);
    expect(movement(t, { kind: "account", id: X.accounts.livretA })).toEqual({
      cents: 20000,
      sign: "ledger",
    });
    expect(
      movement(t, { kind: "account", id: X.accounts.compteCourant }),
    ).toEqual({ cents: -20000, sign: "ledger" });
    expect(movement(t, { kind: "pot", id: X.pots.voyage })).toEqual({
      cents: 20000,
      sign: "ledger",
    });
  });

  it("an expense goes out", () => {
    expect(
      movement(tx(T.loyer), { kind: "account", id: X.accounts.compteCourant }),
    ).toEqual({ cents: -tx(T.loyer).amount, sign: "ledger" });
  });
});

describe("historyDays", () => {
  it("Livret A: days newest first, Virement depuis Compte courant, +200,00 €", () => {
    const txs = [
      tx(T.virementResteNovembre),
      tx(T.virementVoyage),
      tx(T.virementEpargneGenerale),
    ];
    const days = historyDays(
      txs,
      { kind: "account", id: X.accounts.livretA },
      world,
    );
    expect(days.map((d) => d.label)).toEqual([
      "Lundi 7 décembre",
      "Samedi 5 décembre",
    ]);
    const first = days[1]?.rows.find((r) => r.id === T.virementVoyage);
    expect(first?.primary).toBe("Virement depuis Compte courant");
    expect(first?.cents).toBe(20000);
    expect(plain(first?.label ?? "")).toMatch(
      /^Virement depuis Compte courant, plus 200 euros/,
    );
  });

  it("Compte courant: the same transfer goes out to Voyage", () => {
    const [day] = historyDays(
      [tx(T.virementVoyage)],
      { kind: "account", id: X.accounts.compteCourant },
      world,
    );
    expect(day?.rows[0]?.primary).toBe("Virement vers Voyage");
    expect(day?.rows[0]?.cents).toBe(-20000);
  });
});

describe("a transfer's second line (accounts.md § Account detail)", () => {
  const livret = { kind: "account", id: X.accounts.livretA } as const;
  const courant = { kind: "account", id: X.accounts.compteCourant } as const;
  const leftovers = leftoverMonths(W.pendingTransfers);

  it("names the savings line it settles, or the leftover it moved", () => {
    const days = historyDays(
      [
        tx(T.virementResteNovembre),
        tx(T.virementVoyage),
        tx(T.virementEpargneGenerale),
      ],
      livret,
      world,
      leftovers,
    );
    const rows = days.flatMap((d) => d.rows);
    const second = (id: string) =>
      rows.find((r) => r.id === id)?.secondary ?? null;
    expect(second(T.virementResteNovembre)).toBe("reste de novembre");
    expect(second(T.virementVoyage)).toBe("Voyage");
    expect(second(T.virementEpargneGenerale)).toBe("Épargne générale");
    const reste = rows.find((r) => r.id === T.virementResteNovembre);
    expect(plain(reste?.label ?? "")).toBe(
      "Virement depuis Compte courant, plus 126 euros 40, reste de novembre, lundi 7 décembre.",
    );
  });

  it("without its origin, names the pot it went into", () => {
    const [day] = historyDays([tx(T.virementResteNovembre)], livret, world);
    expect(day?.rows[0]?.secondary).toBe("Voyage");
  });

  it("doesn't repeat the name the first line already says", () => {
    const [day] = historyDays([tx(T.virementVoyage)], courant, world);
    expect(day?.rows[0]?.primary).toBe("Virement vers Voyage");
    expect(day?.rows[0]?.secondary).toBe("");
    const [reste] = historyDays(
      [tx(T.virementResteNovembre)],
      courant,
      world,
      leftovers,
    );
    expect(reste?.rows[0]?.secondary).toBe("reste de novembre");
  });

  it("on the pot itself: the leftover, not its own name again", () => {
    const pot = { kind: "pot", id: X.pots.voyage } as const;
    const days = historyDays(
      [tx(T.virementResteNovembre), tx(T.virementVoyage)],
      pot,
      world,
      leftovers,
    );
    expect(days.map((d) => d.rows[0]?.secondary)).toEqual([
      "reste de novembre",
      "",
    ]);
  });

  it("keeps the description after it", () => {
    const own = { ...tx(T.virementVoyage), description: "Vacances" };
    const [day] = historyDays([own], livret, world);
    expect(day?.rows[0]?.secondary).toBe("Voyage, Vacances");
  });

  it("only a done leftover transfer counts as one", () => {
    expect(leftoverMonths(W.pendingTransfers)).toEqual({
      [T.virementResteNovembre]: "2026-11" as MonthKey,
    } satisfies Record<Id, MonthKey>);
  });
});

describe("the loan's payments (pocket-components § Transaction row)", () => {
  it("shows automatique with the bolt after it, like Activity", () => {
    const [day] = historyDays(
      [tx(T.pretAuto)],
      { kind: "loan", id: X.accounts.pretAuto },
      world,
    );
    expect(day?.rows[0]?.secondary).toBe("Compte courant, automatique");
    expect(day?.rows[0]?.segments).toEqual([
      { text: "Compte courant" },
      { text: "automatique", icon: "bolt" },
    ]);
  });
});

describe("same-day order: Activity's (the list API's newest first)", () => {
  it("date, then created, then id, newest first, whatever the input order", () => {
    const days = historyDays(
      [
        tx(T.virementVoyage),
        tx(T.virementResteNovembre),
        tx(T.virementEpargneGenerale),
      ],
      { kind: "account", id: X.accounts.livretA },
      world,
    );
    expect(days.map((d) => d.rows.map((r) => r.id))).toEqual([
      [T.virementResteNovembre],
      // Both logged at 18:00 on the 5th: the later id first, as the API sends them.
      [T.virementEpargneGenerale, T.virementVoyage],
    ]);
  });
});
