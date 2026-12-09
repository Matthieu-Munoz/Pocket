// Pots and accounts agree (hardening plan, Decisions): a transaction's pots
// sit in its accounts (a pot payment excepted, phase 4), the default account is never a loan, an account with
// transactions can't move between loan and another kind, and a line's pot and
// loan account are what they say.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  type IsoDate,
  type MonthKey,
  newId,
  transactionUpsertSchema,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { ServiceError } from "@/server/api";
import { createAccount, patchAccount } from "./accounts";
import { createLine, patchLine } from "./lines";
import { archivePot } from "./pots";
import { patchSettings } from "./settings";
import { upsertTransaction } from "./transactions";
import { insertExampleWorld } from "./transactions.fixture";

const A = exampleIds.accounts;
const P = exampleIds.pots;
const G = exampleIds.groups;
const L = exampleIds.lines;
const today = "2026-12-10" as IsoDate;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertExampleWorld(t.db);
});

async function rejection(promise: Promise<unknown>): Promise<ServiceError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ServiceError);
  return error as ServiceError;
}

const put = (fields: Partial<z.input<typeof transactionUpsertSchema>>) =>
  upsertTransaction(
    t.db,
    newId(),
    transactionUpsertSchema.parse({
      type: "expense",
      amount: 1290,
      date: today,
      accountId: A.compteCourant,
      lineId: null,
      ...fields,
    }),
    { today },
  );

const invalid400 = {
  status: 400,
  code: "invalid",
  message: ERROR_MESSAGES.invalid,
};
const conflict409 = (message: string) => ({
  status: 409,
  code: "conflict",
  message,
});

describe("a transaction's pots sit in its accounts", () => {
  it("a transfer from Compte courant with potId Voyage is a 400", async () => {
    const error = await rejection(
      put({
        type: "transfer",
        accountId: A.compteCourant,
        potId: P.voyage,
        toAccountId: A.livretA,
      }),
    );
    expect(error).toMatchObject(invalid400);
  });

  it("a toPotId outside toAccountId is a 400", async () => {
    const error = await rejection(
      put({
        type: "transfer",
        accountId: A.compteCourant,
        toAccountId: A.especes,
        toPotId: P.voyage,
      }),
    );
    expect(error).toMatchObject(invalid400);
  });

  // Phase 4 (settled with the owner): a savings account can't pay a card, so
  // a pot payment can be on any account; the rule stays for potId and toPotId.
  it("an expense paid from a pot outside its account is fine", async () => {
    const res = await put({
      accountId: A.compteCourant,
      paidFromPotId: P.voyage,
    });
    expect(res.transaction.accountId).toBe(A.compteCourant);
    expect(res.transaction.paidFromPotId).toBe(P.voyage);
  });

  it("an expense paid from an archived pot is a 400", async () => {
    await archivePot(t.db, P.voyage);
    const error = await rejection(
      put({ accountId: A.compteCourant, paidFromPotId: P.voyage }),
    );
    expect(error).toMatchObject(invalid400);
  });

  it("pots in their accounts are fine", async () => {
    const res = await put({
      type: "transfer",
      accountId: A.compteCourant,
      toAccountId: A.livretA,
      toPotId: P.voyage,
    });
    expect(res.transaction.toPotId).toBe(P.voyage);
    const paid = await put({ accountId: A.livretA, paidFromPotId: P.voyage });
    expect(paid.transaction.paidFromPotId).toBe(P.voyage);
  });

  it("an unknown pot is still a 404", async () => {
    const error = await rejection(
      put({ accountId: A.livretA, paidFromPotId: newId() }),
    );
    expect(error.status).toBe(404);
  });
});

describe("the default account is never a loan", () => {
  it("PATCH settings {defaultAccountId: <loan>} is a 400", async () => {
    const error = await rejection(
      patchSettings(t.db, { defaultAccountId: A.pretAuto }),
    );
    expect(error).toMatchObject(invalid400);
  });

  it("PATCH accounts/[default] {kind: loan} is a 409", async () => {
    const error = await rejection(
      patchAccount(t.db, A.compteCourant, { kind: "loan" }),
    );
    expect(error).toMatchObject(
      conflict409(CONFLICT_MESSAGES.defaultAccountLoan),
    );
  });
});

describe("an account with transactions keeps loan or not-loan", () => {
  it("a loan with transactions can't become another kind", async () => {
    // A correction of what is still owed.
    await t.db.insert(schema.transactions).values({
      id: newId(),
      type: "adjustment",
      amount: -1000,
      date: "2026-12-05" as IsoDate,
      countsFor: "2026-12" as MonthKey,
      accountId: A.pretAuto,
    });
    const error = await rejection(
      patchAccount(t.db, A.pretAuto, { kind: "current" }),
    );
    expect(error).toMatchObject(
      conflict409(CONFLICT_MESSAGES.accountKindLocked),
    );
  });

  it("a non-loan with transactions can't become a loan", async () => {
    const error = await rejection(
      patchAccount(t.db, A.carteTitresRestaurant, { kind: "loan" }),
    );
    expect(error).toMatchObject(
      conflict409(CONFLICT_MESSAGES.accountKindLocked),
    );
  });

  it("a loan that a line still repays can't become another kind", async () => {
    // Prêt étudiant has no transactions; its line points at it.
    const error = await rejection(
      patchAccount(t.db, A.pretEtudiant, { kind: "current" }),
    );
    expect(error).toMatchObject(
      conflict409(CONFLICT_MESSAGES.accountKindLocked),
    );
  });

  it("PATCH settings and PATCH accounts at once never leave a loan as the default (20 runs)", async () => {
    for (let run = 0; run < 20; run++) {
      const fresh = await createAccount(t.db, {
        name: `Compte ${run}`,
        kind: "current",
        startingBalance: 0,
        startingDate: "2026-12-01",
      });
      await Promise.allSettled([
        patchSettings(t.db, { defaultAccountId: fresh.id }),
        patchAccount(t.db, fresh.id, { kind: "loan" }),
      ]);
      const [settings] = await t.db.select().from(schema.settings);
      const [account] = await t.db
        .select()
        .from(schema.accounts)
        .where(sql`${schema.accounts.id} = ${fresh.id}`);
      expect(
        settings?.defaultAccountId === fresh.id && account?.kind === "loan",
        `run ${run}`,
      ).toBe(false);
      await patchSettings(t.db, { defaultAccountId: A.compteCourant });
    }
  });

  it("an account without transactions can", async () => {
    const fresh = await createAccount(t.db, {
      name: "Nouveau prêt",
      kind: "current",
      startingBalance: 0,
      startingDate: "2026-12-01",
    });
    const row = await patchAccount(t.db, fresh.id, { kind: "loan" });
    expect(row.kind).toBe("loan");
    // Changes within non-loan kinds stay allowed with transactions.
    const cash = await patchAccount(t.db, A.especes, { kind: "current" });
    expect(cash.kind).toBe("current");
  });
});

describe("a line's pot and loan account", () => {
  const savings = (fields: Record<string, unknown>) => ({
    groupId: G.epargne,
    name: "Nouvelle épargne",
    kind: "savings" as const,
    amount: 5000,
    frequency: "monthly" as const,
    startMonth: "2026-07",
    dueDay: 5,
    ...fields,
  });

  it("potId must be a pot: an account's id is a 404 like any unknown pot, not a 500", async () => {
    const error = await rejection(
      createLine(t.db, savings({ potId: A.livretA })),
    );
    expect(error.status).toBe(404);
    const patched = await rejection(
      patchLine(t.db, L.voyage, { potId: A.livretA }),
    );
    expect(patched.status).toBe(404);
  });

  it("loanAccountId must be a loan account: 400", async () => {
    const error = await rejection(
      createLine(t.db, {
        groupId: G.prets,
        name: "Faux prêt",
        kind: "bill",
        amount: 5000,
        frequency: "monthly",
        startMonth: "2026-07",
        dueDay: 10,
        loanAccountId: A.compteCourant,
      }),
    );
    expect(error).toMatchObject(invalid400);
    const patched = await rejection(
      patchLine(t.db, L.pretAuto, { loanAccountId: A.livretA }),
    );
    expect(patched).toMatchObject(invalid400);
  });

  it("a real pot and a real loan are fine", async () => {
    const line = await createLine(t.db, savings({ potId: P.voyage }));
    expect(line.potId).toBe(P.voyage);
    const loan = await patchLine(t.db, L.pretAuto, {
      loanAccountId: A.pretEtudiant,
    });
    expect(loan.loanAccountId).toBe(A.pretEtudiant);
  });
});
