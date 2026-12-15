"use client";

import { exportDataFrom, type IsoDate } from "@pocket/shared";
import { useRef, useState } from "react";
import { useStoreSelect } from "@/local";
import { Button } from "@/ui/system/button";
import { Icon } from "@/ui/system/icon";
import { useSnackbar } from "@/ui/system/snackbar";
import {
  type ExportKind,
  exportFile,
  SLOW_AFTER_MS,
  saveFile,
} from "./export-run";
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
    setSlow(false);
    const slowTimer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    try {
      if (!state) throw new Error("export: the store isn't open");
      await painted();
      const data = exportDataFrom(state, {
        exportedAt: new Date().toISOString(),
      });
      const { blob, filename } = exportFile(kind, data, today);
      saveFile(blob, filename);
      snackbar.show(C.ready);
    } catch {
      snackbar.show(C.failed, {
        label: C.retry,
        onAction: () => void run(kind),
      });
    } finally {
      clearTimeout(slowTimer);
      running.current = false;
      setBusy(null);
      setSlow(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-2 expanded:items-end">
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
      <p className="flex items-center gap-2 text-body-small text-on-surface-variant">
        <Icon name="visibility" size={18} />
        {C.plainWarning}
      </p>
      <p
        aria-live="polite"
        className="min-h-4 text-body-small text-on-surface-variant"
      >
        {slow ? C.preparing : ""}
      </p>
    </div>
  );
}
