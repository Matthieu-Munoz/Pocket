// Réglages' data from the browser's store (local-first plan, Task WM1).
import { type Id, type IsoDate, settingsBundle } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld as W,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { settingsDataOf, shownDefaultAccount } from "./settings-view";

const today = "2026-12-10" as IsoDate;
const bundle = settingsBundle(stateFromWorld(W), { today });

describe("settingsDataOf", () => {
  it("the rules, the setup, the default account and its choices", () => {
    const data = settingsDataOf(bundle, {
      version: "0.1.0",
      syncedAt: "2026-12-10T13:32:00.000Z",
    });
    expect(data.today).toBe(today);
    expect(data.rules).toEqual(W.rules);
    expect(data.setupDone).toBe(true);
    expect(data.defaultAccountId).toBe(exampleIds.accounts.compteCourant);
    expect(data.accounts.map((a) => a.id)).toContain(
      exampleIds.accounts.compteCourant as Id,
    );
    expect(data.accounts.map((a) => a.id)).not.toContain(
      exampleIds.accounts.pretEtudiant as Id,
    );
  });

  it("the footer: the version and the last complete sync (settings.md § App update)", () => {
    expect(
      settingsDataOf(bundle, {
        version: "0.1.0",
        syncedAt: "2026-12-10T13:32:00.000Z",
      }).footer,
    ).toBe("Pocket 0.1.0, synchronisé à 14:32");
    expect(
      settingsDataOf(bundle, { version: "0.1.0", syncedAt: null }).footer,
    ).toBe("Pocket 0.1.0");
  });
});

describe("shownDefaultAccount (the select follows the store; review nit)", () => {
  const a = "a" as Id;
  const b = "b" as Id;
  const c = "c" as Id;
  it("no change of its own: the store's default, a change pulled from another device included", () => {
    expect(shownDefaultAccount(a, null)).toBe("a");
    expect(shownDefaultAccount(c, null)).toBe("c");
    expect(shownDefaultAccount(null, null)).toBe("");
  });
  it("its own change: shown while it saves, and until the store holds it", () => {
    expect(shownDefaultAccount(a, { id: b, from: a })).toBe("b");
    expect(shownDefaultAccount(b, { id: b, from: a })).toBe("b");
  });
  it("then another device's change shows", () => {
    expect(shownDefaultAccount(c, { id: b, from: a })).toBe("c");
  });
});
