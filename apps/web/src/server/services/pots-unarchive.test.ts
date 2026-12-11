// POST pots/:id/unarchive (Phase 6 plan, Task A3 and open question 1):
// _Désarchiver_ in _Comptes archivés_. 404 for an unknown pot, 409 while its
// account is archived (unarchive the account first), idempotent.
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { newId } from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { archiveAccount, unarchiveAccount } from "./accounts";
import { insertBaselineWorld } from "./baseline.fixture";
import { archivePot, listPots, unarchivePot } from "./pots";

const voyage = exampleIds.pots.voyage;
const livretA = exampleIds.accounts.livretA;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertBaselineWorld(t.db);
});

it("brings an archived pot back: listed again, archivedAt null", async () => {
  await archivePot(t.db, voyage);
  const pot = await unarchivePot(t.db, voyage);
  expect(pot).toMatchObject({ id: voyage, archivedAt: null });
  expect((await listPots(t.db, {})).map((p) => p.id)).toContain(voyage);
  expect((await listPots(t.db, { archived: true })).map((p) => p.id)).toEqual(
    [],
  );
});

it("idempotent: a pot not archived, or unarchived twice, answers the same row", async () => {
  await archivePot(t.db, voyage);
  const first = await unarchivePot(t.db, voyage);
  expect(await unarchivePot(t.db, voyage)).toEqual(first);
});

it("an unknown pot: 404 not_found", async () => {
  await expect(unarchivePot(t.db, newId())).rejects.toMatchObject({
    status: 404,
    code: "not_found",
  });
});

it("its account archived: 409 conflict, the pot stays archived; the account back, it works", async () => {
  await archivePot(t.db, voyage);
  await archiveAccount(t.db, livretA);
  await expect(unarchivePot(t.db, voyage)).rejects.toMatchObject({
    status: 409,
    code: "conflict",
  });
  expect((await listPots(t.db, { archived: true })).map((p) => p.id)).toEqual([
    voyage,
  ]);
  await unarchiveAccount(t.db, livretA);
  expect((await unarchivePot(t.db, voyage)).archivedAt).toBeNull();
});
