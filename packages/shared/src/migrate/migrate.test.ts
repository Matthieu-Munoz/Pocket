// The owner's first-run migration (local-first plan, Task B2; design §11.3;
// sign-in.md § The owner's migration): the state machine runs its steps in
// order, resumes after a kill at any of them, and the check compares every
// month's figures and every balance with the legacy server's, stopping on
// the first difference (_Les chiffres ne correspondent pas._).
//
// The legacy server here is the views over the legacy rows (equal to the
// legacy loaders on the seed, Task P3); the rehearsal against the real
// legacy server is apps/web/src/server/legacy/rehearsal.test.ts.
import { afterEach, describe, expect, it } from "vitest";
import type { ExportJson } from "../api/export";
import type { MonthSummary } from "../api/months";
import { exportDataFrom } from "../commands/export";
import { deriveKeys } from "../crypto/envelope";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import {
  type Id,
  type IsoDate,
  type MonthKey,
  newId,
} from "../domain/primitives";
import { exampleWorld as W } from "../fixtures/example-world";
import { stateFromWorld } from "../fixtures/state-from-world";
import { syntheticYear } from "../fixtures/synthetic-year";
import { LocalStore } from "../local/store";
import {
  bytes,
  MemoryAdapter,
  TEST_POCKET_ID,
  testProvider,
} from "../local/test-support";
import type { LocalState } from "../local/types";
import { listAccountsOf, listPotsOf, monthSummaryOf } from "../views/services";
import {
  type LegacyServer,
  MIGRATION_STEPS,
  type MigrationDeps,
  type MigrationStep,
  migrateFromLegacy,
} from "./migrate";

const DEVICE = V.deviceId as Id;
const stores: LocalStore[] = [];
afterEach(() => {
  for (const s of stores.splice(0)) s.close();
});

/** The legacy server's reads over `legacy`, and what each was asked. */
function legacyOver(
  legacy: LocalState,
  today: IsoDate,
  tamper: (s: MonthSummary) => MonthSummary = (s) => s,
) {
  const asked: string[] = [];
  const server: LegacyServer = {
    async summary(month) {
      asked.push(month);
      const s = monthSummaryOf(legacy, month, today);
      if (!s) throw new Error(`no summary for ${month}`);
      return tamper(s);
    },
    async accounts() {
      return [
        ...listAccountsOf(legacy),
        ...listAccountsOf(legacy, { archived: true }),
      ];
    },
    async pots() {
      return [...listPotsOf(legacy), ...listPotsOf(legacy, { archived: true })];
    },
  };
  return { server, asked };
}

/** A device's deps over a fresh store, with every call logged. */
async function device(opts: {
  legacy: LocalState;
  today: IsoDate;
  server?: LegacyServer;
}) {
  const p = testProvider();
  const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
  let adapter = new MemoryAdapter();
  let store: LocalStore | null = null;
  const open = async () => {
    if (!store) {
      store = await LocalStore.open(adapter, p, keys, {
        pocketId: TEST_POCKET_ID,
        deviceId: DEVICE,
        wallMs: () => Date.parse(`${opts.today}T09:00:00.000Z`),
        today: () => opts.today,
        newId,
      });
      stores.push(store);
    }
    return store;
  };
  const calls: string[] = [];
  let saved: MigrationStep | "done" | null = null;
  /** Throws once from the named call: the app killed there. */
  const kills = new Set<string>();
  const kill = (name: string) => {
    if (kills.delete(name)) throw new Error(`killed in ${name}`);
  };
  const exported: ExportJson = exportDataFrom(opts.legacy);
  const server = opts.server ?? legacyOver(opts.legacy, opts.today).server;
  const deps: MigrationDeps = {
    today: () => opts.today,
    progress: {
      async load() {
        return saved;
      },
      async save(next) {
        kill(`save:${next}`);
        saved = next;
      },
    },
    async flushQueue() {
      calls.push("flushQueue");
      kill("flushQueue");
    },
    async fetchExport() {
      calls.push("fetchExport");
      kill("fetchExport");
      return exported;
    },
    store: open,
    legacy: server,
    async discardImport() {
      calls.push("discardImport");
      store?.close();
      store = null;
      adapter = new MemoryAdapter();
    },
    async makeKey() {
      calls.push("makeKey");
      kill("makeKey");
    },
    async upload() {
      calls.push("upload");
      kill("upload");
    },
  };
  return {
    deps,
    calls,
    kills,
    saved: () => saved,
    /** The app restarted: a new store over the same disk. */
    restart() {
      store?.close();
      store = null;
    },
    adapter: () => adapter,
    open,
  };
}

const SEED_TODAY = "2026-12-13" as IsoDate;

describe("migrateFromLegacy", () => {
  it("runs flushQueue → fetchExport → import → check → makeKey → upload, saving each step; the hero before and after, to the cent", async () => {
    const legacy = stateFromWorld(W);
    const d = await device({ legacy, today: SEED_TODAY });
    const heroes: unknown[] = [];
    const steps: MigrationStep[] = [];
    const result = await migrateFromLegacy({
      ...d.deps,
      onStep: (s) => steps.push(s),
      onChecked: (hero) => heroes.push(hero),
    });
    expect(MIGRATION_STEPS).toEqual([
      "flushQueue",
      "fetchExport",
      "import",
      "check",
      "makeKey",
      "upload",
    ]);
    expect(steps).toEqual(MIGRATION_STEPS);
    expect(d.calls).toEqual(["flushQueue", "fetchExport", "makeKey", "upload"]);
    // _Tout est là : 785,65 € à dépenser jusqu’au 4 janvier, comme avant._
    const hero = { leftToSpend: 78565, until: "2027-01-04" };
    expect(result).toEqual({ status: "done", hero });
    expect(heroes).toEqual([hero]);
    expect(d.saved()).toBe("done");
    // Every legacy row is a record of the store, sealed on its disk.
    const store = await d.open();
    expect(store.state.all("transaction").length).toBe(
      legacy.all("transaction").length,
    );
    expect(d.adapter().journal.size).toBeGreaterThan(0);
  });

  it("a finished migration doesn't run again", async () => {
    const d = await device({ legacy: stateFromWorld(W), today: SEED_TODAY });
    await migrateFromLegacy(d.deps);
    d.calls.length = 0;
    const again = await migrateFromLegacy(d.deps);
    expect(again.status).toBe("done");
    expect(d.calls).toEqual([]);
  });

  for (const step of MIGRATION_STEPS) {
    it(`killed during ${step}: the next run resumes there, nothing done twice that was saved`, async () => {
      const d = await device({ legacy: stateFromWorld(W), today: SEED_TODAY });
      const killAt: Record<MigrationStep, string> = {
        flushQueue: "flushQueue",
        fetchExport: "fetchExport",
        // The import committed, the app killed before it saved the step.
        import: "save:check",
        // The check passed, the app killed before it saved the step.
        check: "save:makeKey",
        makeKey: "makeKey",
        upload: "upload",
      };
      d.kills.add(killAt[step]);
      await expect(migrateFromLegacy(d.deps)).rejects.toThrow(/killed/);
      d.restart();
      const before = d.calls.length;
      const result = await migrateFromLegacy(d.deps);
      expect(result.status).toBe("done");
      const rerun = d.calls.slice(before);
      const index = MIGRATION_STEPS.indexOf(step);
      // The steps before the killed one aren't called again; an import
      // resumes by fetching the export again (the file isn't kept).
      const expected = [
        "flushQueue",
        "fetchExport",
        "makeKey",
        "upload",
      ].filter(
        (s) =>
          MIGRATION_STEPS.indexOf(s as MigrationStep) >= index ||
          (s === "fetchExport" && step === "import"),
      );
      expect(rerun, step).toEqual(expected);
      // Imported once: the same records whatever the kill.
      const store = await d.open();
      expect(store.state.all("transaction").length).toBe(
        stateFromWorld(W).all("transaction").length,
      );
    });
  }

  // Phase 7, R2: killed at every point, a step's work done or not, its
  // save done or not: the next run ends done, the records imported once.
  // (import and check have no call of their own to kill: their kill is the
  // save after them.)
  const KILL_POINTS = [
    "flushQueue",
    "fetchExport",
    "makeKey",
    "upload",
    ...[...MIGRATION_STEPS.slice(1), "done"].map((s) => `save:${s}`),
  ];
  for (const point of KILL_POINTS) {
    it(`killed at ${point}: resumes, done, imported once`, async () => {
      const d = await device({ legacy: stateFromWorld(W), today: SEED_TODAY });
      d.kills.add(point);
      await expect(migrateFromLegacy(d.deps)).rejects.toThrow(/killed/);
      d.restart();
      const result = await migrateFromLegacy(d.deps);
      expect(result.status).toBe("done");
      expect(d.saved()).toBe("done");
      const store = await d.open();
      expect(store.state.all("transaction").length).toBe(
        stateFromWorld(W).all("transaction").length,
      );
      // The key made and the upload sent at least once, after the check.
      const calls = d.calls;
      expect(calls).toContain("makeKey");
      expect(calls.lastIndexOf("upload")).toBeGreaterThan(
        calls.lastIndexOf("makeKey"),
      );
    });
  }

  it("killed twice in a row at the same step, then let run: done, imported once", async () => {
    const d = await device({ legacy: stateFromWorld(W), today: SEED_TODAY });
    for (let i = 0; i < 2; i++) {
      d.kills.add("save:check");
      await expect(migrateFromLegacy(d.deps)).rejects.toThrow(/killed/);
      d.restart();
    }
    expect((await migrateFromLegacy(d.deps)).status).toBe("done");
    const store = await d.open();
    expect(store.state.all("transaction").length).toBe(
      stateFromWorld(W).all("transaction").length,
    );
  });

  it("the check stops on the first different month figure: nothing kept, back to step one", async () => {
    const legacy = stateFromWorld(W);
    const { server, asked } = legacyOver(legacy, SEED_TODAY, (s) =>
      s.month === "2026-10"
        ? { ...s, figures: { ...s.figures, spent: s.figures.spent + 1 } }
        : s,
    );
    const d = await device({ legacy, today: SEED_TODAY, server });
    const result = await migrateFromLegacy(d.deps);
    expect(result).toMatchObject({
      status: "checkFailed",
      difference: { kind: "month", month: "2026-10", field: "spent" },
    });
    if (result.status !== "checkFailed") throw new Error("passed");
    expect(result.difference).toMatchObject({
      legacy: expect.any(Number),
      local: expect.any(Number),
    });
    // Months after the first difference aren't asked for.
    expect(asked.at(-1)).toBe("2026-10");
    expect(d.calls).toEqual(["flushQueue", "fetchExport", "discardImport"]);
    expect(d.saved()).toBe("flushQueue");
    // _Réessayer_ starts again from step one.
    const retry = await migrateFromLegacy(d.deps);
    expect(retry.status).toBe("checkFailed");
    expect(d.calls.slice(3, 5)).toEqual(["flushQueue", "fetchExport"]);
  });

  it("an empty legacy budget (no start day yet, nothing set up) is no difference: done, with no hero", async () => {
    // The export of a legacy database where nobody has set anything up: the
    // settings row alone. The legacy server has no month to answer for.
    const full = exportDataFrom(stateFromWorld(W));
    const empty: ExportJson = {
      ...full,
      settings: { ...full.settings, setupStep: "start-day", setupDoneAt: null },
      rules: [],
      accounts: [],
      pots: [],
      groups: [],
      lines: [],
      overrides: [],
      transactions: [],
      tags: [],
      pendingTransfers: [],
      carried: [],
      closes: [],
      checkIns: [],
      closedMonthEdits: [],
    };
    const p = testProvider();
    const scratch = await LocalStore.open(
      new MemoryAdapter(),
      p,
      await deriveKeys(p, bytes(V.dataKey), V.epoch),
      {
        pocketId: TEST_POCKET_ID,
        deviceId: DEVICE,
        wallMs: () => Date.parse(`${SEED_TODAY}T09:00:00.000Z`),
        today: () => SEED_TODAY,
        newId,
      },
    );
    stores.push(scratch);
    await scratch.run({ type: "legacy.import", body: empty });
    const { server, asked } = legacyOver(scratch.state, SEED_TODAY);
    const d = await device({
      legacy: scratch.state,
      today: SEED_TODAY,
      server,
    });
    const heroes: unknown[] = [];
    const result = await migrateFromLegacy({
      ...d.deps,
      onChecked: (hero) => heroes.push(hero),
    });
    expect(result).toEqual({ status: "done", hero: null });
    expect(asked).toEqual([]);
    expect(heroes).toEqual([]);
    expect(d.calls).toEqual(["flushQueue", "fetchExport", "makeKey", "upload"]);
    // Resumed once done: still no hero, no throw.
    expect(await migrateFromLegacy(d.deps)).toEqual({
      status: "done",
      hero: null,
    });
  });

  it("the check compares every account and pot balance, archived ones included", async () => {
    const legacy = stateFromWorld(W);
    const base = legacyOver(legacy, SEED_TODAY).server;
    const [pot] = await base.pots();
    if (!pot) throw new Error("no pot");
    const server: LegacyServer = {
      ...base,
      async pots() {
        return (await base.pots()).map((p) =>
          p.id === pot.id ? { ...p, balance: p.balance - 100 } : p,
        );
      },
    };
    const d = await device({ legacy, today: SEED_TODAY, server });
    const result = await migrateFromLegacy(d.deps);
    expect(result).toEqual({
      status: "checkFailed",
      difference: {
        kind: "pot",
        id: pot.id,
        legacy: pot.balance - 100,
        local: pot.balance,
      },
    });
  });

  it("an account the legacy server has and the store doesn't is a difference", async () => {
    const legacy = stateFromWorld(W);
    const base = legacyOver(legacy, SEED_TODAY).server;
    const [account] = await base.accounts();
    if (!account) throw new Error("no account");
    const ghost = { ...account, id: "0193a5b2-7c00-7000-8000-00000000abcd" };
    const server: LegacyServer = {
      ...base,
      async accounts() {
        return [...(await base.accounts()), ghost as typeof account];
      },
    };
    const d = await device({ legacy, today: SEED_TODAY, server });
    expect(await migrateFromLegacy(d.deps)).toEqual({
      status: "checkFailed",
      difference: {
        kind: "account",
        id: ghost.id,
        legacy: ghost.balance,
        local: null,
      },
    });
  });

  it("a synthetic year (2 000 transactions, juillet → novembre closed) checks to the cent, every month from the first to 12 after today's", async () => {
    const world = syntheticYear(1);
    const legacy = stateFromWorld(world);
    const { server, asked } = legacyOver(legacy, world.today);
    const d = await device({ legacy, today: world.today, server });
    const result = await migrateFromLegacy(d.deps);
    expect(result.status).toBe("done");
    expect(asked[0]).toBe("2026-07");
    expect(asked.at(-1)).toBe("2028-06" as MonthKey);
    expect(asked.length).toBe(24);
    // The views take about 0,4 s a month over a year of rows (both sides
    // here): Phase 7's perf-pass.
  }, 120_000);
});
