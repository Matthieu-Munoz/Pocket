// _Historique_ on the seed (accounts.md § Account detail): signed both ways
// for the account or pot it is shown on.
import type { IsoDate } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import type { ActivityWorld } from "@/ui/activity/rows";
import { historyDays, movement } from "./history";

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
    const first = days[1]?.rows[0];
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
