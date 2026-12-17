import { expect, it } from "vitest";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { stateFromWorld } from "../../fixtures/state-from-world";
import { accountsBundle } from "../../views/accounts";
import { archiveChoice } from "./archive";

const data = accountsBundle(stateFromWorld(W), { today: W.today });
it("removes a loan reversibly and keeps its plan line", () => {
  const id = X.accounts.pretAuto;
  const a = archiveChoice(data, "loan", id);
  expect(a?.question).toContain("Prêt auto");
  expect(a?.detail).toContain("plan");
  expect(a?.save).toEqual({ type: "account.archive", id });
  expect(a?.undo).toEqual({ type: "account.unarchive", id });
  expect(archiveChoice(data, "loan", X.accounts.livretA)).toBeNull();
});
it("archives only the selected account or pocket, preserving its name for confirmation", () => {
  const pot = archiveChoice(data, "pot", X.pots.voyage);
  expect(pot?.question).toContain("Voyage");
  expect(pot?.save.type).toBe("pot.archive");
  expect(pot?.undo.type).toBe("pot.unarchive");
  expect(archiveChoice(data, "account", X.accounts.livretA)?.save.type).toBe(
    "account.archive",
  );
  expect(archiveChoice(data, "account", X.accounts.pretAuto)).toBeNull();
});
