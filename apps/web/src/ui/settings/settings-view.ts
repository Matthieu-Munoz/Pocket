// What Réglages reads (`settingsBundle` over the browser's store, with the
// footer); pure.
import type {
  Account,
  Id,
  IsoDate,
  MonthStartRule,
  SettingsBundle,
} from "@pocket/shared";
import { footerText } from "./settings-copy";

/** The reading page's column (settings.md § Web layout: 720px). */
export const SETTINGS_PAGE =
  "mx-auto w-full px-4 medium:max-w-160 medium:px-6 expanded:max-w-180 expanded:px-8";

/** _Appareils_ in the page's URL: `/devices` lands on it. */
export const DEVICES_ANCHOR = "appareils";
export const DEVICES_HREF = `/settings#${DEVICES_ANCHOR}` as const;
/** _Mes données_, the exports: _Découvrir Pocket_ lands on it. */
export const DATA_ANCHOR = "donnees";
export const DATA_HREF = `/settings#${DATA_ANCHOR}` as const;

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
  /** _Pocket 0.1.0, synchronisé à 14:32_: the last complete sync (none yet: the version alone). */
  footer: string;
  /**
   * _Repartir de tes soldes d’aujourd’hui_: the first month's last day while
   * its start can still be given; null otherwise.
   */
  restartUntil: IsoDate | null;
};

/** Réglages from the store's settings, with Pocket's version and the last complete sync. */
export function settingsDataOf(
  bundle: SettingsBundle,
  { version, syncedAt }: { version: string; syncedAt: string | null },
): SettingsData {
  return {
    today: bundle.today,
    rules: bundle.rules,
    setupDone: bundle.setupDone,
    restartUntil: bundle.restart?.until ?? null,
    defaultAccountId: bundle.defaultAccountId,
    accounts: settingsAccounts(bundle.accounts),
    footer:
      syncedAt === null
        ? `Pocket ${version}`
        : footerText(version, new Date(syncedAt)),
  };
}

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

/** A default account this page chose: `id`, chosen over the store's `from`. */
export type DefaultChoice = { id: Id; from: Id | null };

/**
 * _Compte par défaut_'s select: the store's default (a change pulled from
 * another device shows), except this page's own choice from the moment it
 * is made until the store holds something else than what it replaced.
 */
export function shownDefaultAccount(
  stored: Id | null,
  choice: DefaultChoice | null,
): string {
  if (choice && stored === choice.from) return choice.id;
  return stored ?? "";
}
