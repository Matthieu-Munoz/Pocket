import {
  ApiError,
  type CommandInput,
  type CommandType,
  type Group,
  type IsoDate,
  type MonthKey,
  newId,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { describe, expect, it } from "vitest";
import { createOrPatch } from "@/ui/plan/create-or-patch";
import { emptyLineForm, validateLineForm } from "@/ui/plan/line-form";
import { commandResult, type Run } from "@/ui/plan/local-data";
import { initialGroupItems } from "./setup-steps";
import {
  type AccountSave,
  removeAccount,
  removeLine,
  removePot,
  type SetupStore,
  saveAccount,
  saveGroupItems,
  withGroupIds,
} from "./setup-writes";

const NOW = "2026-12-08T10:00:00.000Z";
const rowFields = { createdAt: NOW, updatedAt: NOW, archivedAt: null };

type Kind = "create" | "patch" | "delete";

/**
 * The local store's commands over an in-memory store (TestStore). `failOn`
 * makes the n-th command of a kind (any record) throw, either before the
 * store applies it or after (the leader tab gone before it answered).
 */
function fakeServer(start: { groups?: Group[] } = {}) {
  const local = new TestStore(null, "2026-12-08" as IsoDate);
  for (const g of start.groups ?? []) local.put("group", g);
  const calls: Record<string, number> = {};
  let failure: { kind: Kind; n: number; stored: boolean } | null = null;

  const run = (async <T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ) => {
    const kind = command.type.split(".")[1] ?? "";
    calls[kind] = (calls[kind] ?? 0) + 1;
    const fail = failure?.kind === kind && failure.n === calls[kind];
    if (fail && !failure?.stored) throw new ApiError(0, "network", "down");
    const result = commandResult(local.run(command));
    if (fail) throw new ApiError(0, "network", "down");
    return result;
  }) as Run;
  const state = () => local.state;
  const store: SetupStore = { run, state };

  return {
    store,
    state,
    get groups() {
      return local.all("group");
    },
    get accounts() {
      return local.all("account");
    },
    get lines() {
      return local.all("line");
    },
    get pots() {
      return local.all("pot");
    },
    failOn: (kind: Kind, n: number, stored: boolean) => {
      for (const key of Object.keys(calls)) calls[key] = 0;
      failure = { kind, n, stored };
    },
    heal: () => {
      failure = null;
    },
  };
}

const loans: Group = {
  ...rowFields,
  id: newId(),
  name: "Prêts",
  icon: "account_balance",
  color: "ardoise",
  sortOrder: 0,
};

describe("step 4's save survives a failure partway (review: non-idempotent write)", () => {
  for (const stored of [false, true]) {
    it(`the 6th create fails ${stored ? "after the server stored it" : "before it reaches the server"}; Continuer again stores each group once`, async () => {
      const server = fakeServer({ groups: [loans] });
      // The step's state, as GroupsStep holds it between two presses.
      let items = initialGroupItems([loans], []);
      const pressContinue = async () => {
        items = withGroupIds(items);
        await saveGroupItems(server.store, items);
      };

      server.failOn("create", 6, stored);
      await expect(pressContinue()).rejects.toThrow();
      server.heal();
      await pressContinue();

      const ordered = [...server.groups].sort(
        (a, b) => a.sortOrder - b.sortOrder,
      );
      expect(ordered.map((g) => g.name)).toEqual([
        "Logement",
        "Courses",
        "Transport",
        "Abonnements",
        "Sorties",
        "Santé",
        "Animaux",
        "Cadeaux",
        "Épargne",
        "Revenus",
        "Prêts",
      ]);
    });
  }

  it("a group renamed between the two presses keeps its new name", async () => {
    const server = fakeServer({ groups: [loans] });
    let items = initialGroupItems([loans], []);
    const pressContinue = async () => {
      items = withGroupIds(items);
      await saveGroupItems(server.store, items);
    };
    server.failOn("create", 6, true);
    await expect(pressContinue()).rejects.toThrow();
    server.heal();
    items = items.map((i) =>
      i.look.name === "Logement"
        ? { ...i, look: { ...i.look, name: "Maison" } }
        : i,
    );
    await pressContinue();
    const names = server.groups.map((g) => g.name);
    expect(names).toContain("Maison");
    expect(names).not.toContain("Logement");
    expect(names).toHaveLength(11);
  });

  it("an unchecked group removed before the failure isn't deleted twice", async () => {
    const sorties: Group = { ...loans, id: newId(), name: "Sorties" };
    // Prêts moves up once Sorties is gone: a patch after the delete.
    const prets: Group = { ...loans, sortOrder: 1 };
    const server = fakeServer({ groups: [sorties, prets] });
    let items = initialGroupItems([sorties, prets], []).map((i) =>
      i.look.name === "Sorties" ? { ...i, checked: false } : i,
    );
    const pressContinue = async () => {
      items = withGroupIds(items);
      await saveGroupItems(server.store, items);
    };
    server.failOn("patch", 1, true);
    await expect(pressContinue()).rejects.toThrow();
    server.heal();
    await pressContinue();
    expect(server.groups.map((g) => g.name)).toEqual(["Prêts"]);
  });
});

// Prêt auto: 3 240 € left, 216 € a month on the 10th (setup.md § Step 2).
type Sheet = {
  name: string;
  balance: number;
  monthly: number | null;
  dueDay: string;
  endMonth: MonthKey | null;
};
const prêtAuto: Sheet = {
  name: "Prêt auto",
  balance: 324000,
  monthly: 21600,
  dueDay: "10",
  endMonth: null,
};
const sheetIds = () => ({ account: newId(), group: newId(), line: newId() });
const loanSave = (sheet: Sheet = prêtAuto, ids = sheetIds()): AccountSave => ({
  ids,
  account: null,
  name: sheet.name,
  kind: "loan",
  balance: sheet.balance,
  today: "2026-12-08" as IsoDate,
  isDefault: false,
  defaultAccountId: null,
  loanLine:
    sheet.monthly === null
      ? null
      : (groupId) => {
          const check = validateLineForm({
            ...emptyLineForm({
              groupId,
              kind: "bill",
              startMonth: "2026-12" as MonthKey,
              defaultAccountId: null,
            }),
            name: sheet.name,
            amount: sheet.monthly,
            dueDay: sheet.dueDay,
            endMonth: sheet.endMonth,
            automatic: true,
          });
          return check.ok ? check.body : null;
        },
});

describe("step 2's loan survives a failure partway (review: non-idempotent write)", () => {
  const cases: { kind: Kind; n: number; stored: boolean; what: string }[] = [
    { kind: "create", n: 3, stored: false, what: "the line's create fails" },
    { kind: "create", n: 3, stored: true, what: "the line's response is lost" },
    {
      kind: "create",
      n: 2,
      stored: true,
      what: "the group's response is lost",
    },
    {
      kind: "create",
      n: 1,
      stored: true,
      what: "the account's response is lost",
    },
  ];
  for (const { kind, n, stored, what } of cases) {
    it(`${what}; Enregistrer again leaves one loan, one Prêts group, one line`, async () => {
      const server = fakeServer();
      // The sheet's state: the same ids on both presses.
      const save = loanSave();
      server.failOn(kind, n, stored);
      await expect(saveAccount(server.store, save)).rejects.toThrow();
      server.heal();
      await saveAccount(server.store, save);

      expect(server.accounts.map((a) => a.name)).toEqual(["Prêt auto"]);
      expect(server.groups.map((g) => g.name)).toEqual(["Prêts"]);
      expect(server.lines).toHaveLength(1);
      expect(server.lines[0]).toMatchObject({
        name: "Prêt auto",
        amount: 21600,
        groupId: server.groups[0]?.id,
        loanAccountId: server.accounts[0]?.id,
      });
    });
  }

  it("uses the Prêts group step 2 already made for the first loan", async () => {
    const server = fakeServer({ groups: [loans] });
    await saveAccount(server.store, loanSave());
    expect(server.groups).toHaveLength(1);
    expect(server.lines[0]?.groupId).toBe(loans.id);
  });
});

describe("step 2's retry saves the sheet as it is now (review: edits lost on retry)", () => {
  // The sheet stays open after a failure: its ids stay, its fields can change.
  it("the line's create fails; Reste à payer changed to 3 420 € is what the account keeps", async () => {
    const server = fakeServer();
    const ids = sheetIds();
    server.failOn("create", 3, false);
    await expect(
      saveAccount(server.store, loanSave(prêtAuto, ids)),
    ).rejects.toThrow();
    server.heal();
    await saveAccount(
      server.store,
      loanSave({ ...prêtAuto, balance: 342000 }, ids),
    );

    expect(server.accounts).toHaveLength(1);
    expect(server.accounts[0]).toMatchObject({
      name: "Prêt auto",
      startingBalance: 342000,
    });
    expect(server.lines).toHaveLength(1);
    expect(server.lines[0]).toMatchObject({ amount: 21600, dueDay: 10 });
  });

  it("the line's response is lost; a new Nom, Mensualité, Prélevé le and Jusqu’à reach both rows", async () => {
    const server = fakeServer();
    const ids = sheetIds();
    server.failOn("create", 3, true);
    await expect(
      saveAccount(server.store, loanSave(prêtAuto, ids)),
    ).rejects.toThrow();
    server.heal();
    await saveAccount(
      server.store,
      loanSave(
        {
          name: "Prêt voiture",
          balance: 324000,
          monthly: 23000,
          dueDay: "15",
          endMonth: "2028-03" as MonthKey,
        },
        ids,
      ),
    );

    expect(server.accounts.map((a) => a.name)).toEqual(["Prêt voiture"]);
    expect(server.groups.map((g) => g.name)).toEqual(["Prêts"]);
    expect(server.lines).toHaveLength(1);
    expect(server.lines[0]).toMatchObject({
      id: ids.line,
      name: "Prêt voiture",
      amount: 23000,
      dueDay: 15,
      endMonth: "2028-03",
      loanAccountId: ids.account,
    });
  });

  it("Mensualité emptied before the retry: the line stored by the first press goes", async () => {
    const server = fakeServer();
    const ids = sheetIds();
    server.failOn("create", 3, true);
    await expect(
      saveAccount(server.store, loanSave(prêtAuto, ids)),
    ).rejects.toThrow();
    server.heal();
    await saveAccount(
      server.store,
      loanSave({ ...prêtAuto, monthly: null }, ids),
    );

    expect(server.accounts).toHaveLength(1);
    expect(server.lines).toHaveLength(0);
  });
});

describe("a single create retried after a lost response (review: duplicate rows)", () => {
  it("Plan's group editor: one group, with the name of the second press", async () => {
    const server = fakeServer();
    const id = newId(); // chosen when the editor opens
    const press = (name: string) =>
      createOrPatch({
        id,
        list: async () => server.state().all("group"),
        create: () =>
          server.store.run({
            type: "group.create",
            body: { id, name, icon: "cottage", color: "ardoise" },
          }),
        patch: () =>
          server.store.run({
            type: "group.patch",
            id,
            body: { name, icon: "cottage", color: "ardoise" },
          }),
      });
    server.failOn("create", 1, true);
    await expect(press("Vacances")).rejects.toThrow();
    server.heal();
    const group = await press("Voyages");

    expect(server.groups.map((g) => [g.id, g.name])).toEqual([[id, "Voyages"]]);
    expect(group).toMatchObject({ id, name: "Voyages" });
  });

  it("setup step 3's pot: one pot, with the balance of the second press", async () => {
    const server = fakeServer();
    const id = newId();
    const accountId = newId();
    await server.store.run({
      type: "account.create",
      body: {
        id: accountId,
        name: "Livret A",
        kind: "savings",
        startingBalance: 0,
        startingDate: "2026-12-08",
      },
    });
    const press = (startingBalance: number) => {
      const fields = { name: "Vacances", icon: "savings", startingBalance };
      return createOrPatch({
        id,
        list: async () => server.state().all("pot"),
        create: () =>
          server.store.run({
            type: "pot.create",
            body: { id, ...fields, accountId },
          }),
        patch: () => server.store.run({ type: "pot.patch", id, body: fields }),
      });
    };
    server.failOn("create", 1, true);
    await expect(press(50000)).rejects.toThrow();
    server.heal();
    await press(60000);

    expect(server.pots).toHaveLength(1);
    expect(server.pots[0]).toMatchObject({ id, startingBalance: 60000 });
  });

  it("the line editor: one line, with the amount of the second press", async () => {
    const server = fakeServer();
    const id = newId();
    const groupId = newId();
    await server.store.run({
      type: "group.create",
      body: { id: groupId, name: "Maison", icon: "cottage", color: "ardoise" },
    });
    const press = (amount: number) => {
      const check = validateLineForm({
        ...emptyLineForm({
          groupId,
          kind: "bill",
          startMonth: "2026-12" as MonthKey,
          defaultAccountId: null,
        }),
        name: "Internet",
        amount,
        dueDay: "5",
      });
      if (!check.ok) throw new Error("invalid form");
      const body = check.body;
      return createOrPatch({
        id,
        list: async () => server.state().all("line"),
        create: () =>
          server.store.run({ type: "line.create", body: { ...body, id } }),
        patch: () => server.store.run({ type: "line.patch", id, body }),
      });
    };
    server.failOn("create", 1, true);
    await expect(press(2999)).rejects.toThrow();
    server.heal();
    await press(3499);

    expect(server.lines).toHaveLength(1);
    expect(server.lines[0]).toMatchObject({ id, amount: 3499 });
  });

  it("a create that never reached the server is made on the retry", async () => {
    const server = fakeServer();
    const id = newId();
    const press = () =>
      createOrPatch({
        id,
        list: async () => server.state().all("group"),
        create: () =>
          server.store.run({
            type: "group.create",
            body: { id, name: "Voyages", icon: "flight", color: "ardoise" },
          }),
        patch: () => {
          throw new Error("nothing to patch");
        },
      });
    server.failOn("create", 1, false);
    await expect(press()).rejects.toThrow();
    server.heal();
    await press();
    expect(server.groups.map((g) => g.id)).toEqual([id]);
  });
});

// SY-33, SY-34: added by mistake, removed from its own sheet.
describe("a line or a pot removed in setup", () => {
  const world = () => {
    const local = new TestStore(exampleWorld, "2026-12-08" as IsoDate);
    const store: SetupStore = {
      run: (async (command: CommandInput) =>
        commandResult(local.run(command))) as Run,
      state: () => local.state,
    };
    return { local, store };
  };

  it("deletes the line, and Annuler puts it back with its months", async () => {
    const { local, store } = world();
    const line = local.all("line").find((l) => l.name === "Loyer");
    if (!line) throw new Error("no Loyer");
    await store.run({
      type: "lineOverride.put",
      lineId: line.id,
      month: "2027-02" as MonthKey,
      body: { amount: 80000 },
    });
    const amounts = () =>
      local
        .all("lineOverride")
        .filter((o) => o.lineId === line.id)
        .map((o) => [o.month, o.amount]);
    const before = amounts();
    expect(before).toEqual([["2027-02", 80000]]);
    const undo = await removeLine(store, line);
    expect(local.all("line").some((l) => l.id === line.id)).toBe(false);
    expect(amounts()).toEqual([]);
    await undo();
    expect(local.all("line").find((l) => l.id === line.id)).toMatchObject({
      name: line.name,
      amount: line.amount,
      sortOrder: line.sortOrder,
    });
    expect(amounts()).toEqual(before);
  });

  it("takes the pot away, and Annuler brings it back", async () => {
    const { local, store } = world();
    const pot = local.all("pot").find((p) => p.archivedAt === null);
    if (!pot) throw new Error("no pot");
    const archived = () =>
      local.all("pot").find((p) => p.id === pot.id)?.archivedAt;
    const undo = await removePot(store, pot.id);
    expect(archived()).not.toBeNull();
    await undo();
    expect(archived()).toBeNull();
  });
});

describe("an account removed in setup (SY-32)", () => {
  it("takes a loan's bill line with it, and gives both back", async () => {
    const server = fakeServer();
    const { store } = server;
    const ids = { account: newId(), group: newId(), line: newId() };
    await saveAccount(store, {
      ids,
      account: null,
      name: "Prêt auto",
      kind: "loan",
      balance: 324000,
      today: "2026-12-08" as IsoDate,
      isDefault: false,
      defaultAccountId: null,
      loanLine: (groupId) => {
        const line = validateLineForm({
          ...emptyLineForm({
            groupId,
            kind: "bill",
            startMonth: "2026-12" as MonthKey,
            defaultAccountId: null,
          }),
          name: "Prêt auto",
          amount: 21600,
          dueDay: "5",
        });
        return line.ok ? line.body : null;
      },
    });
    expect(server.lines).toHaveLength(1);
    const undo = await removeAccount(store, ids.account);
    expect(server.accounts).toEqual([]);
    expect(server.lines).toEqual([]);
    await undo();
    expect(server.accounts).toMatchObject([{ id: ids.account }]);
    expect(server.lines).toMatchObject([
      { id: ids.line, loanAccountId: ids.account },
    ]);
  });

  it("refuses with the reason, and for one already gone", async () => {
    const { store } = fakeServer();
    await expect(removeAccount(store, newId())).rejects.toThrow(
      "Ce compte n’existe plus",
    );
  });
});
