// Accounts and the default account (plan Task A3).
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { newId } from "@pocket/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  archiveAccount,
  createAccount,
  listAccounts,
  patchAccount,
  unarchiveAccount,
} from "./accounts";
import { ensureSettings } from "./settings";

let t: TestDb;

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
});

const account = (name: string, kind: string, startingBalance = 0) => ({
  name,
  kind: kind as "current",
  startingBalance,
  startingDate: "2026-12-10",
});

describe("createAccount and the default account", () => {
  it("the first account becomes the default; a second one doesn't change it", async () => {
    const courant = await createAccount(
      t.db,
      account("Compte courant", "current", 184_250),
    );
    expect(courant).toMatchObject({
      name: "Compte courant",
      kind: "current",
      startingBalance: 184_250,
      startingDate: "2026-12-10",
      sortOrder: 0,
      archivedAt: null,
    });
    expect((await ensureSettings(t.db)).defaultAccountId).toBe(courant.id);

    const livret = await createAccount(
      t.db,
      account("Livret A", "savings", 420_000),
    );
    expect(livret.sortOrder).toBe(1);
    expect((await ensureSettings(t.db)).defaultAccountId).toBe(courant.id);
  });

  it("a loan account never becomes the default", async () => {
    await createAccount(t.db, account("Prêt auto", "loan", 600_000));
    expect((await ensureSettings(t.db)).defaultAccountId).toBeNull();
    const courant = await createAccount(
      t.db,
      account("Compte courant", "current"),
    );
    expect((await ensureSettings(t.db)).defaultAccountId).toBe(courant.id);
  });

  it("keeps the client's id and sortOrder", async () => {
    const id = newId();
    const created = await createAccount(t.db, {
      ...account("Espèces", "cash"),
      id,
      sortOrder: 7,
    });
    expect(created).toMatchObject({ id, sortOrder: 7 });
  });

  it("an invalid body: 400 invalid", async () => {
    await expect(
      createAccount(t.db, account("  ", "current")),
    ).rejects.toMatchObject({ status: 400, code: "invalid" });
  });
});

describe("listAccounts", () => {
  it("in sort order, balance = starting balance (Phase 1)", async () => {
    const b = await createAccount(t.db, {
      ...account("B", "savings", 500),
      sortOrder: 2,
    });
    const a = await createAccount(t.db, {
      ...account("A", "current", -1200),
      sortOrder: 1,
    });
    const list = await listAccounts(t.db, {});
    expect(list.map((x) => x.id)).toEqual([a.id, b.id]);
    for (const x of list) expect(x.balance).toBe(x.startingBalance);
    expect(list[0]).toEqual({ ...a, balance: -1200 });
  });

  it("archive hides it from the default list and shows it with archived: true; unarchive brings it back", async () => {
    const courant = await createAccount(
      t.db,
      account("Compte courant", "current"),
    );
    const archived = await archiveAccount(t.db, courant.id);
    expect(archived.archivedAt).toEqual(expect.any(String));
    expect(await listAccounts(t.db, {})).toEqual([]);
    expect(
      (await listAccounts(t.db, { archived: true })).map((a) => a.id),
    ).toEqual([courant.id]);

    const back = await unarchiveAccount(t.db, courant.id);
    expect(back.archivedAt).toBeNull();
    expect((await listAccounts(t.db, {})).map((a) => a.id)).toEqual([
      courant.id,
    ]);
    expect(await listAccounts(t.db, { archived: true })).toEqual([]);
  });
});

describe("patchAccount", () => {
  it("updates the given fields", async () => {
    const courant = await createAccount(
      t.db,
      account("Compte courant", "current"),
    );
    const patched = await patchAccount(t.db, courant.id, {
      name: "Compte joint",
      startingBalance: 1000,
    });
    expect(patched).toMatchObject({
      id: courant.id,
      name: "Compte joint",
      startingBalance: 1000,
      kind: "current",
    });
    expect(await patchAccount(t.db, courant.id, {})).toEqual(patched);
  });

  it("unknown id: 404", async () => {
    await expect(
      patchAccount(t.db, newId(), { name: "X" }),
    ).rejects.toMatchObject({ status: 404, code: "not_found" });
    await expect(archiveAccount(t.db, newId())).rejects.toMatchObject({
      status: 404,
    });
    await expect(unarchiveAccount(t.db, newId())).rejects.toMatchObject({
      status: 404,
    });
  });
});
