// The new sheet only stops on a bill the lock's `known()` would find
// (prototypes/abonnements/app.js:33): more than 3 letters, and the bill's
// name starts with what was typed. A shorter or partial name is a new
// subscription, never a car insurance attached by mistake.
import { type IsoDate, renewals } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { knownBill } from "./known-bill";

const view = renewals(stateFromWorld(exampleWorld), "2026-12-15" as IsoDate);
if (!view) throw new Error("no plan in the example world");
const names = view.bills.map((b) => b.name);

describe("knownBill", () => {
  it("finds nothing for one, two or three letters", () => {
    expect(knownBill(view, "S")).toBeUndefined();
    expect(knownBill(view, "e")).toBeUndefined();
    expect(knownBill(view, "Loy")).toBeUndefined();
  });

  it("finds nothing for a name inside a bill's name", () => {
    expect(names).toContain("Assurance auto");
    expect(knownBill(view, "rance auto")).toBeUndefined();
    expect(knownBill(view, "auto")).toBeUndefined();
  });

  it("finds the bill whose name starts with it, accents and case aside", () => {
    expect(knownBill(view, "loye")?.name).toBe("Loyer");
    expect(knownBill(view, " ELECTRI")?.name).toBe("Électricité");
  });
});
