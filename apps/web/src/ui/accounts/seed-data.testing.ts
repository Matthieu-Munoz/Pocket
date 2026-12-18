import { accountsBundle } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";

export function seedAccountsData() {
  return accountsBundle(stateFromWorld(exampleWorld), {
    today: exampleWorld.today,
  });
}
