// _Enregistrer_ on an account's dialog (owner round 3, Task U1): the
// account's own changes first, then its _Début du mois_, only when the choice
// changed; a press after a failure finishes the job.
import {
  ApiError,
  accountStartChoice,
  type CommandInput,
  type CommandType,
  type Id,
  type IsoDate,
  type MonthKey,
  newId,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { describe, expect, it } from "vitest";
import { emptyLineForm, validateLineForm } from "@/ui/plan/line-form";
import { commandResult, type Run } from "@/ui/plan/local-data";
import {
  type AccountFormSave,
  saveAccountForm,
  savePotForm,
} from "./account-save";

const today = "2026-12-10" as IsoDate;
const CARD = exampleIds.accounts.carteTitresRestaurant;

function setUp() {
  const local = new TestStore(exampleWorld, today);
  const ran: string[] = [];
  let failing: string | null = null;
  const run = (async <T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ) => {
    ran.push(command.type);
    if (failing === command.type) {
      failing = null;
      throw new ApiError(0, "network", "down");
    }
    return commandResult(local.run(command));
  }) as Run;
  return {
    local,
    ran,
    store: { run, state: () => local.state },
    failOnce: (type: string) => {
      failing = type;
    },
  };
}

const stored = (local: TestStore, id: Id = CARD) =>
  local.all("account").find((a) => a.id === id);

const edit = (over: Partial<AccountFormSave> = {}): AccountFormSave => ({
  ids: { account: newId(), group: newId(), line: newId() },
  account: {
    id: CARD,
    name: "Carte titres-restaurant",
    kind: "mealVoucher",
  },
  name: "Carte titres-restaurant",
  kind: "mealVoucher",
  balance: null,
  today,
  isDefault: false,
  defaultAccountId: exampleIds.accounts.compteCourant,
  loanLine: null,
  startDay: undefined,
  ...over,
});

describe("saveAccountForm", () => {
  it("nothing changed: nothing written", async () => {
    const t = setUp();
    await saveAccountForm(t.store, edit());
    expect(t.ran).toEqual([]);
  });

  it("the name, then the day", async () => {
    const t = setUp();
    await saveAccountForm(t.store, edit({ name: "Carte Swile", startDay: 2 }));
    expect(t.ran).toEqual(["account.patch", "account.monthStart"]);
    expect(stored(t.local)).toMatchObject({
      name: "Carte Swile",
      monthStart: [{ startDay: 2 }],
    });
  });

  it("picked and put back, or the day already set: nothing for it", async () => {
    const t = setUp();
    await saveAccountForm(t.store, edit({ startDay: null }));
    expect(t.ran).toEqual([]);
    await saveAccountForm(t.store, edit({ startDay: 2 }));
    await saveAccountForm(t.store, edit({ name: "Carte Swile", startDay: 2 }));
    expect(t.ran).toEqual(["account.monthStart", "account.patch"]);
    // Back to _Comme le budget_, a change like any other.
    await saveAccountForm(t.store, edit({ startDay: null }));
    expect(t.ran.at(-1)).toBe("account.monthStart");
    expect(accountStartChoice(stored(t.local)?.monthStart ?? [])).toBe(
      "budget",
    );
  });

  it("a new account: created, then its day; as the budget, only created", async () => {
    const t = setUp();
    const made = edit({ account: null, name: "Swile", balance: 4000 });
    await saveAccountForm(t.store, { ...made, startDay: 2 });
    expect(t.ran).toEqual(["account.create", "account.monthStart"]);
    expect(stored(t.local, made.ids.account)?.monthStart).toMatchObject([
      { startDay: 2 },
    ]);
    const u = setUp();
    await saveAccountForm(u.store, made);
    expect(u.ran).toEqual(["account.create"]);
  });

  it("a loan never takes one", async () => {
    const t = setUp();
    await saveAccountForm(
      t.store,
      edit({
        account: null,
        name: "Prêt",
        kind: "loan",
        balance: 4000,
        startDay: 2,
      }),
    );
    expect(t.ran).not.toContain("account.monthStart");
  });

  it("the day refused: it rejects, and the next press makes no second account", async () => {
    const t = setUp();
    const before = t.local.all("account").length;
    const made = edit({
      account: null,
      name: "Swile",
      balance: 4000,
      startDay: 2,
    });
    t.failOnce("account.monthStart");
    await expect(saveAccountForm(t.store, made)).rejects.toThrow("down");
    expect(stored(t.local, made.ids.account)?.monthStart).toEqual([]);
    await saveAccountForm(t.store, made);
    expect(t.local.all("account")).toHaveLength(before + 1);
    expect(stored(t.local, made.ids.account)?.monthStart).toMatchObject([
      { startDay: 2 },
    ]);
  });
});

describe("saving a first savings account", () => {
  const savings = () =>
    edit({
      account: null,
      kind: "savings",
      name: "Livret bleu",
      balance: 25000,
      startDay: 12,
      isDefault: true,
    });

  it("retries the failed month only, retaining the account for the pot", async () => {
    const t = setUp();
    const made = savings();
    t.failOnce("account.monthStart");
    await expect(saveAccountForm(t.store, made)).rejects.toThrow("down");
    expect(stored(t.local, made.ids.account)).toMatchObject({
      kind: "savings",
      monthStart: [],
    });
    await saveAccountForm(t.store, made);
    expect(t.ran).toEqual([
      "account.create",
      "settings.patch",
      "account.monthStart",
      "account.monthStart",
    ]);
    expect(stored(t.local, made.ids.account)).toMatchObject({
      kind: "savings",
      monthStart: [{ startDay: 12 }],
    });
  });

  it("allows a changed balance and name between attempts without creating another account", async () => {
    const t = setUp();
    const made = savings();
    t.failOnce("account.monthStart");
    await expect(saveAccountForm(t.store, made)).rejects.toThrow("down");
    await saveAccountForm(t.store, {
      ...made,
      name: "Livret vert",
      balance: 3200,
    });
    expect(t.ran).toEqual([
      "account.create",
      "settings.patch",
      "account.monthStart",
      "account.patch",
      "account.monthStart",
    ]);
    expect(stored(t.local, made.ids.account)).toMatchObject({
      name: "Livret vert",
      startingBalance: 3200,
    });
  });

  it("retries the default account write after a partial save, then sets the month", async () => {
    const t = setUp();
    const made = savings();
    t.failOnce("settings.patch");
    await expect(saveAccountForm(t.store, made)).rejects.toThrow("down");
    await saveAccountForm(t.store, made);
    expect(t.ran).toEqual([
      "account.create",
      "settings.patch",
      "settings.patch",
      "account.monthStart",
    ]);
    expect(t.local.all("settings")[0]?.defaultAccountId).toBe(made.ids.account);
  });

  it("does not present a different account type as saved after partial creation", async () => {
    const t = setUp();
    const made = savings();
    t.failOnce("account.monthStart");
    await expect(saveAccountForm(t.store, made)).rejects.toThrow("down");
    await expect(
      saveAccountForm(t.store, { ...made, kind: "current" }),
    ).rejects.toThrow();
    expect(t.ran).toEqual([
      "account.create",
      "settings.patch",
      "account.monthStart",
    ]);
    expect(stored(t.local, made.ids.account)?.kind).toBe("savings");
  });

  it.each(["account.create", "settings.patch", "account.monthStart"])(
    "stops the first pot flow when the account disappears after %s",
    async (step) => {
      const t = setUp();
      const made = savings();
      const store = {
        ...t.store,
        state: () => {
          if (
            t.ran.at(-1) === step &&
            stored(t.local, made.ids.account)?.archivedAt === null
          ) {
            t.local.ok({ type: "account.archive", id: made.ids.account });
          }
          return t.local.state;
        },
      };
      await expect(saveAccountForm(store, made)).rejects.toThrow(
        "Ce compte n’existe plus",
      );
      expect(t.ran.at(-1)).toBe(step);
    },
  );
});

it("does not continue into a pot if its new savings account was archived during a retry", async () => {
  const t = setUp();
  const made = edit({
    account: null,
    kind: "savings",
    name: "Livret bleu",
    balance: 0,
    startDay: 12,
  });
  t.failOnce("account.monthStart");
  await expect(saveAccountForm(t.store, made)).rejects.toThrow("down");
  t.local.ok({ type: "account.archive", id: made.ids.account });
  await expect(saveAccountForm(t.store, made)).rejects.toThrow(
    "Ce compte n’existe plus",
  );
  expect(t.ran).toEqual(["account.create", "account.monthStart"]);
});

describe("saving a pot against the latest records", () => {
  function openPot() {
    const t = setUp();
    const pot = t.local.all("pot").find((p) => p.archivedAt === null);
    if (!pot) throw new Error("Missing pot fixture");
    const fields = {
      name: "Train",
      icon: "savings",
      targetAmount: null,
      targetMonth: null,
    };
    return {
      ...t,
      create: {
        id: newId(),
        accountId: pot.accountId,
        startingBalance: 1200,
        fields,
      },
      change: {
        id: pot.id,
        accountId: pot.accountId,
        startingBalance: null,
        fields,
      },
    };
  }

  it("refuses both create and edit when the parent was archived since opening", async () => {
    const t = openPot();
    t.local.ok({ type: "account.archive", id: t.create.accountId });
    for (const draft of [t.create, t.change]) {
      await expect(savePotForm(t.store, draft)).rejects.toThrow(
        "Ce compte n’existe plus",
      );
    }
    expect(t.ran).toEqual([]);
  });

  it("does not patch an archived pot or recreate it on retry", async () => {
    const t = openPot();
    t.local.ok({ type: "pot.archive", id: t.change.id });
    await expect(savePotForm(t.store, t.change)).rejects.toThrow(
      "Cette poche n’existe plus",
    );
    await expect(
      savePotForm(t.store, { ...t.create, id: t.change.id }),
    ).rejects.toThrow("Cette poche n’existe plus");
    expect(t.ran).toEqual([]);
  });

  it("retains the chosen account and applies only new edits on a retry", async () => {
    const t = openPot();
    await savePotForm(t.store, t.create);
    await savePotForm(t.store, t.create);
    await savePotForm(t.store, { ...t.create, startingBalance: 2200 });
    expect(t.ran).toEqual(["pot.create", "pot.patch"]);
    expect(t.local.state.get("pot", t.create.id)).toMatchObject({
      startingBalance: 2200,
      accountId: t.create.accountId,
    });
  });

  it("can clear an existing goal and month without changing the pot balance", async () => {
    const t = openPot();
    const before = t.local.state.get("pot", t.change.id)?.startingBalance;
    await savePotForm(t.store, t.change);
    expect(t.local.state.get("pot", t.change.id)).toMatchObject({
      targetAmount: null,
      targetMonth: null,
      startingBalance: before,
    });
    expect(t.ran).toEqual(["pot.patch"]);
  });
});

describe("what an edit can put right", () => {
  it("an account's type, with its name, in one write", async () => {
    const t = setUp();
    await saveAccountForm(t.store, edit({ name: "Swile", kind: "current" }));
    expect(t.ran).toEqual(["account.patch"]);
    expect(stored(t.local)).toMatchObject({ name: "Swile", kind: "current" });
    // Pressed again after a lost answer: already so.
    await saveAccountForm(t.store, edit({ name: "Swile", kind: "current" }));
    expect(t.ran).toEqual(["account.patch"]);
  });

  it("a loan's payment, added later, once", async () => {
    const t = setUp();
    const LOAN = exampleIds.accounts.pretAuto;
    for (const line of t.local.all("line"))
      if (line.loanAccountId === LOAN)
        t.local.ok({ type: "line.delete", id: line.id });
    const loan = stored(t.local, LOAN);
    if (!loan) throw Error("no loan");
    const save = edit({
      account: loan,
      name: loan.name,
      kind: "loan",
      loanLine: (groupId) => {
        const line = validateLineForm({
          ...emptyLineForm({
            groupId,
            kind: "bill",
            startMonth: "2026-12" as MonthKey,
            defaultAccountId: exampleIds.accounts.compteCourant,
          }),
          name: loan.name,
          amount: 21600,
          dueDay: "5",
        });
        return line.ok ? line.body : null;
      },
    });
    await saveAccountForm(t.store, save);
    await saveAccountForm(t.store, save);
    expect(
      t.local.all("line").filter((l) => l.loanAccountId === LOAN),
    ).toMatchObject([{ id: save.ids.line, amount: 21600, kind: "bill" }]);
  });
});
