import type { IsoDate, MonthKey } from "@pocket/shared";
import { planBundle } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { accountsFrom } from "@/data/accounts-data";
import { monthInputFor } from "@/data/month-input";
import { localDataOf } from "./local-data";

const today = "2026-12-10" as IsoDate;
const DEC = "2026-12" as MonthKey;
const NOW = "2026-12-10T08:00:00.000Z";
const state = stateFromWorld(W);

// The one `LocalData` builder: Home, Activity, Close, the reminders, and
// Plan, setup and Comptes (ui/plan/pocket-store.ts) all read it.
describe("localDataOf, as Plan, setup and Comptes read it", () => {
  const data = localDataOf(state, today, NOW);

  it("reads the store as the screens read the cache: every row, archived ones too", () => {
    const b = planBundle(state, { today, month: DEC });
    expect(data.today).toBe(today);
    expect(data.serverTime).toBe(NOW);
    expect(data.settings).toEqual(b.settings);
    expect(data.rules).toEqual(b.rules);
    expect(data.groups.map((g) => g.id).sort()).toEqual(
      [...b.groups, ...b.archivedGroups].map((g) => g.id).sort(),
    );
    expect(data.lines.map((l) => l.id).sort()).toEqual(
      [...b.lines, ...b.archivedLines].map((l) => l.id).sort(),
    );
    expect(data.overrides).toHaveLength(b.overrides.length);
    // Every row is on the phone the moment it is written.
    expect(new Set(Object.values(data.delivery))).toEqual(new Set(["sent"]));
    expect(data.failures).toEqual({});
  });

  it("answers every month from the first budget month to the current one (no server summary)", () => {
    expect(data.months[0]).toBe(W.rules[0]?.fromMonth);
    expect(data.months.at(-1)).toBe(DEC);
    // The oldest month is answered from the store, not fetched.
    expect(monthInputFor(data, data.months[0] as MonthKey, today)).not.toBe(
      null,
    );
  });

  it("Comptes from it: Livret A 620000 = Voyage 180000 + Épargne générale 408000 + Provision assurance auto 11668 + Non attribué 20332", () => {
    const acc = accountsFrom(data, true);
    const livret = acc.accounts.find((a) => a.id === X.accounts.livretA);
    expect(livret?.balance).toBe(620000);
    const inLivret = acc.pots.filter((p) => p.accountId === X.accounts.livretA);
    const byName = Object.fromEntries(inLivret.map((p) => [p.name, p.balance]));
    expect(byName).toEqual({
      Voyage: 180000,
      "Épargne générale": 408000,
      "Provision assurance auto": 11668,
    });
    const assigned = inLivret.reduce((s, p) => s + p.balance, 0);
    expect((livret?.balance ?? 0) - assigned).toBe(20332);
  });

  it("before setup's start day: no months, no carries, the lists still there", () => {
    const empty = localDataOf(stateFromWorld({ ...W, rules: [] }), today, NOW);
    expect(empty.rules).toEqual([]);
    expect(empty.months).toEqual([]);
    expect(empty.carried).toEqual([]);
    expect(empty.accounts.length).toBeGreaterThan(0);
  });
});
