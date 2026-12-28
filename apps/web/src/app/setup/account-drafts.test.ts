import {
  type AccountWithBalance,
  type Cents,
  type CommandInput,
  type Id,
  type IsoDate,
  newId,
} from "@pocket/shared";
import { TestStore } from "@pocket/shared/views/testing";
import { describe, expect, it } from "vitest";
import { commandResult, type Run } from "@/ui/plan/local-data";
import {
  type AccountsDraft,
  accountRows,
  defaultIdOf,
  hasAccountDraft,
  kindsLeft,
  newDraft,
  saveAccountDrafts,
  startingDraft,
} from "./account-drafts";
import type { SetupStore } from "./setup-writes";

const TODAY = "2026-12-10" as IsoDate;

/** A store whose n-th write is lost, before or after it is stored. */
function world() {
  const local = new TestStore(null, TODAY);
  let left = Number.POSITIVE_INFINITY;
  let kept = false;
  const store: SetupStore = {
    run: (async (command: CommandInput) => {
      left--;
      if (left === 0 && !kept) throw new Error("down");
      const result = commandResult(local.run(command));
      if (left === 0) throw new Error("down");
      return result;
    }) as Run,
    state: () => local.state,
  };
  return {
    store,
    accounts: () =>
      local.all("account").map((a) => ({
        ...a,
        balance: a.startingBalance,
      })) as AccountWithBalance[],
    defaultId: () => local.all("settings")[0]?.defaultAccountId ?? null,
    failAt: (n: number, stored: boolean) => {
      left = n;
      kept = stored;
    },
  };
}

const save = (w: ReturnType<typeof world>, draft: AccountsDraft) =>
  saveAccountDrafts(w.store, draft, {
    accounts: w.accounts(),
    today: TODAY,
    defaultAccountId: w.defaultId(),
  });

const summary = (w: ReturnType<typeof world>) =>
  w.accounts().map((a) => [a.name, a.kind, a.balance]);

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
    const w = world();
    await save(w, { added: [newDraft("cash")], balances: {} });
    const accounts = w.accounts();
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
    } as AccountWithBalance;
    const rows = accountRows(
      [loan],
      startingDraft([loan], newDraft("current")),
      TODAY,
    );
    expect(rows.map((r) => r.kind)).toEqual(["current"]);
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

  it("only what was typed or added counts as unsaved", () => {
    const blank = newDraft("current");
    expect(hasAccountDraft(null)).toBe(false);
    expect(hasAccountDraft({ added: [blank], balances: {} })).toBe(false);
    expect(
      hasAccountDraft({
        added: [{ ...blank, balance: 1 as Cents }],
        balances: {},
      }),
    ).toBe(true);
    expect(
      hasAccountDraft({ added: [blank, newDraft("cash")], balances: {} }),
    ).toBe(true);
    expect(
      hasAccountDraft({ added: [], balances: { [newId()]: 5 as Cents } }),
    ).toBe(true);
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
    const w = world();
    const kept = draft();
    await save(w, kept);
    expect(summary(w)).toEqual([
      ["Compte courant", "current", 148235],
      ["Compte épargne", "savings", 0],
    ]);
    expect(w.defaultId()).toBe(kept.added[0]?.id);
    await save(w, kept);
    expect(w.accounts()).toHaveLength(2);
  });

  for (const stored of [false, true])
    it(`the second account fails ${stored ? "once stored" : "before it is"}: another press ends with two, as typed now`, async () => {
      const w = world();
      const kept = draft();
      w.failAt(2, stored);
      await expect(save(w, kept)).rejects.toThrow();
      w.failAt(Number.POSITIVE_INFINITY, false);
      const [current, savings] = kept.added;
      if (!current || !savings) throw new Error("no draft");
      await save(w, {
        added: [current, { ...savings, balance: 620000 as Cents }],
        balances: {},
      });
      expect(summary(w)).toEqual([
        ["Compte courant", "current", 148235],
        ["Compte épargne", "savings", 620000],
      ]);
    });

  it("half saved, its rows are listed once", async () => {
    const w = world();
    const kept = draft();
    w.failAt(2, false);
    await expect(save(w, kept)).rejects.toThrow();
    expect(accountRows(w.accounts(), kept, TODAY).map((r) => r.name)).toEqual([
      "Compte courant",
      "Compte épargne",
    ]);
  });

  it("a stored balance typed again is changed; one cleared is 0", async () => {
    const w = world();
    await save(w, draft());
    const [current, savings] = w.accounts();
    await save(w, {
      added: [],
      balances: {
        [current?.id as Id]: null,
        [savings?.id as Id]: 5000 as Cents,
        [newId()]: 1 as Cents, // gone since
      },
    });
    expect(summary(w).map((a) => a[2])).toEqual([0, 5000]);
  });

  it("the one chosen by default is", async () => {
    const w = world();
    const kept = draft();
    const second = kept.added[1];
    if (second) second.isDefault = true;
    await save(w, kept);
    expect(w.defaultId()).toBe(second?.id);
  });
});
