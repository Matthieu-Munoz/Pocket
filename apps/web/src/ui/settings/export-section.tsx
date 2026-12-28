"use client";

import { exportDataFrom, type IsoDate } from "@pocket/shared";
import { useRef, useState } from "react";
import { useStoreSelect } from "@/local";
import { tried } from "@/ui/discover/tried";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { Bone } from "./bone";
import { type ExportKind, exportFile, runExport, saveFile } from "./export-run";
import { ListRow } from "./list-row";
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
          tried("export");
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
    <>
      <ListRow
        icon="download"
        loading={busy === "csv"}
        disabled={busy === "json"}
        onClick={() => void run("csv")}
      >
        {C.exportCsv}
      </ListRow>
      <ListRow
        icon="download"
        loading={busy === "json"}
        disabled={busy === "csv"}
        onClick={() => void run("json")}
      >
        {C.exportJson}
      </ListRow>
      <p className="flex items-center gap-2 px-4 py-3 text-body-small text-on-surface-variant">
        <Icon name="visibility" size={18} />
        {C.plainWarning}
      </p>
      {/* Empty, it takes no room: the card's rows alone set the height. */}
      <p
        aria-live="polite"
        className="text-body-small text-on-surface-variant empty:hidden"
      >
        <Reveal as="span" show={slow}>
          <span className="block px-4 pb-3">{C.preparing}</span>
        </Reveal>
      </p>
    </>
  );
}

/** The two rows and the note while the store opens: their own words, unseen. */
export function ExportSkeleton() {
  return (
    <div aria-hidden data-skeleton="" className="flex flex-col">
      {[C.exportCsv, C.exportJson].map((label) => (
        <div
          key={label}
          className="flex min-h-14 items-center gap-4 px-4 text-body-large"
        >
          <span className="size-6 shrink-0 rounded-small bg-surface-container-high" />
          <span className="min-w-0 flex-1">
            <Bone>{label}</Bone>
          </span>
        </div>
      ))}
      <p className="flex items-center gap-2 px-4 py-3 text-body-small">
        <span className="size-4.5 shrink-0 rounded-small bg-surface-container-high" />
        <span>
          <Bone>{C.plainWarning}</Bone>
        </span>
      </p>
    </div>
  );
}
