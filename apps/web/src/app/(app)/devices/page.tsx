import { KEYS_COPY } from "@pocket/shared";
import type { Metadata } from "next";
import { DevicesSection, SyncSection } from "@/keys";

export const metadata: Metadata = { title: KEYS_COPY.devicesTitle };

/**
 * /devices: _Synchronisation_'s status and _Appareils_ on one page
 * (devices.md), until _Réglages_ renders both sections (web-rewire-months).
 */
export default function DevicesPage() {
  return (
    <div className="mx-auto flex max-w-180 flex-col gap-6 px-4 py-4">
      <section aria-labelledby="sync-title">
        <h1 id="sync-title" className="text-title-large">
          {KEYS_COPY.syncTitle}
        </h1>
        <SyncSection />
      </section>
      <section aria-labelledby="devices-title">
        <h2 id="devices-title" className="text-title-large">
          {KEYS_COPY.devicesTitle}
        </h2>
        <DevicesSection />
      </section>
    </div>
  );
}
