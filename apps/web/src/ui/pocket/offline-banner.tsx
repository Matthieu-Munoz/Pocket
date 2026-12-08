"use client";

import { useEffect } from "react";
import { Icon } from "@/ui/system/icon";
import { useOnline } from "./use-online";

export { useOnline } from "./use-online";

/**
 * _Pas de connexion. Les modifications ne sont pas enregistrées._ at the top
 * of the content while the browser is offline; not dismissable
 * (patterns § Web: online only). Also sets `data-offline` on `<html>`, which
 * styles can read; buttons with `writes` disable themselves through useOnline.
 */
export function OfflineBanner() {
  const online = useOnline();

  useEffect(() => {
    const root = document.documentElement;
    if (online) delete root.dataset.offline;
    else root.dataset.offline = "";
  }, [online]);

  return (
    <div role="status">
      {online ? null : (
        <p className="mx-4 mt-4 flex min-[600px]:mx-6 min-[840px]:mx-8 max-w-[45rem] items-center gap-3 rounded-large bg-surface-container-high px-4 py-3 text-body-medium text-on-surface">
          <Icon name="cloud_off" className="text-on-surface-variant" />
          Pas de connexion. Les modifications ne sont pas enregistrées.
        </p>
      )}
    </div>
  );
}
