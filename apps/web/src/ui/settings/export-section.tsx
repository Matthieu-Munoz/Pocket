"use client";

import { exportDataFrom, type IsoDate } from "@pocket/shared";
import { useRef, useState } from "react";
import { useStoreSelect } from "@/local";
import { Button } from "@/ui/system/button";
import { Icon } from "@/ui/system/icon";
import { useSnackbar } from "@/ui/system/snackbar";
import { type ExportKind, exportFile, runExport, saveFile } from "./export-run";
import { SETTINGS_COPY as C } from "./settings-copy";

/** The next frame: the button shows its saving state before the build. */
const painted = () =>
  new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));

/**
 * _Exporter en CSV_ and _Exporter en JSON_ (settings.md § Export; patterns §
 * Export, web): the button shows its saving state, then _Préparation de
 * l’export…_ under the buttons past 2 s; the browser downloads the file and
 * the snackbar says _Export prêt_. A failure: _L’export n’a pas abouti._
 * with _Réessayer_. The other rows stay usable meanwhile. Built from the
 * browser's store, offline too (local-first plan, Task WM1). Under the
 * buttons, _Ce fichier est lisible par qui l’ouvre._: the export is plain
 * (patterns § Export), as Android's PlainExportNote says.
 */
export function ExportButtons({ today }: { today: IsoDate }) {
  const snackbar = useSnackbar();
  const state = useStoreSelect((s) => s.state);
  const [busy, setBusy] = useState<ExportKind | null>(null);
  const [slow, setSlow] = useState(false);
  // One export at a time, read live: the snackbar's _Réessayer_ holds the
  // `run` of an earlier render.
  const running = useRef(false);

  const run = async (kind: ExportKind) => {
    if (running.current) return;
    running.current = true;
    setBusy(kind);
    try {
      await runExport({
        build: async () => {
          if (!state) throw new Error("export: the store isn't open");
          await painted();
          const data = exportDataFrom(state, {
            exportedAt: new Date().toISOString(),
          });
          const { blob, filename } = exportFile(kind, data, today);
          saveFile(blob, filename);
        },
        setSlow,
        show: (text, action) => snackbar.show(text, action),
        retry: () => void run(kind),
      });
    } finally {
      running.current = false;
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col items-start gap-2 expanded:items-end">
      {/* One row that wraps (WX4), end-aligned at expanded like Compte
          Google's; the warning under it. */}
      <div className="flex flex-wrap gap-2 expanded:justify-end">
        <Button
          variant="secondary"
          icon="download"
          loading={busy === "csv"}
          disabled={busy === "json"}
          onClick={() => void run("csv")}
        >
          {C.exportCsv}
        </Button>
        <Button
          variant="secondary"
          icon="download"
          loading={busy === "json"}
          disabled={busy === "csv"}
          onClick={() => void run("json")}
        >
          {C.exportJson}
        </Button>
      </div>
      <p className="flex items-center gap-2 text-body-small text-on-surface-variant">
        <Icon name="visibility" size={18} />
        {C.plainWarning}
      </p>
      {/* Empty, it takes no room (WX3): the frame's gap alone separates
          the sections. */}
      <p
        aria-live="polite"
        className="-mt-2 text-body-small text-on-surface-variant not-empty:mt-0"
      >
        {slow ? C.preparing : null}
      </p>
    </div>
  );
}
