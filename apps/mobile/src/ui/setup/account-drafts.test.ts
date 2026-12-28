import {
  type AccountWithBalance,
  type Cents,
  type Id,
  newId,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  type AccountsDraft,
  accountRows,
  defaultIdOf,
  kindsLeft,
  newDraft,
  saveAccountDrafts,
  startingDraft,
} from "./account-drafts";
import { type SetupWorld, setupWorld, TODAY } from "./test-world";
import { saveAccount } from "./writes";

const save = (w: SetupWorld, draft: AccountsDraft) =>
  saveAccountDrafts(w.api, draft, {
    today: TODAY,
    defaultAccountId: w.defaultId(),
  });
const summary = async (w: SetupWorld) =>
  (await w.accounts()).map((a) => [a.name, a.kind, a.balance]);

describe("step 2's rows", () => {
  it("Compte courant is there from the start, and the others one tap away", () => {
    const draft = startingDraft([], newDraft("current"));
    const rows = accountRows([], draft, TODAY);
    expect(rows.map((r) => [r.name, r.balance])).toEqual([
      ["Compte courant", null],
    ]);
    expect(kindsLeft(rows)).toEqual(["savings", "mealVoucher", "cash", "loan"]);
  });

  it("a kind already there leaves the choices; Prêt stays", () => {
    const draft = {
      added: [newDraft("current"), newDraft("savings")],
      balances: {},
    };
    expect(kindsLeft(accountRows([], draft, TODAY))).toEqual([
      "mealVoucher",
      "cash",
      "loan",
    ]);
  });

  it("with accounts stored, they show with their balance and nothing is added", async () => {
    const w = await setupWorld();
    await save(w, { added: [newDraft("cash")], balances: {} });
    const accounts = await w.accounts();
    const draft = startingDraft(accounts, newDraft("current"));
    const rows = accountRows(accounts, draft, TODAY);
    expect(rows.map((r) => [r.name, r.balance])).toEqual([["Espèces", 0]]);
    expect(kindsLeft(rows)[0]).toBe("current");
  });

  it("a loan alone is no account: Compte courant is still there", () => {
    const loan = {
      id: newId(),
      kind: "loan",
      sortOrder: 0,
      archivedAt: null,
    } as AccountWithBalance;
    const draft = startingDraft([loan], newDraft("current"));
    expect(accountRows([loan], draft, TODAY).map((r) => r.kind)).toEqual([
      "current",
    ]);
  });

  it("the first is by default, unless one is stored or chosen", () => {
    const [a, b] = [newDraft("current"), newDraft("cash")];
    const draft = { added: [a, b], balances: {} };
    const stored = newId();
    const rows = accountRows([], draft, TODAY);
    expect(defaultIdOf(rows, draft, null)).toBe(a.id);
    expect(defaultIdOf(rows, draft, stored)).toBe(stored);
    const chosen = { ...draft, added: [a, { ...b, isDefault: true }] };
    expect(defaultIdOf(rows, chosen, stored)).toBe(b.id);
  });
});

describe("step 2's Continuer", () => {
  const draft = (): AccountsDraft => ({
    added: [
      { ...newDraft("current"), balance: 148235 as Cents },
      newDraft("savings"),
    ],
    balances: {},
  });

  it("saves each account once, an empty balance as 0, the first by default", async () => {
    const w = await setupWorld();
    const kept = draft();
    await save(w, kept);
    expect(await summary(w)).toEqual([
      ["Compte courant", "current", 148235],
      ["Compte épargne", "savings", 0],
    ]);
    expect(w.defaultId()).toBe(kept.added[0]?.id);
    await save(w, kept);
    expect(await w.accounts()).toHaveLength(2);
  });

  for (const stored of [false, true])
    it(`the second account fails ${stored ? "once stored" : "before it is"}: another press ends with two, as typed now`, async () => {
      const w = await setupWorld();
      const kept = draft();
      w.failAt(2, stored);
      await expect(save(w, kept)).rejects.toThrow();
      w.heal();
      // Half saved, its rows are listed once.
      expect(
        accountRows(await w.accounts(), kept, TODAY).map((r) => r.name),
      ).toEqual(["Compte courant", "Compte épargne"]);
      const [current, savings] = kept.added;
      if (!current || !savings) throw new Error("no draft");
      await save(w, {
        added: [current, { ...savings, balance: 620000 as Cents }],
        balances: {},
      });
      expect(await summary(w)).toEqual([
        ["Compte courant", "current", 148235],
        ["Compte épargne", "savings", 620000],
      ]);
    });

  it("a stored balance typed again is changed; one cleared is 0", async () => {
    const w = await setupWorld();
    await save(w, draft());
    const [current, savings] = await w.accounts();
    await save(w, {
      added: [],
      balances: {
        [current?.id as Id]: null,
        [savings?.id as Id]: 5000 as Cents,
        [newId()]: 1 as Cents, // gone since
      },
    });
    expect((await summary(w)).map((a) => a[2])).toEqual([0, 5000]);
  });

  it("an account that has moved ends at the balance typed, not that less its movements", async () => {
    const w = await setupWorld();
    await save(w, draft());
    const [current, savings] = await w.accounts();
    await w.spend(current?.id as Id, 5000);
    await w.spend(savings?.id as Id, 1000);
    expect((await summary(w)).map((a) => a[2])).toEqual([143235, -1000]);
    await save(w, {
      added: [],
      balances: {
        [current?.id as Id]: 90000 as Cents,
        [savings?.id as Id]: null,
      },
    });
    expect((await summary(w)).map((a) => a[2])).toEqual([90000, 0]);
  });

  it("nor does one still among the drafts after a failure halfway", async () => {
    const w = await setupWorld();
    const kept = draft();
    w.failAt(2, false);
    await expect(save(w, kept)).rejects.toThrow();
    w.heal();
    await w.spend(kept.added[0]?.id as Id, 5000);
    await save(w, kept);
    expect((await summary(w)).map((a) => a[2])).toEqual([148235, 0]);
  });

  it("the one chosen by default is", async () => {
    const w = await setupWorld();
    const kept = draft();
    const second = kept.added[1];
    if (second) second.isDefault = true;
    await save(w, kept);
    expect(w.defaultId()).toBe(second?.id);
  });
});

describe("the account sheet on an account that has moved", () => {
  const sheet = (
    w: SetupWorld,
    account: { id: Id } | null,
    ids: { account: Id; group: Id; line: Id },
    balance: number,
  ) =>
    saveAccount(w.api, {
      ids,
      account,
      name: "Compte courant",
      kind: "current",
      balance: balance as Cents,
      today: TODAY,
      isDefault: false,
      defaultAccountId: null,
      loanLine: null,
    });
  const ids = () => ({ account: newId(), group: newId(), line: newId() });

  it("ends at the balance typed, and the same again on a second press", async () => {
    const w = await setupWorld();
    const own = ids();
    await sheet(w, null, own, 100000);
    await w.spend(own.account, 2500);
    for (let press = 0; press < 2; press++) {
      await sheet(w, { id: own.account }, ids(), 80000);
      expect((await summary(w)).map((a) => a[2])).toEqual([80000]);
    }
  });

  it("a new one pressed again after its answer was lost and an expense", async () => {
    const w = await setupWorld();
    const own = ids();
    w.failAt(1, true);
    await expect(sheet(w, null, own, 100000)).rejects.toThrow();
    w.heal();
    await w.spend(own.account, 2500);
    await sheet(w, null, own, 100000);
    expect((await summary(w)).map((a) => a[2])).toEqual([100000]);
  });

  it("one gone since is said, and not made again", async () => {
    const w = await setupWorld();
    await expect(sheet(w, { id: newId() }, ids(), 100)).rejects.toThrow(
      "Ce compte n’existe plus",
    );
    expect(await w.accounts()).toEqual([]);
  });
});
