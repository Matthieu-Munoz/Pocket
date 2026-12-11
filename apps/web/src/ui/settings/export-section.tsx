"use client";

import type { IsoDate } from "@pocket/shared";
import { useRef, useState } from "react";
import { answered, reportApiRequest } from "@/ui/pocket/use-online";
import { Button } from "@/ui/system/button";
import { useSnackbar } from "@/ui/system/snackbar";
import {
  type ExportFetch,
  type ExportKind,
  fetchExport,
  saveFile,
} from "./export-run";
import { SETTINGS_COPY as C } from "./settings-copy";

/** `fetch`, reporting whether the API answered (useOnline), as lib/api's client does. */
const trackedExportFetch: ExportFetch = async (url, init) => {
  const done = reportApiRequest();
  try {
    const res = await fetch(url, init);
    done(answered(res.status) ? "answered" : "unanswered");
    return res;
  } catch (error) {
    done("unanswered");
    throw error;
  }
};

/**
 * _Exporter en CSV_ and _Exporter en JSON_ (settings.md § Export; patterns §
 * Export, web): the button shows its saving state, then _Préparation de
 * l’export…_ under the buttons past 2 s; the browser downloads the file and
 * the snackbar says _Export prêt_. A failure: _L’export n’a pas abouti._
 * with _Réessayer_. The other rows stay usable meanwhile; offline the
 * buttons are disabled (`writes`: the export needs the server).
 */
export function ExportButtons({ today }: { today: IsoDate }) {
  const snackbar = useSnackbar();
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
    try {
      const { blob, filename } = await fetchExport(kind, today, {
        fetch: trackedExportFetch,
        onSlow: () => setSlow(true),
      });
      saveFile(blob, filename);
      snackbar.show(C.ready);
    } catch {
      snackbar.show(C.failed, {
        label: C.retry,
        onAction: () => void run(kind),
      });
    } finally {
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
        writes
        loading={busy === "csv"}
        disabled={busy === "json"}
        onClick={() => void run("csv")}
      >
        {C.exportCsv}
      </Button>
      <Button
        variant="secondary"
        icon="download"
        writes
        loading={busy === "json"}
        disabled={busy === "csv"}
        onClick={() => void run("json")}
      >
        {C.exportJson}
      </Button>
      <p
        aria-live="polite"
        className="min-h-4 text-body-small text-on-surface-variant"
      >
        {slow ? C.preparing : ""}
      </p>
    </div>
  );
}
