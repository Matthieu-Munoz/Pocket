import type { Metadata } from "next";
import { Suspense } from "react";
import { SETTINGS_COPY } from "@/ui/settings/settings-copy";
import { SettingsScreen } from "@/ui/settings/settings-screen";
import { SETTINGS_PAGE } from "@/ui/settings/settings-view";
import { TopAppBar } from "@/ui/system/top-app-bar";
import { loadSettings } from "./load-settings";

export const metadata: Metadata = { title: SETTINGS_COPY.title };

/**
 * Réglages (settings.md § Web layout): the start day, the default account,
 * the reminders' sentence, the exports and the footer.
 */
export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}

async function SettingsContent() {
  return <SettingsScreen data={await loadSettings()} />;
}

/** Loading: the title, then a skeleton block per section. */
function SettingsSkeleton() {
  return (
    <div className={SETTINGS_PAGE}>
      <TopAppBar title={SETTINGS_COPY.title} />
      <div aria-hidden data-skeleton="" className="flex flex-col gap-8">
        {[0, 1, 2].map((section) => (
          <div key={section} className="flex flex-col gap-3">
            <div className="h-6 w-32 rounded-small bg-surface-container-high" />
            <div className="h-12 w-full rounded-small bg-surface-container-high" />
          </div>
        ))}
      </div>
      <p className="sr-only" role="status">
        Chargement…
      </p>
    </div>
  );
}
