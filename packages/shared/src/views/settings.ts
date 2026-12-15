// Réglages' data from the local state: what `load-settings.ts` reads, the
// same shapes (the app adds its footer and the account picker's rows). Pure.
import type { AccountWithBalance } from "../api/accounts";
import type { Id, IsoDate } from "../domain/primitives";
import type { Settings } from "../domain/settings";
import type { MonthStartRule } from "../engine/calendar";
import type { LocalState } from "../local/types";
import { restartOffer } from "../ui/first-month";
import { inReadScope } from "./read-scope";
import { listAccountsOf, settingsResponseOf } from "./services";

export type SettingsBundle = {
  today: IsoDate;
  settings: Settings;
  rules: MonthStartRule[];
  setupDone: boolean;
  defaultAccountId: Id | null;
  /** Active accounts, loans included. */
  accounts: AccountWithBalance[];
  /** The row _Repartir de tes soldes d’aujourd’hui_, until that day; null when it can't be done. */
  restart: { until: IsoDate } | null;
};

export function settingsBundle(
  state: LocalState,
  options: Parameters<typeof settingsBundleOnce>[1],
): SettingsBundle {
  return inReadScope(state, () => settingsBundleOnce(state, options));
}

// settingsBundle, outside its read scope.
function settingsBundleOnce(
  state: LocalState,
  { today }: { today: IsoDate },
): SettingsBundle {
  const { settings, rules } = settingsResponseOf(state);
  return {
    today,
    settings,
    rules,
    setupDone: settings.setupDoneAt !== null,
    defaultAccountId: settings.defaultAccountId,
    accounts: listAccountsOf(state),
    restart: restartOffer(state, today, true).settings,
  };
}
