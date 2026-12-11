// _Comptes archivés_ with archived pots nested under their account (Phase 6
// plan, Open questions 1; accounts.md § States; the audit's A1).
import type { AccountWithBalance, PotWithBalance } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  archivedAccountEntries,
  archivedPotView,
  unarchivePotSteps,
} from "./archived-model";

const NBSP = " ";
const ARCHIVED = "2026-11-20T10:00:00.000Z";
const account = (id: string, archived: boolean) =>
  ({
    id,
    name: id,
    kind: "savings",
    archivedAt: archived ? ARCHIVED : null,
    balance: 0,
  }) as unknown as AccountWithBalance;
const pot = (id: string, accountId: string, archived: boolean, balance = 0) =>
  ({
    id,
    name: id,
    accountId,
    icon: "flight",
    archivedAt: archived ? ARCHIVED : null,
    balance,
  }) as unknown as PotWithBalance;

describe("archivedAccountEntries", () => {
  const accounts = [
    account("Livret A", false),
    account("Vieux livret", true),
    account("LDDS", false),
  ];
  const pots = [
    pot("Voyage", "Livret A", true),
    pot("Vélo", "Livret A", false),
    pot("Travaux", "Vieux livret", true),
    pot("Noël", "Vieux livret", false),
  ];

  it("lists archived accounts and active ones holding archived pots, in Comptes' order", () => {
    const entries = archivedAccountEntries(accounts, pots);
    expect(entries.map((e) => [e.account.name, e.archived])).toEqual([
      ["Livret A", false],
      ["Vieux livret", true],
    ]);
  });

  it("nests only the archived pots", () => {
    const [livret, vieux] = archivedAccountEntries(accounts, pots);
    expect(livret?.pots.map((p) => p.name)).toEqual(["Voyage"]);
    expect(vieux?.pots.map((p) => p.name)).toEqual(["Travaux"]);
  });

  it("is empty with nothing archived", () => {
    expect(
      archivedAccountEntries(
        [account("Livret A", false)],
        [pot("Vélo", "Livret A", false)],
      ),
    ).toEqual([]);
  });
});

describe("archivedPotView", () => {
  it("reads _Archivée_ with its balance, muted", () => {
    expect(archivedPotView(pot("Voyage", "Livret A", true, 120000))).toEqual({
      name: "Voyage",
      meta: "Archivée",
      balance: `1 200,00${NBSP}€`,
      spoken: "Poche Voyage, solde 1200 euros, archivée.",
      unarchiveLabel: "Désarchiver Voyage",
    });
  });
});

describe("unarchivePotSteps", () => {
  it("brings an archived account back before its pot (the server refuses it otherwise)", () => {
    expect(unarchivePotSteps(account("Vieux livret", true))).toEqual([
      "account",
      "pot",
    ]);
    expect(unarchivePotSteps(account("Livret A", false))).toEqual(["pot"]);
  });
});
