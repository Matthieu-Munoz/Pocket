// accountsBundle on the example world: load-accounts.ts's reads
// (fixtures/services.json) and Comptes' Livret A split.
import { describe, expect, it } from "vitest";
import type { IsoDate } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { stateFromWorld } from "../fixtures/state-from-world";
import { accountsBundle } from "./accounts";
import fixture from "./fixtures/services.json";

const today = fixture.today as IsoDate;
const json = <T>(v: T): unknown => JSON.parse(JSON.stringify(v));
const b = accountsBundle(stateFromWorld(W), { today });

describe("accountsBundle", () => {
  it("on stateFromWorld(exampleWorld) equals load-accounts.ts's reads on the seeded database", () => {
    const byOrder = <T extends { archivedAt: string | null }>(rows: T[]) =>
      rows.filter((r) => r.archivedAt === null);
    expect(json(byOrder(b.accounts))).toEqual(fixture.accounts);
    expect(json(byOrder(b.pots))).toEqual(fixture.pots);
    expect(json(b.pending)).toEqual(fixture.pendingTransfers.transfers);
    expect(json(b.groups)).toEqual(fixture.groups);
    expect(b).toMatchObject({
      current: "2026-12",
      closed: W.closes.filter((c) => c.reopenedAt === null).map((c) => c.month),
      defaultAccountId: X.accounts.compteCourant,
    });
    expect(Object.keys(b.paces).sort()).toEqual(
      fixture.pots.map((p) => p.id).sort(),
    );
    expect(Object.keys(b.loans).sort()).toEqual(
      fixture.accounts
        .filter((a) => a.kind === "loan")
        .map((a) => a.id)
        .sort(),
    );
    expect(b.leftovers).toEqual({
      [X.transactions.virementResteNovembre]: "2026-11",
    });
  });

  it("fed to Comptes: Livret A 620000 = Voyage 180000 + Épargne générale 408000 + Provision assurance auto 11668 + Non attribué 20332", () => {
    const livret = b.accounts.find((a) => a.id === X.accounts.livretA);
    expect(livret?.balance).toBe(620000);
    const pots = b.pots.filter(
      (p) => p.accountId === X.accounts.livretA && p.archivedAt === null,
    );
    const byName = Object.fromEntries(pots.map((p) => [p.name, p.balance]));
    expect(byName).toEqual({
      Voyage: 180000,
      "Épargne générale": 408000,
      "Provision assurance auto": 11668,
    });
    const assigned = pots.reduce((s, p) => s + p.balance, 0);
    expect((livret?.balance ?? 0) - assigned).toBe(20332);
  });
});
