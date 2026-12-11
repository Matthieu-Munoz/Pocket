// Ported from the service's pots.test.ts and pots-unarchive.test.ts.
import { beforeEach, describe, expect, it } from "vitest";
import { CONFLICT_MESSAGES, ERROR_MESSAGES } from "../api/errors";
import type { Account } from "../domain/accounts";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { archivedFilter, inListOrder } from "../views/support";
import { TestStore } from "../views/testing";

const TODAY = "2026-12-10" as IsoDate;
const unknown = "0193a5b2-7c00-7000-8000-00000000dead" as Id;
const nf = { error: "not_found", message: ERROR_MESSAGES.not_found };

const pot = (accountId: Id, name: string, startingBalance = 0) => ({
  accountId,
  name,
  icon: "beach_access",
  startingBalance,
});

describe("pot.create, pot.patch, pot.archive", () => {
  let s: TestStore;
  let courant: Account;
  let livret: Account;
  const pots = (archived?: boolean) =>
    inListOrder(s.all("pot").filter(archivedFilter(archived)));

  beforeEach(() => {
    s = new TestStore(null, TODAY);
    const body = { startingDate: "2026-12-10" };
    courant = s.ok({
      type: "account.create",
      body: {
        ...body,
        name: "Compte courant",
        kind: "current",
        startingBalance: 184_250,
      },
    });
    livret = s.ok({
      type: "account.create",
      body: {
        ...body,
        name: "Livret A",
        kind: "savings",
        startingBalance: 420_000,
      },
    });
  });

  it("in a current account: 409 Une poche doit être dans un compte épargne", () => {
    expect(
      s.run({ type: "pot.create", body: pot(courant.id, "Vacances") }),
    ).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.potNeedsSavingsAccount,
    });
    expect(pots()).toEqual([]);
  });

  it("in Livret A: created with the defaults", () => {
    const vacances = s.ok({
      type: "pot.create",
      body: pot(livret.id, "Vacances", 85_000),
    });
    expect(vacances).toMatchObject({
      accountId: livret.id,
      name: "Vacances",
      startingBalance: 85_000,
      targetAmount: null,
      targetMonth: null,
      sortOrder: 0,
      archivedAt: null,
    });
    expect(pots()).toEqual([vacances]);
  });

  it("goes last within its account", () => {
    s.ok({ type: "pot.create", body: pot(livret.id, "Vacances") });
    const autre = s.ok({
      type: "account.create",
      body: {
        name: "LDDS",
        kind: "savings",
        startingBalance: 0,
        startingDate: "2026-12-10",
      },
    });
    const ldds = s.ok({ type: "pot.create", body: pot(autre.id, "Voiture") });
    const noel = s.ok({ type: "pot.create", body: pot(livret.id, "Noël") });
    expect(ldds.sortOrder).toBe(0);
    expect(noel.sortOrder).toBe(1);
  });

  it("an unknown account: 404", () => {
    expect(
      s.run({ type: "pot.create", body: pot(unknown, "Vacances") }),
    ).toEqual(nf);
  });

  it("a retry with the client's id answers the stored pot and writes nothing", () => {
    const id = "0193a5b2-7c00-7000-8000-00000000abcd" as Id;
    const first = s.ok({
      type: "pot.create",
      body: { ...pot(livret.id, "Vacances"), id },
    });
    expect(
      s.run({ type: "pot.create", body: { ...pot(livret.id, "Autre"), id } }),
    ).toEqual({ writes: [], result: first, notes: [] });
  });

  it("patches, archives, lists archived", () => {
    const vacances = s.ok({
      type: "pot.create",
      body: pot(livret.id, "Vacances"),
    });
    const patched = s.ok({
      type: "pot.patch",
      id: vacances.id,
      body: { targetAmount: 150_000, targetMonth: "2027-07" },
    });
    expect(patched).toMatchObject({
      targetAmount: 150_000,
      targetMonth: "2027-07",
    });
    const archived = s.ok({ type: "pot.archive", id: vacances.id });
    expect(archived.archivedAt).toBe(s.ctx.now);
    expect(pots()).toEqual([]);
    expect(pots(true).map((p) => p.id)).toEqual([vacances.id]);
  });

  it("unknown id: 404", () => {
    expect(
      s.run({ type: "pot.patch", id: unknown, body: { name: "X" } }),
    ).toEqual(nf);
    expect(s.run({ type: "pot.archive", id: unknown })).toEqual(nf);
  });
});

describe("pot.unarchive (pots-unarchive)", () => {
  const voyage = X.pots.voyage;
  const livretA = X.accounts.livretA;

  it("brings an archived pot back: archivedAt null", () => {
    const s = new TestStore(exampleWorld, TODAY);
    s.ok({ type: "pot.archive", id: voyage });
    expect(s.ok({ type: "pot.unarchive", id: voyage })).toMatchObject({
      id: voyage,
      archivedAt: null,
    });
    expect(s.get("pot", voyage)?.archivedAt).toBeNull();
  });

  it("idempotent: a pot not archived answers the same row, writing nothing", () => {
    const s = new TestStore(exampleWorld, TODAY);
    s.ok({ type: "pot.archive", id: voyage });
    const first = s.ok({ type: "pot.unarchive", id: voyage });
    expect(s.run({ type: "pot.unarchive", id: voyage })).toEqual({
      writes: [],
      result: first,
      notes: [],
    });
  });

  it("an unknown pot: 404 not_found", () => {
    const s = new TestStore(exampleWorld, TODAY);
    expect(s.run({ type: "pot.unarchive", id: unknown })).toEqual(nf);
  });

  it("its account archived: 409 conflict, the pot stays archived; the account back, it works", () => {
    const s = new TestStore(exampleWorld, TODAY);
    s.ok({ type: "pot.archive", id: voyage });
    s.ok({ type: "account.archive", id: livretA });
    expect(s.run({ type: "pot.unarchive", id: voyage })).toEqual({
      error: "conflict",
      message: ERROR_MESSAGES.invalid,
    });
    expect(s.get("pot", voyage)?.archivedAt).not.toBeNull();
    s.ok({ type: "account.unarchive", id: livretA });
    expect(s.ok({ type: "pot.unarchive", id: voyage }).archivedAt).toBeNull();
  });
});
