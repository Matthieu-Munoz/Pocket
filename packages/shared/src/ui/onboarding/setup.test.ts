import { describe, expect, it } from "vitest";
import type { CommandInput } from "../../commands/types";
import type { Id, IsoDate, MonthKey } from "../../domain/primitives";
import { SETUP_STEPS, type SetupStep } from "../../domain/settings";
import { TestStore } from "../../views/testing";
import { isGroupIcon } from "../group-icons";
import {
  firstRunScreen,
  flowStep,
  flowStepLabel,
  SETUP_FLOW,
  setupSlip,
} from "./setup-flow";
import {
  newStarterIds,
  newUsualIds,
  STARTER_GROUPS,
  savingsPlace,
  starterGroupCommands,
  USUAL_LINES,
  type UsualIds,
  type UsualKey,
  usualDay,
  usualDayStep,
  usualLeft,
  usualLineCommands,
  usualOf,
} from "./usual-lines";

const at = { today: "2026-12-10" as IsoDate, month: "2026-12" as MonthKey };
const usual = (key: UsualKey) => {
  const u = USUAL_LINES.find((x) => x.key === key);
  if (!u) throw new Error(key);
  return u;
};
const runAll = (s: TestStore, commands: CommandInput[]) => {
  for (const c of commands) s.ok(c as never);
};
const save = (
  s: TestStore,
  key: UsualKey,
  ids: UsualIds = newUsualIds(s.ctx.newId),
  amount = 5_000,
) => {
  const u = usual(key);
  const line = s.all("line").find((l) => l.name === u.name) ?? null;
  const commands = usualLineCommands(
    s.state,
    { usual: u, amount, day: u.day, line, accountId: null },
    ids,
    at,
  );
  runAll(s, commands);
  return commands;
};
const names = (s: TestStore) =>
  s
    .all("group")
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((g) => g.name);
const STARTERS = STARTER_GROUPS.map((g) => g.name);

describe("the four steps", () => {
  it("every stored step reopens on one of them", () => {
    expect(SETUP_STEPS.map(flowStep)).toEqual([
      "start-day",
      "accounts",
      "lines",
      "lines",
      "lines",
      "already",
    ]);
    expect(SETUP_FLOW.map(flowStepLabel)).toEqual([
      "Étape 1 sur 4",
      "Étape 2 sur 4",
      "Étape 3 sur 4",
      "Étape 4 sur 4",
    ]);
  });
});

describe("what a launch opens", () => {
  const at = (step: SetupStep | null, doneAt: string | null = null) => ({
    step,
    doneAt,
  });
  it("the tour, then setup, until step 1 is saved", () => {
    expect(firstRunScreen(at("start-day"), { tour: false })).toBe("tour");
    expect(firstRunScreen(at("start-day"), { tour: true })).toBe("setup");
  });
  it("nothing for a setup begun or done", () => {
    for (const step of SETUP_STEPS.slice(1))
      expect(firstRunScreen(at(step), { tour: false })).toBeNull();
    const done = at("start-day", "2026-12-10T10:00:00.000Z");
    expect(firstRunScreen(done, { tour: false })).toBeNull();
    expect(firstRunScreen(at(null), { tour: false })).toBeNull();
  });
  it("Home's slip says where setup is", () => {
    expect(setupSlip(false).button).toBe("Commencer");
    expect(setupSlip(true)).toMatchObject({
      button: "Reprendre",
      spoken: "Reprendre les premiers pas",
    });
  });
});

describe("the starter groups", () => {
  it("are made once, in order", () => {
    const s = new TestStore(null, at.today);
    const ids = newUsualIds(s.ctx.newId).groups;
    runAll(s, starterGroupCommands(s.state, ids));
    expect(names(s)).toEqual(STARTERS);
    expect(starterGroupCommands(s.state, ids)).toEqual([]);
    expect(
      starterGroupCommands(s.state, newUsualIds(s.ctx.newId).groups),
    ).toEqual([]);
  });

  it("finish after a press that failed halfway", () => {
    const s = new TestStore(null, at.today);
    const ids = newUsualIds(s.ctx.newId).groups;
    runAll(s, starterGroupCommands(s.state, ids).slice(0, 4));
    expect(names(s)).toHaveLength(4);
    runAll(s, starterGroupCommands(s.state, ids));
    expect(names(s)).toEqual(STARTERS);
  });

  it("go before Prêts, which a loan made", () => {
    const s = new TestStore(null, at.today);
    s.ok({
      type: "group.create",
      body: {
        id: s.ctx.newId(),
        name: "Prêts",
        icon: "account_balance",
        color: "ardoise",
        sortOrder: 0,
      },
    } as never);
    runAll(s, starterGroupCommands(s.state, newUsualIds(s.ctx.newId).groups));
    expect(names(s)).toEqual([...STARTERS, "Prêts"]);
  });

  it("leave the groups chosen in the old step alone", () => {
    const s = new TestStore(null, at.today);
    s.ok({
      type: "group.create",
      body: {
        id: s.ctx.newId(),
        name: "Courses",
        icon: "shopping_cart",
        color: "menthe",
      },
    } as never);
    expect(
      starterGroupCommands(s.state, newUsualIds(s.ctx.newId).groups),
    ).toEqual([]);
    save(s, "loyer");
    expect(names(s).sort()).toEqual(["Courses", "Logement"]);
  });
});

describe("the usual lines", () => {
  it("have icons the app can draw and a group each", () => {
    for (const u of USUAL_LINES) {
      expect(isGroupIcon(u.icon)).toBe(true);
      expect(STARTERS).toContain(u.group);
    }
  });

  it.each(USUAL_LINES.map((u) => u.key))("%s saves, and saves once", (key) => {
    const s = new TestStore(null, at.today);
    const ids = newUsualIds(s.ctx.newId);
    save(s, key, ids);
    const lines = s.all("line");
    expect(lines).toHaveLength(1);
    const line = lines[0];
    if (!line) throw new Error("line");
    const u = usual(key);
    expect(line).toMatchObject({
      name: u.name,
      kind: u.kind,
      amount: 5_000,
      dueDay: u.day,
      frequency: "monthly",
    });
    expect(usualOf(line)?.key).toBe(key);
    expect(usualLeft(lines)).toHaveLength(USUAL_LINES.length - 1);
    expect(names(s)).toEqual(STARTERS);
    // The same sheet again changes the amount only.
    const again = save(s, key, ids, 6_000);
    expect(again.map((c) => c.type)).toEqual(["line.patch"]);
    expect(s.all("line")).toHaveLength(1);
    expect(s.all("line")[0]?.amount).toBe(6_000);
    expect(s.all("pot").length).toBe(key === "epargne" ? 1 : 0);
  });

  it("a save cut at any command finishes with the same ids", () => {
    const whole = new TestStore(null, at.today);
    const count = save(whole, "epargne").length;
    for (let cut = 0; cut < count; cut++) {
      const s = new TestStore(null, at.today);
      const ids = newUsualIds(s.ctx.newId);
      const u = usual("epargne");
      const input = {
        usual: u,
        amount: 5_000,
        day: u.day,
        line: null,
        accountId: null,
      };
      runAll(s, usualLineCommands(s.state, input, ids, at).slice(0, cut));
      runAll(s, usualLineCommands(s.state, input, ids, at));
      expect([
        s.all("line").length,
        s.all("pot").length,
        s.all("account").length,
        s.all("group").length,
      ]).toEqual([1, 1, 1, STARTERS.length]);
    }
  });

  it.each(USUAL_LINES.map((u) => u.key))(
    "%s cut at any command keeps the groups already chosen",
    (key) => {
      const u = usual(key);
      const chosen = ["Courses", "Sorties"];
      const start = () => {
        const s = new TestStore(null, at.today);
        for (const name of chosen)
          s.ok({
            type: "group.create",
            body: {
              ...STARTER_GROUPS.find((g) => g.name === name),
              id: s.ctx.newId(),
            },
          } as never);
        return s;
      };
      const input = {
        usual: u,
        amount: 5_000,
        day: u.day,
        line: null,
        accountId: null,
      };
      const whole = start();
      const count = usualLineCommands(
        whole.state,
        input,
        newUsualIds(whole.ctx.newId),
        at,
      ).length;
      for (let cut = 0; cut <= count; cut++) {
        const s = start();
        const ids = newUsualIds(s.ctx.newId);
        runAll(s, usualLineCommands(s.state, input, ids, at).slice(0, cut));
        runAll(s, usualLineCommands(s.state, input, ids, at));
        expect(names(s).sort()).toEqual(
          [...new Set([...chosen, u.group])].sort(),
        );
        expect(s.all("line")).toHaveLength(1);
      }
    },
  );

  it("a starter set cut by one sheet is finished by the next", () => {
    const s = new TestStore(null, at.today);
    const groups = newStarterIds(s.ctx.newId);
    runAll(s, starterGroupCommands(s.state, groups).slice(0, 3));
    save(s, "salaire", newUsualIds(s.ctx.newId, groups));
    expect(names(s)).toEqual(STARTERS);
  });

  it("Épargne uses the pot there is, else the savings account", () => {
    const s = new TestStore(null, at.today);
    expect(savingsPlace(s.state)).toEqual({ kind: "newAccount" });
    const account = s.ctx.newId();
    s.ok({
      type: "account.create",
      body: {
        id: account,
        name: "Livret A",
        kind: "savings",
        startingBalance: 0,
        startingDate: at.today,
      },
    } as never);
    expect(savingsPlace(s.state)).toEqual({
      kind: "newPot",
      accountId: account,
    });
    save(s, "epargne");
    expect(s.all("account")).toHaveLength(1);
    const pot = s.all("pot")[0];
    expect(savingsPlace(s.state)).toEqual({
      kind: "pot",
      id: pot?.id as Id,
      name: "Épargne",
    });
  });

  it("a line the short sheet can't say in full opens the editor", () => {
    const s = new TestStore(null, at.today);
    save(s, "loyer");
    const line = s.all("line")[0];
    if (!line) throw new Error("line");
    expect(usualOf({ ...line, frequency: "yearly" })).toBeNull();
    expect(usualOf({ ...line, name: "Garage" })).toBeNull();
    expect(usualOf({ ...line, instalmentCount: 3 })).toBeNull();
  });

  it("its day in words, and one day more or less", () => {
    expect(usualDay({ kind: "bill" }, 1)).toBe("prélevé le 1er");
    expect(usualDay({ kind: "income" }, 5)).toBe("reçu le 5");
    expect(usualDay({ kind: "savings" }, 28)).toBe("versé le 28");
    expect(usualDayStep(31, 1)).toBe(1);
    expect(usualDayStep(1, -1)).toBe(31);
  });
});
