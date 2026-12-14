// Réglages' data from the browser's store (local-first plan, Task WM1).
import { type Id, type IsoDate, settingsBundle } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld as W,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { settingsDataOf } from "./settings-view";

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
