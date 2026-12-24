import { describe, expect, it } from "vitest";
import { apiRoutes } from "../api/routes";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { COMMAND_TYPES, type CommandInput, commandSchema } from "./types";

const DEC = "2026-12";
const id = X.transactions.pharmacie;

/** Each legacy write route (and the phone's sync kinds) and its command. */
const ROUTE_COMMANDS = {
  settingsPatch: "settings.patch",
  settingsStartDay: "settings.startDay",
  setupPatch: "setup.patch",
  setupBeforePocket: "beforePocket.set",
  accountsCreate: "account.create",
  accountsPatch: "account.patch",
  accountsArchive: "account.archive",
  accountsUnarchive: "account.unarchive",
  accountsCorrect: "account.correct",
  potsCreate: "pot.create",
  potsPatch: "pot.patch",
  potsArchive: "pot.archive",
  potsUnarchive: "pot.unarchive",
  groupsCreate: "group.create",
  groupsPatch: "group.patch",
  groupsArchive: "group.archive",
  groupsUnarchive: "group.unarchive",
  groupsDelete: "group.delete",
  linesCreate: "line.create",
  linesPatch: "line.patch",
  linesDelete: "line.delete",
  linesArchive: "line.archive",
  linesUnarchive: "line.unarchive",
  lineOverridesPut: "lineOverride.put",
  lineOverridesDelete: "lineOverride.delete",
  linesInstalment: "instalment.create",
  linesSetAside: "setAside.create",
  transactionsUpsert: "transaction.upsert",
  transactionsDelete: "transaction.delete",
  transactionsRestore: "transaction.restore",
  dueValidate: "due.validate",
  dueSkip: "due.skip",
  planMove: "plan.move",
  transfersDone: "transfer.done",
  transfersUpdate: "transfer.update",
  transfersDelete: "transfer.delete",
  transfersRestore: "transfer.restore",
  closeMonth: "month.close",
  reopenMonth: "month.reopen",
  checkInDone: "checkIn.done",
} as const;

/** One valid example of every command. */
const EXAMPLES: CommandInput[] = [
  { type: "settings.patch", body: { reminders: { dailyEnabled: false } } },
  { type: "settings.startDay", body: { startDay: 1 } },
  { type: "setup.patch", body: { done: true } },
  {
    type: "beforePocket.set",
    body: { lines: [], spent: [{ lineId: null, amount: 1200 }] },
  },
  {
    type: "account.create",
    body: {
      name: "Compte joint",
      kind: "current",
      startingBalance: 0,
      startingDate: "2026-12-01",
    },
  },
  { type: "account.patch", id, body: { name: "Courant" } },
  { type: "account.archive", id },
  { type: "account.unarchive", id },
  { type: "account.correct", id, body: { balance: 139516 } },
  {
    type: "pot.create",
    body: {
      accountId: X.accounts.livretA,
      name: "Vélo",
      icon: "pedal_bike",
      startingBalance: 0,
    },
  },
  { type: "pot.patch", id, body: { name: "Vélo électrique" } },
  { type: "pot.archive", id },
  { type: "pot.unarchive", id },
  {
    type: "group.create",
    body: { name: "Maison", icon: "home", color: "menthe" },
  },
  { type: "group.patch", id, body: { color: "lilas" } },
  { type: "group.archive", id },
  { type: "group.unarchive", id, only: X.lines.courses },
  { type: "group.delete", id },
  {
    type: "line.create",
    body: {
      groupId: X.groups.abonnements,
      name: "Musique",
      kind: "bill",
      amount: 1099,
      frequency: "monthly",
      dueDay: 12,
      startMonth: DEC,
    },
  },
  { type: "line.patch", id, body: { amount: 1199 } },
  { type: "line.delete", id },
  { type: "line.archive", id },
  { type: "line.unarchive", id },
  {
    type: "lineOverride.put",
    lineId: X.lines.courses,
    month: DEC,
    body: { amount: 0 },
  },
  { type: "lineOverride.delete", lineId: X.lines.courses, month: DEC },
  {
    type: "instalment.create",
    body: {
      groupId: X.groups.prets,
      name: "Canapé",
      total: 90000,
      count: 3,
      firstMonth: "2027-01",
      dueDay: 8,
      accountId: X.accounts.compteCourant,
    },
  },
  {
    type: "setAside.create",
    body: {
      billName: "Contrôle technique",
      billAmount: 9000,
      frequency: "yearly",
      billMonth: "2027-05",
      billDueDay: 20,
      billGroupId: X.groups.transport,
      savingsGroupId: X.groups.epargne,
      accountId: X.accounts.compteCourant,
      pot: { potId: X.pots.provision },
      monthlyAmount: 750,
      fromMonth: DEC,
      savingsDueDay: 5,
    },
  },
  {
    type: "transaction.upsert",
    id,
    body: {
      type: "expense",
      amount: 740,
      date: "2026-12-09",
      accountId: X.accounts.compteCourant,
      name: "Pharmacie",
    },
  },
  { type: "transaction.delete", id },
  { type: "transaction.restore", id },
  {
    type: "due.validate",
    body: {
      lineId: X.lines.electricite,
      month: DEC,
      amount: 7120,
      accountId: X.accounts.compteCourant,
      date: "2026-12-10",
    },
  },
  { type: "due.skip", body: { lineId: X.lines.electricite, month: DEC } },
  {
    type: "plan.move",
    body: {
      month: DEC,
      fromLineId: X.lines.sorties,
      toLineId: X.lines.courses,
      amount: 2000,
    },
  },
  { type: "transfer.done", id, body: { date: "2026-12-10" } },
  { type: "transfer.update", id, body: { amount: 17000 } },
  { type: "transfer.delete", id },
  { type: "transfer.restore", id },
  {
    type: "month.close",
    month: DEC,
    body: { leftoverChoice: { kind: "carry" } },
  },
  { type: "month.reopen", month: DEC },
  { type: "checkIn.done", body: { week: "2026-12-10" } },
  { type: "account.monthStart", id, body: { startDay: 2 } },
  { type: "account.star", id, body: { starred: true } },
  {
    type: "month.begin",
    body: {
      balances: [{ accountId: id, balance: -1200 }],
      kept: [id],
      amounts: [{ lineId: id, amount: 2000 }],
      early: [{ lineId: id, amount: 240000 }],
    },
  },
  { type: "month.undoRestart" },
  {
    type: "transaction.activity",
    transaction: W.transactions.find((t) => t.id === id),
    action: { kind: "split", amount: 125, lineId: X.lines.courses },
  },
  { type: "future.save", action: { kind: "resume", id } },
  { type: "automatic.materialize" },
  { type: "icons.move" },
  {
    type: "legacy.import",
    body: {
      version: 1,
      exportedAt: "2026-12-10T18:00:00.000Z",
      settings: W.settings,
      rules: W.rules,
      accounts: W.accounts,
      pots: W.pots,
      groups: W.groups,
      lines: W.lines,
      overrides: W.overrides,
      transactions: W.transactions,
      tags: W.tags,
      pendingTransfers: W.pendingTransfers,
      carried: W.carried,
      closes: W.closes,
      checkIns: [],
      closedMonthEdits: [],
    },
  },
  { type: "checkIn.keepUnplanned", body: { transactionId: id } },
  { type: "checkIn.unkeepUnplanned", body: { transactionId: id } },
  { type: "tag.rename", id, body: { name: "Vacances" } },
  { type: "tag.delete", id },
  {
    type: "tag.undo",
    tag: W.tags[0],
    into: null,
    made: false,
    rows: [{ id, at: 0, kept: false }],
  },
  { type: "account.delete", id },
  { type: "account.restore", id },
  { type: "pot.delete", id },
  { type: "pot.restore", id },
  {
    type: "plan.restore",
    closed: ["2026-11"],
    rows: [{ kind: "line", id, before: W.lines[0], after: null }],
  },
  { type: "line.postpone", id, month: "2026-12" },
] as CommandInput[];

describe("Command", () => {
  it("is one variant per write, named area.verb", () => {
    expect(COMMAND_TYPES).toEqual([
      ...Object.values(ROUTE_COMMANDS),
      "account.monthStart",
      "account.star",
      "month.begin",
      "month.undoRestart",
      "transaction.activity",
      "future.save",
      "automatic.materialize",
      "icons.move",
      "legacy.import",
      "checkIn.keepUnplanned",
      "checkIn.unkeepUnplanned",
      "tag.rename",
      "tag.delete",
      "tag.undo",
      "account.delete",
      "account.restore",
      "pot.delete",
      "pot.restore",
      "plan.restore",
      "line.postpone",
    ]);
    for (const type of COMMAND_TYPES) {
      expect(type).toMatch(/^[a-z][A-Za-z]*\.[a-z][A-Za-z]*$/);
    }
  });

  it("covers every legacy write route", () => {
    for (const name of Object.keys(ROUTE_COMMANDS)) {
      const route = apiRoutes[name as keyof typeof ROUTE_COMMANDS];
      expect(route, name).toBeDefined();
      expect(route.method).not.toBe("GET");
    }
  });

  it("parses one valid example of each", () => {
    expect(EXAMPLES.map((c) => c.type)).toEqual(COMMAND_TYPES);
    for (const c of EXAMPLES) {
      expect(commandSchema.safeParse(c).error?.issues ?? [], c.type).toEqual(
        [],
      );
    }
  });

  it("applies the request schemas' defaults", () => {
    const upsert = commandSchema.parse(EXAMPLES[27]);
    expect(upsert.type).toBe("transaction.upsert");
    if (upsert.type === "transaction.upsert") {
      expect(upsert.body.tags).toEqual([]);
      expect(upsert.body.lineId).toBeNull();
    }
  });

  it.each([
    ["an unknown type", { type: "transaction.purge", id }],
    ["a missing id", { type: "transaction.delete" }],
    ["an id that isn't a UUID", { type: "account.archive", id: "loyer" }],
    [
      "a body failing its route's rules",
      {
        type: "transaction.upsert",
        id,
        body: {
          type: "transfer",
          amount: 100,
          date: "2026-12-09",
          accountId: X.accounts.compteCourant,
        },
      },
    ],
    [
      "euros instead of cents",
      { type: "transfer.update", id, body: { amount: 170.5 } },
    ],
    [
      "a start day past 31",
      { type: "account.monthStart", id, body: { startDay: 32 } },
    ],
    ["a start day left out", { type: "account.monthStart", id, body: {} }],
    ["a bad month", { type: "month.reopen", month: "2026-13" }],
  ])("refuses %s", (_name, input) => {
    expect(commandSchema.safeParse(input).success).toBe(false);
  });
});
