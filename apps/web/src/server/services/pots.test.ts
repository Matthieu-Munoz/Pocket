// Pots (plan Task A3).
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { type Account, newId } from "@pocket/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAccount } from "./accounts";
import { archivePot, createPot, listPots, patchPot } from "./pots";

let t: TestDb;
let courant: Account;
let livret: Account;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await t.db.execute(sql`delete from ${schema.settings}`);
  await t.db.execute(sql`delete from ${schema.pots}`);
  await t.db.execute(sql`delete from ${schema.accounts}`);
  courant = await createAccount(t.db, {
    name: "Compte courant",
    kind: "current",
    startingBalance: 184_250,
    startingDate: "2026-12-10",
  });
  livret = await createAccount(t.db, {
    name: "Livret A",
    kind: "savings",
    startingBalance: 420_000,
    startingDate: "2026-12-10",
  });
});

const pot = (accountId: string, name: string, startingBalance = 0) => ({
  accountId,
  name,
  icon: "beach_access",
  startingBalance,
});

describe("createPot", () => {
  it("in a current account: 409 Une poche doit être dans un compte épargne", async () => {
    await expect(
      createPot(t.db, pot(courant.id, "Vacances")),
    ).rejects.toMatchObject({
      status: 409,
      code: "conflict",
      message: "Une poche doit être dans un compte épargne",
    });
    expect(await listPots(t.db, {})).toEqual([]);
  });

  it("in Livret A: created, listed with balance = starting balance and owedBack 0", async () => {
    const vacances = await createPot(t.db, pot(livret.id, "Vacances", 85_000));
    expect(vacances).toMatchObject({
      accountId: livret.id,
      name: "Vacances",
      startingBalance: 85_000,
      targetAmount: null,
      targetMonth: null,
      sortOrder: 0,
      archivedAt: null,
    });
    const list = await listPots(t.db, {});
    expect(list).toEqual([{ ...vacances, balance: 85_000, owedBack: 0 }]);
  });

  it("goes last within its account", async () => {
    await createPot(t.db, pot(livret.id, "Vacances"));
    const autre = await createAccount(t.db, {
      name: "LDDS",
      kind: "savings",
      startingBalance: 0,
      startingDate: "2026-12-10",
    });
    const ldds = await createPot(t.db, pot(autre.id, "Voiture"));
    const noel = await createPot(t.db, pot(livret.id, "Noël"));
    expect(ldds.sortOrder).toBe(0);
    expect(noel.sortOrder).toBe(1);
  });

  it("an unknown account: 404", async () => {
    await expect(
      createPot(t.db, pot(newId(), "Vacances")),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("patchPot and archivePot", () => {
  it("patches, archives, lists archived", async () => {
    const vacances = await createPot(t.db, pot(livret.id, "Vacances"));
    const patched = await patchPot(t.db, vacances.id, {
      targetAmount: 150_000,
      targetMonth: "2027-07",
    });
    expect(patched).toMatchObject({
      targetAmount: 150_000,
      targetMonth: "2027-07",
    });
    const archived = await archivePot(t.db, vacances.id);
    expect(archived.archivedAt).toEqual(expect.any(String));
    expect(await listPots(t.db, {})).toEqual([]);
    expect((await listPots(t.db, { archived: true })).map((p) => p.id)).toEqual(
      [vacances.id],
    );
  });

  it("unknown id: 404", async () => {
    await expect(patchPot(t.db, newId(), { name: "X" })).rejects.toMatchObject({
      status: 404,
    });
    await expect(archivePot(t.db, newId())).rejects.toMatchObject({
      status: 404,
    });
  });
});
