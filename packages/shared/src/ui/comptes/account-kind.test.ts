import { expect, it } from "vitest";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { TestStore } from "../../views/testing";
import { accountKindOptions, accountKindProblem } from "./account-kind";

it("refuses on the field exactly what the save would refuse", () => {
  const store = new TestStore(W, W.today);
  const pots = store.state.all("pot");
  expect(accountKindOptions.map((o) => o.value)).not.toContain("loan");
  for (const account of store.state.all("account")) {
    if (account.kind === "loan") continue;
    for (const { value: kind } of accountKindOptions) {
      const out = new TestStore(W, W.today).run({
        type: "account.patch",
        id: account.id,
        body: { kind },
      });
      expect(accountKindProblem(account, kind, pots)).toBe(
        "error" in out ? out.message : null,
      );
    }
  }
  const bank = store.get("account", X.accounts.livretA);
  if (!bank) throw Error("no savings");
  expect(accountKindProblem(bank, "current", [])).toBeNull();
});
