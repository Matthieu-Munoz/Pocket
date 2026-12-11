// What Réglages reads, through the services (the only database code).
// Server only.
import "server-only";
import { io } from "next/cache";
import { getDb } from "@/server/db";
import { listAccounts } from "@/server/services/accounts";
import { getSettingsResponse } from "@/server/services/settings";
import { serverToday } from "@/server/today";
import { footerText } from "@/ui/settings/settings-copy";
import {
  type SettingsData,
  settingsAccounts,
} from "@/ui/settings/settings-view";
import packageJson from "../../../../package.json";

/**
 * The settings row, the month start rules, the accounts _Compte par défaut_
 * offers, and the footer: Pocket's version and the time the page read the
 * server (the web's _synchronisé à_: it holds nothing of its own).
 */
export async function loadSettings(): Promise<SettingsData> {
  // Request-time only: today and the stored settings, never the build's.
  await io();
  const db = getDb();
  const now = new Date();
  const [{ settings, rules }, accounts] = await Promise.all([
    getSettingsResponse(db),
    listAccounts(db, {}),
  ]);
  return {
    today: serverToday(now),
    rules,
    setupDone: settings.setupDoneAt !== null,
    defaultAccountId: settings.defaultAccountId,
    accounts: settingsAccounts(accounts),
    footer: footerText(packageJson.version, now),
  };
}
