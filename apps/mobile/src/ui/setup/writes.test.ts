import {
  type Account,
  type ApiClient,
  ApiError,
  type Group,
  type Id,
  type IsoDate,
  type Line,
  type LineOverride,
  type MonthKey,
  newId,
  type Pot,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { emptyStore } from "@/ui/home/test-store";
import { createOrPatch } from "@/ui/plan/create-or-patch";
import { emptyLineForm, validateLineForm } from "@/ui/plan/line-form";
import { runOn } from "@/ui/plan/local-api";
import { initialGroupItems } from "./steps";
import {
  type AccountSave,
  type AccountsApi,
  type GroupsApi,
  removeAccount,
  removeLine,
  removePot,
  saveAccount,
  saveGroupItems,
  withGroupIds,
} from "./writes";

const NOW = "2026-12-08T10:00:00.000Z";
const rowFields = { createdAt: NOW, updatedAt: NOW, archivedAt: null };

type Kind = "list" | "create" | "patch" | "delete";
type PotsApi = Pick<ApiClient, "potsList" | "potsCreate" | "potsPatch">;
type Body = Record<string, unknown> & { id?: Id };

/**
 * The API's rows kept in memory. `failOn` makes the n-th call of a kind (any
 * table) throw a network error, either before the server stores anything or
 * after (the response is lost on the way back). A second row with an id
 * already stored is refused, like Postgres' primary key.
 */
function fakeServer(start: { groups?: Group[] } = {}) {
  const groups: Group[] = [...(start.groups ?? [])];
  const accounts: Account[] = [];
  const lines: Line[] = [];
  const pots: Pot[] = [];
  const settings = { defaultAccountId: null as Id | null };
  const calls: Record<string, number> = {};
  let failure: { kind: string; n: number; stored: boolean } | null = null;

  const step = async <T>(kind: string, run: () => T): Promise<T> => {
    calls[kind] = (calls[kind] ?? 0) + 1;
    const fail = failure?.kind === kind && failure.n === calls[kind];
    if (fail && !failure?.stored) throw new ApiError(0, "network", "down");
    const result = run();
    if (fail) throw new ApiError(0, "network", "down");
    return result;
  };
  const insert = <T extends { id: Id }>(table: T[], row: T): T => {
    if (table.some((r) => r.id === row.id)) {
      throw new ApiError(500, "server", "duplicate id");
    }
    table.push(row);
    return row;
  };
  const find = <T extends { id: Id }>(table: T[], id: Id): T => {
    const row = table.find((r) => r.id === id);
    if (!row) throw new ApiError(404, "not_found", "gone");
    return row;
  };

  const api = {
    groupsList: () =>
      step("list", () => ({ groups: groups.map((g) => ({ ...g })) })),
    groupsCreate: ({ body }: { body: Body }) =>
      step("create", () =>
        insert(groups, {
          ...rowFields,
          sortOrder: groups.length,
          ...body,
          id: body.id ?? newId(),
        } as Group),
      ),
    groupsPatch: ({ params, body }: { params: { id: Id }; body: Body }) =>
      step("patch", () => ({
        ...Object.assign(find(groups, params.id), body),
      })),
    groupsDelete: ({ params }: { params: { id: Id } }) =>
      step("delete", () => {
        groups.splice(groups.indexOf(find(groups, params.id)), 1);
        return { ok: true as const };
      }),
    accountsList: () =>
      step("list", () => ({
        accounts: accounts.map((a) => ({ ...a, balance: a.startingBalance })),
      })),
    accountsCreate: ({ body }: { body: Body }) =>
      step("create", () =>
        insert(accounts, {
          ...rowFields,
          sortOrder: accounts.length,
          ...body,
          id: body.id ?? newId(),
        } as Account),
      ),
    accountsPatch: ({ params, body }: { params: { id: Id }; body: Body }) =>
      step("patch", () => ({
        ...Object.assign(find(accounts, params.id), body),
      })),
    settingsPatch: ({ body }: { body: Body }) =>
      step("patch", () => Object.assign(settings, body)),
    linesList: () =>
      step("list", () => ({
        lines: lines.map((l) => ({ ...l })),
        overrides: [],
      })),
    linesCreate: ({ body }: { body: Body }) =>
      step("create", () =>
        insert(lines, {
          ...rowFields,
          ...body,
          id: body.id ?? newId(),
        } as Line),
      ),
    linesPatch: ({ params, body }: { params: { id: Id }; body: Body }) =>
      step("patch", () => ({ ...Object.assign(find(lines, params.id), body) })),
    linesDelete: ({ params }: { params: { id: Id } }) =>
      step("delete", () => {
        lines.splice(lines.indexOf(find(lines, params.id)), 1);
        return { ok: true as const };
      }),
    potsList: () =>
      step("list", () => ({
        pots: pots.map((p) => ({ ...p, balance: p.startingBalance })),
      })),
    potsCreate: ({ body }: { body: Body }) =>
      step("create", () =>
        insert(pots, {
          ...rowFields,
          sortOrder: pots.length,
          targetAmount: null,
          targetMonth: null,
          ...body,
          id: body.id ?? newId(),
        } as Pot),
      ),
    potsPatch: ({ params, body }: { params: { id: Id }; body: Body }) =>
      step("patch", () => ({ ...Object.assign(find(pots, params.id), body) })),
  };

  return {
    api: api as unknown as GroupsApi & AccountsApi & PotsApi,
    groups,
    accounts,
    lines,
    pots,
    settings,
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
        await saveGroupItems(server.api, items);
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
      await saveGroupItems(server.api, items);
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
      await saveGroupItems(server.api, items);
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
      await expect(saveAccount(server.api, save)).rejects.toThrow();
      server.heal();
      await saveAccount(server.api, save);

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
    await saveAccount(server.api, loanSave());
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
      saveAccount(server.api, loanSave(prêtAuto, ids)),
    ).rejects.toThrow();
    server.heal();
    await saveAccount(
      server.api,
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
      saveAccount(server.api, loanSave(prêtAuto, ids)),
    ).rejects.toThrow();
    server.heal();
    await saveAccount(
      server.api,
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
      saveAccount(server.api, loanSave(prêtAuto, ids)),
    ).rejects.toThrow();
    server.heal();
    await saveAccount(
      server.api,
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
        list: async () => (await server.api.groupsList()).groups,
        create: () =>
          server.api.groupsCreate({
            body: { id, name, icon: "cottage", color: "ardoise" },
          }),
        patch: () =>
          server.api.groupsPatch({
            params: { id },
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
    const press = (startingBalance: number) => {
      const fields = { name: "Vacances", icon: "savings", startingBalance };
      return createOrPatch({
        id,
        list: async () => (await server.api.potsList()).pots,
        create: () =>
          server.api.potsCreate({ body: { id, ...fields, accountId } }),
        patch: () => server.api.potsPatch({ params: { id }, body: fields }),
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
        list: async () => (await server.api.linesList()).lines,
        create: () => server.api.linesCreate({ body: { ...body, id } }),
        patch: () => server.api.linesPatch({ params: { id }, body }),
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
        list: async () => (await server.api.groupsList()).groups,
        create: () =>
          server.api.groupsCreate({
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
  const recorder = () => {
    const calls: [string, unknown][] = [];
    const api = new Proxy({} as ApiClient, {
      get: (_, name: string) => async (input: unknown) => {
        calls.push([name, input]);
      },
    });
    return { calls, api };
  };

  it("deletes the line, and Annuler puts it back with its own months", async () => {
    const { calls, api } = recorder();
    const line = {
      ...rowFields,
      id: newId(),
      name: "Loyer",
      amount: 78000,
      sortOrder: 2,
    } as unknown as Line;
    const month = "2027-02" as MonthKey;
    const overrides = [
      { lineId: line.id, month, amount: 80000 },
      { lineId: newId(), month, amount: 1 },
    ] as unknown as LineOverride[];
    const undo = await removeLine(api, line, overrides);
    expect(calls).toEqual([["linesDelete", { params: { id: line.id } }]]);
    await undo();
    expect(calls.slice(1)).toEqual([
      [
        "linesCreate",
        { body: { id: line.id, name: "Loyer", amount: 78000, sortOrder: 2 } },
      ],
      [
        "lineOverridesPut",
        { params: { id: line.id, month }, body: { amount: 80000 } },
      ],
    ]);
  });

  it("takes the pot away, and Annuler brings it back", async () => {
    const { calls, api } = recorder();
    const id = newId();
    const undo = await removePot(api, id);
    await undo();
    expect(calls).toEqual([
      ["potsArchive", { params: { id } }],
      ["potsUnarchive", { params: { id } }],
    ]);
  });
});

// SY-32: _Supprimer_ in step 2's sheet, on the real store.
describe("an account or a loan removed at step 2", () => {
  const ID = {
    current: newId(),
    cash: newId(),
    loan: newId(),
    group: newId(),
    line: newId(),
  };
  async function world() {
    const { store } = await emptyStore("2026-12-10" as IsoDate);
    const run: Parameters<typeof removeAccount>[0]["run"] = (command) =>
      runOn(store, command);
    const account = (id: Id, name: string, kind: "current" | "cash" | "loan") =>
      run({
        type: "account.create",
        body: {
          id,
          name,
          kind,
          startingBalance: 100_00,
          startingDate: "2026-12-10" as IsoDate,
        },
      });
    await account(ID.current, "Compte courant", "current");
    await account(ID.cash, "Espèces", "cash");
    await run({
      type: "settings.patch",
      body: { defaultAccountId: ID.current },
    });
    await account(ID.loan, "Prêt auto", "loan");
    await run({
      type: "group.create",
      body: {
        id: ID.group,
        name: "Prêts",
        icon: "request_quote",
        color: "ardoise",
      },
    });
    const line = validateLineForm({
      ...emptyLineForm({
        groupId: ID.group,
        kind: "bill",
        startMonth: "2026-12" as MonthKey,
        defaultAccountId: null,
      }),
      name: "Prêt auto",
      amount: 216_00,
      dueDay: "10",
    });
    if (!line.ok) throw new Error("no line");
    await run({
      type: "line.create",
      body: { ...line.body, id: ID.line, loanAccountId: ID.loan },
    });
    return { store, on: { run, state: () => store.state } };
  }

  it("a loan goes with its payment's line, and Annuler brings both back", async () => {
    const { store, on } = await world();
    const undo = await removeAccount(on, ID.loan);
    expect(store.state.get("account", ID.loan)).toBeNull();
    expect(store.state.get("line", ID.line)).toBeNull();
    await undo();
    expect(store.state.get("account", ID.loan)?.name).toBe("Prêt auto");
    expect(store.state.get("line", ID.line)).toMatchObject({
      amount: 216_00,
      loanAccountId: ID.loan,
    });
  });

  it("the default account passes it on, and takes it back", async () => {
    const { store, on } = await world();
    const settings = () => store.state.all("settings")[0]?.defaultAccountId;
    const undo = await removeAccount(on, ID.current);
    expect(settings()).toBe(ID.cash);
    await undo();
    expect(settings()).toBe(ID.current);
  });

  it("one that can't go says why, and nothing is written", async () => {
    const { store, on } = await world();
    await removeAccount(on, ID.cash);
    await expect(removeAccount(on, ID.current)).rejects.toThrow(
      /compte par défaut/i,
    );
    expect(store.state.get("account", ID.current)?.name).toBe("Compte courant");
    await expect(removeAccount(on, ID.cash)).rejects.toThrow(
      "Ce compte n’existe plus",
    );
  });
});
