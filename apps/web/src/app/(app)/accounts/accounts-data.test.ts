// Comptes' data path on the local store (what /accounts renders), on the
// example world with today pinned to 10 December 2026: the bundle as the
// loader read it, each detail's _Historique_, and the details that exist.
import type { Id, IsoDate } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { comptesView } from "@/ui/accounts/accounts-view";
import { accountsScreenData } from "./accounts-data";

const A = exampleIds.accounts;
const P = exampleIds.pots;
const state = stateFromWorld(exampleWorld);
const today = "2026-12-10" as IsoDate;

describe("accountsScreenData", () => {
  it("lists every account with its pots nested, no history without a detail", () => {
    const read = accountsScreenData(state, { today, selection: null });
    expect(read.exists).toBe(true);
    expect(read.history).toEqual([]);
    expect(read.data.current).toBe("2026-12");
    const view = comptesView(read.data);
    const livret = view.accounts.find((a) => a.account.id === A.livretA);
    expect(livret?.pots.map((p) => p.pot.id)).toEqual(
      expect.arrayContaining([P.voyage]),
    );
  });

  it("an account's history: its operations on either side, newest first", () => {
    const read = accountsScreenData(state, {
      today,
      selection: { kind: "account", id: A.livretA },
    });
    expect(read.exists).toBe(true);
    expect(read.history.length).toBeGreaterThan(0);
    for (const tx of read.history) {
      expect([tx.accountId, tx.toAccountId]).toContain(A.livretA);
    }
    const dates = read.history.map((t) => t.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it("a pot's history: only what goes in or out of it", () => {
    const read = accountsScreenData(state, {
      today,
      selection: { kind: "pot", id: P.voyage },
    });
    expect(read.history.length).toBeGreaterThan(0);
    for (const tx of read.history) {
      expect([tx.potId, tx.toPotId]).toContain(P.voyage);
    }
  });

  it("a loan's history: its bill line's payments", () => {
    const read = accountsScreenData(state, {
      today,
      selection: { kind: "loan", id: A.pretAuto },
    });
    expect(read.exists).toBe(true);
    expect(read.history.length).toBeGreaterThan(0);
  });

  it("a detail that isn't an active account, pot or loan doesn't exist", () => {
    const missing = "01939a00-0000-7000-8000-00000000ffff" as Id;
    for (const kind of ["account", "pot", "loan"] as const) {
      expect(
        accountsScreenData(state, { today, selection: { kind, id: missing } })
          .exists,
      ).toBe(false);
    }
    // A loan isn't an account's detail.
    expect(
      accountsScreenData(state, {
        today,
        selection: { kind: "account", id: A.pretAuto },
      }).exists,
    ).toBe(false);
  });
});
