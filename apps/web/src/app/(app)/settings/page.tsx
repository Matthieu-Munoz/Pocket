import { DISCOVER_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { SETTINGS_COPY } from "@/ui/settings/settings-copy";
import { SettingsRoute } from "@/ui/settings/settings-screen";
import packageJson from "../../../../package.json";

export const metadata: Metadata = { title: SETTINGS_COPY.title };

/**
 * Réglages (settings.md § Web layout): the start day, the default account,
 * the reminders' sentence, the exports and the footer, from the browser's
 * store.
 */
export default function SettingsPage() {
  return (
    <SettingsRoute
      version={packageJson.version}
      discover={{ title: DISCOVER_COPY.title, detail: DISCOVER_COPY.rowDetail }}
    />
  );
}
