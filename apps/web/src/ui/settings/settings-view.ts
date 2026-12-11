// What Réglages reads (load-settings.ts); serializable.
import type { Account, Id, IsoDate, MonthStartRule } from "@pocket/shared";

/** The reading page's column (settings.md § Web layout: 720px). */
export const SETTINGS_PAGE =
  "mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8";

export type SettingsAccount = { id: Id; name: string };

export type SettingsData = {
  today: IsoDate;
  /** Every month start rule, oldest first; none before setup's start day. */
  rules: MonthStartRule[];
  /** `settings.setupDoneAt` is set: Premiers pas is finished. */
  setupDone: boolean;
  defaultAccountId: Id | null;
  /** _Compte par défaut_'s choices (`settingsAccounts`). */
  accounts: SettingsAccount[];
  /** _Pocket 0.1.0, synchronisé à 14:32_, written when the page was read. */
  footer: string;
};

/**
 * Whether Réglages offers _Début du mois_: only once setup is done and a rule
 * is stored. Before that, `POST settings/start-day` is setup's (it replaces
 * the rules from the current budget month, services/settings.ts `setStartDay`),
 * so the dialog's _Décembre garde ses dates_ would not hold; the start day is
 * Premiers pas' step 1 until then, which Plan resumes.
 */
export function showsStartDay(data: SettingsData): boolean {
  return data.setupDone && data.rules.length > 0;
}

/**
 * _Compte par défaut_'s choices (settings.md § Default account): the active
 * accounts, archived ones excluded, and never a loan (the server refuses
 * one: Add's default account pays), in the list order given.
 */
export function settingsAccounts(
  accounts: readonly Account[],
): SettingsAccount[] {
  return accounts
    .filter((a) => a.archivedAt === null && a.kind !== "loan")
    .map((a) => ({ id: a.id as Id, name: a.name }));
}
