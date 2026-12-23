"use client";

import { useEffect } from "react";
import { usePathname, useSelectedLayoutSegments } from "@/lib/route";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";
import { useOnline } from "./use-online";

export { useOnline } from "./use-online";

/**
 * _Pas de connexion. Les modifications sont gardées dans ce navigateur et
 * seront envoyées plus tard._ at the top of the content while the browser is
 * offline; not dismissable. Under local-first the writes land in this
 * browser's store and sync once back online (patterns § Offline and sync).
 * Not on Home, whose header says it (home.md § States), nor on Add opened
 * over it: the URL is /add then, the screen underneath still Home's.
 * Also sets `data-offline` on `<html>`, which styles can read; buttons with
 * `writes` (what still needs the server) disable themselves through
 * useOnline.
 */
export function OfflineBanner() {
  const online = useOnline();
  const path = usePathname();
  // The layout's page: Home has no segment, and `@modal` isn't counted.
  const underneath = useSelectedLayoutSegments();
  const home = path === "/" || (path === "/add" && underneath.length === 0);

  useEffect(() => {
    const root = document.documentElement;
    if (online) delete root.dataset.offline;
    else root.dataset.offline = "";
  }, [online]);

  return (
    <div role="status">
      {/* It comes and goes with the connection; at rest on another screen. */}
      <Reveal key={String(home)} show={!online && !home}>
        <p className="mx-4 mt-4 flex medium:mx-6 expanded:mx-8 max-w-[45rem] items-center gap-3 rounded-large bg-surface-container-high px-4 py-3 text-body-medium text-on-surface">
          <Icon name="cloud_off" className="text-on-surface-variant" />
          Pas de connexion. Les modifications sont gardées dans ce navigateur et
          seront envoyées plus tard.
        </p>
      </Reveal>
    </div>
  );
}
