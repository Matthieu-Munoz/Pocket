// Ported from the service's accounts.test.ts and the account cases of
// pots-and-accounts.test.ts: accounts and the default account.
import { describe, expect, it } from "vitest";
import { CONFLICT_MESSAGES, ERROR_MESSAGES } from "../api/errors";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { inListOrder } from "../views/support";
import { TestStore, txRow } from "../views/testing";

const TODAY = "2026-12-10" as IsoDate;
const A = X.accounts;

const account = (name: string, kind: string, startingBalance = 0) => ({
  name,
  kind: kind as "current",
  startingBalance,
  startingDate: "2026-12-10",
});

const defaultAccount = (s: TestStore) =>
  s.all("settings")[0]?.defaultAccountId ?? null;

describe("account.create and the default account", () => {
  it("the first account becomes the default; a second one doesn't change it", () => {
    const s = new TestStore(null, TODAY);
    const courant = s.ok({
      type: "account.create",
      body: account("Compte courant", "current", 184_250),
    });
    expect(courant).toMatchObject({
      id: expect.any(String),
      name: "Compte courant",
      kind: "current",
      startingBalance: 184_250,
      startingDate: "2026-12-10",
      sortOrder: 0,
      archivedAt: null,
      checkedOn: null,
      createdAt: s.ctx.now,
      updatedAt: s.ctx.now,
    });
    expect(defaultAccount(s)).toBe(courant.id);

    const livret = s.ok({
      type: "account.create",
      body: account("Livret A", "savings", 420_000),
    });
    expect(livret.sortOrder).toBe(1);
    expect(defaultAccount(s)).toBe(courant.id);
  });

  it("a loan account never becomes the default", () => {
    const s = new TestStore(null, TODAY);
    s.ok({
      type: "account.create",
      body: account("Prêt auto", "loan", 600_000),
    });
    expect(defaultAccount(s)).toBeNull();
    const courant = s.ok({
      type: "account.create",
      body: account("Compte courant", "current"),
    });
    expect(defaultAccount(s)).toBe(courant.id);
  });

  it("keeps the client's id and sortOrder; a retry with that id answers the stored row and writes nothing", () => {
    const s = new TestStore(null, TODAY);
    const id = "0193a5b2-7c00-7000-8000-00000000abcd" as Id;
    const created = s.ok({
      type: "account.create",
      body: { ...account("Espèces", "cash"), id, sortOrder: 7 },
    });
    expect(created).toMatchObject({ id, sortOrder: 7 });
    expect(
      s.run({
        type: "account.create",
        body: { ...account("Autre", "current"), id },
      }),
    ).toEqual({ writes: [], result: created, notes: [] });
  });

  it("an invalid body: 400 invalid", () => {
    const s = new TestStore(null, TODAY);
    expect(
      s.run({ type: "account.create", body: account("  ", "current") }),
    ).toMatchObject({ error: "invalid" });
  });
});

describe("account.archive and account.unarchive", () => {
  it("archive sets archivedAt once (repeated keeps the first); unarchive clears it", () => {
    const s = new TestStore(null, TODAY);
    const courant = s.ok({
      type: "account.create",
      body: account("Compte courant", "current"),
    });
    const archived = s.ok({ type: "account.archive", id: courant.id });
    expect(archived.archivedAt).toBe(s.ctx.now);
    s.at("2026-12-11" as IsoDate);
    expect(s.ok({ type: "account.archive", id: courant.id }).archivedAt).toBe(
      archived.archivedAt,
    );
    const back = s.ok({ type: "account.unarchive", id: courant.id });
    expect(back.archivedAt).toBeNull();
    expect(inListOrder(s.all("account")).map((a) => a.id)).toEqual([
      courant.id,
    ]);
  });
});

describe("account.patch", () => {
  it("updates the given fields; an empty patch answers the row and writes nothing", () => {
    const s = new TestStore(null, TODAY);
    const courant = s.ok({
      type: "account.create",
      body: account("Compte courant", "current"),
    });
    const patched = s.ok({
      type: "account.patch",
      id: courant.id,
      body: { name: "Compte joint", startingBalance: 1000 },
    });
    expect(patched).toMatchObject({
      id: courant.id,
      name: "Compte joint",
      startingBalance: 1000,
      kind: "current",
    });
    expect(s.run({ type: "account.patch", id: courant.id, body: {} })).toEqual({
      writes: [],
      result: patched,
      notes: [],
    });
  });

  it("unknown id: 404", () => {
    const s = new TestStore(null, TODAY);
    const id = "0193a5b2-7c00-7000-8000-00000000dead" as Id;
    const nf = { error: "not_found", message: ERROR_MESSAGES.not_found };
    expect(s.run({ type: "account.patch", id, body: { name: "X" } })).toEqual(
      nf,
    );
    expect(s.run({ type: "account.archive", id })).toEqual(nf);
    expect(s.run({ type: "account.unarchive", id })).toEqual(nf);
  });

  it("a savings account holding pots can't become another kind: 409", () => {
    const s = new TestStore(exampleWorld, TODAY);
    expect(
      s.run({
        type: "account.patch",
        id: A.livretA,
        body: { kind: "current" },
      }),
    ).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.potNeedsSavingsAccount,
    });
  });

  it("the default account can't become a loan: 409", () => {
    const s = new TestStore(exampleWorld, TODAY);
    expect(
      s.run({
        type: "account.patch",
        id: A.compteCourant,
        body: { kind: "loan" },
      }),
    ).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.defaultAccountLoan,
    });
  });

  it("a loan with transactions can't become another kind", () => {
    const s = new TestStore(exampleWorld, TODAY);
    s.put(
      "transaction",
      txRow({
        id: "0193a5b2-7c00-7000-8000-00000000beef" as Id,
        type: "adjustment",
        amount: -1000,
        countsFor: "2026-12" as MonthKey,
        accountId: A.pretAuto,
      }),
    );
    expect(
      s.run({
        type: "account.patch",
        id: A.pretAuto,
        body: { kind: "current" },
      }),
    ).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.accountKindLocked,
    });
  });

  it("a non-loan with transactions can't become a loan", () => {
    const s = new TestStore(exampleWorld, TODAY);
    expect(
      s.run({
        type: "account.patch",
        id: A.carteTitresRestaurant,
        body: { kind: "loan" },
      }),
    ).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.accountKindLocked,
    });
  });

  it("a loan that a line still repays can't become another kind", () => {
    const s = new TestStore(exampleWorld, TODAY);
    // Prêt étudiant has no transactions; its line points at it.
    expect(
      s.run({
        type: "account.patch",
        id: A.pretEtudiant,
        body: { kind: "current" },
      }),
    ).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.accountKindLocked,
    });
  });

  it("an account without transactions can; changes within non-loan kinds stay allowed", () => {
    const s = new TestStore(exampleWorld, TODAY);
    const fresh = s.ok({
      type: "account.create",
      body: {
        ...account("Nouveau prêt", "current"),
        startingDate: "2026-12-01",
      },
    });
    expect(
      s.ok({ type: "account.patch", id: fresh.id, body: { kind: "loan" } })
        .kind,
    ).toBe("loan");
    expect(
      s.ok({ type: "account.patch", id: A.especes, body: { kind: "current" } })
        .kind,
    ).toBe("current");
  });

  it("a deleted transaction still counts, as the table's rows do", () => {
    const s = new TestStore(exampleWorld, TODAY);
    const fresh = s.ok({
      type: "account.create",
      body: account("Neuf", "current"),
    });
    const txId = "0193a5b2-7c00-7000-8000-00000000cafe" as Id;
    s.put("transaction", txRow({ id: txId, accountId: fresh.id }));
    s.apply([{ kind: "transaction", id: txId, data: null }]);
    expect(
      s.run({ type: "account.patch", id: fresh.id, body: { kind: "loan" } }),
    ).toMatchObject({ error: "conflict" });
  });
});
