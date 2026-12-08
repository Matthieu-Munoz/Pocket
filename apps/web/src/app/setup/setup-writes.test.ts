import {
  type Account,
  ApiError,
  type Group,
  type Id,
  type IsoDate,
  type Line,
  type MonthKey,
  newId,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { emptyLineForm, validateLineForm } from "@/ui/plan/line-form";
import { initialGroupItems } from "./setup-steps";
import {
  type AccountSave,
  type AccountsApi,
  type GroupsApi,
  saveAccount,
  saveGroupItems,
  withGroupIds,
} from "./setup-writes";

const NOW = "2026-12-08T10:00:00.000Z";
const rowFields = { createdAt: NOW, updatedAt: NOW, archivedAt: null };

type Kind = "list" | "create" | "patch" | "delete";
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
  };

  return {
    api: api as unknown as GroupsApi & AccountsApi,
    groups,
    accounts,
    lines,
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
  icon: "request_quote",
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

describe("step 2's loan survives a failure partway (review: non-idempotent write)", () => {
  // Prêt auto: 3 240 € left, 216 € a month on the 10th (setup.md § Step 2).
  const loanSave = (): AccountSave => ({
    ids: { account: newId(), group: newId(), line: newId() },
    account: null,
    name: "Prêt auto",
    kind: "loan",
    balance: 324000,
    today: "2026-12-08" as IsoDate,
    isDefault: false,
    defaultAccountId: null,
    loanLine: (groupId) => {
      const check = validateLineForm({
        ...emptyLineForm({
          groupId,
          kind: "bill",
          startMonth: "2026-12" as MonthKey,
          defaultAccountId: null,
        }),
        name: "Prêt auto",
        amount: 21600,
        dueDay: "10",
        automatic: true,
      });
      return check.ok ? check.body : null;
    },
  });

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
