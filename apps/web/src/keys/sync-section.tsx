"use client";
// The status part of _Réglages › Synchronisation_ (docs/design/screens/
// sync.md § The section in Réglages): the switch with the sync's state
// (local-only's `SyncSwitch`), _Mots de récupération_ with _Notés_ or _Pas encore notés_, and
// _Changer mes mots de récupération_ (its dialog, then the new words). The
// web lists _Appareils_ as its own section (DevicesSection).
import {
  KEYS_COPY as C,
  dayMonthYear,
  POCKET_TIME_ZONE,
  quarantineLine,
  syncSheetOpens,
  syncSheetView,
  syncStatusMeta,
  todayIn,
} from "@pocket/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useStoreActions, useStoreSelect } from "@/local";
import { SyncSwitch } from "@/sync-mode";
import { useOpenSyncSheet } from "@/ui/pocket/sync-sheet-host";
import { useSyncStatus } from "@/ui/pocket/sync-status";
import { useOnline } from "@/ui/pocket/use-online";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Dialog } from "@/ui/system/dialog";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";
import { useSnackbar } from "@/ui/system/snackbar";
import { envelopeDeps, useKeysDevice } from "./gate";
import { KEY_ERRORS, keysErrorMessage, useOlderServerKey } from "./key-errors";
import { usePhrase } from "./use-phrase";
import { useWordsCheck } from "./words-check";

/** The relay's date is too far from this browser's to be used unasked (09-content, proposed). */
const doubtedDateLine = (iso: string): string =>
  `Le serveur est au ${dayMonthYear(todayIn(POCKET_TIME_ZONE, new Date(iso)))}, pas cet appareil. Si c’est la bonne date, utilise-la.`;
const USE_DATE = "Utiliser cette date";

export function SyncSection() {
  const device = useKeysDevice();
  const kept = usePhrase(device?.pocketId ?? null);
  const router = useRouter();
  const snackbar = useSnackbar();
  const online = useOnline();
  const offlineId = useId();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  // One value each: a pull's progress renders no section (Y3).
  const state = useStoreSelect((s) => s.sync?.state ?? null);
  // The store's outbox, counted by the leader at every write and sync.
  const unsent = useStoreSelect((s) => s.sync?.unsent ?? 0);
  const quarantined = useStoreSelect((s) => s.sync?.quarantine ?? 0);
  const doubtedDate = useStoreSelect((s) => s.sync?.doubtedDate ?? null);
  const { confirmDate, dataKey } = useStoreActions();
  const olderServerKey = useOlderServerKey();
  // Words changed on another device stop showing _Notés_ (Y5): checked
  // against the Pocket's envelope now and each time the page comes back;
  // `usePhrase` reads them again when the check marks them (_À vérifier_).
  useWordsCheck(device?.pocketId ?? null, dataKey, snackbar.show);

  const openSheet = useOpenSyncSheet();
  const waits = useSyncStatus();
  const said = syncSheetView(waits);

  const change = async () => {
    if (!device) return;
    setBusy(true);
    try {
      const { startNewWords } = await import("./new-words");
      const next = await startNewWords(
        // The key as this tab has it: maybe not remembered.
        { ...envelopeDeps(), keys: { recall: dataKey } },
        device.pocketId,
      );
      setAsking(false);
      if ("say" in next) snackbar.show(next.say);
      else router.push(next.go);
    } catch (error) {
      snackbar.show(keysErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 py-2">
      {/* The switch (local-only): on, its meta the sync's state; off goes through its dialog. */}
      <SyncSwitch
        meta={
          olderServerKey ? KEY_ERRORS.paused : syncStatusMeta(state, unsent)
        }
      />
      <Reveal show={openSheet !== null && syncSheetOpens(waits)}>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => openSheet?.()}
          className="flex min-h-list-one-line w-full items-center gap-2 rounded-medium text-start text-body-large"
        >
          <span className="flex min-w-0 flex-1 flex-col">
            {said.title}
            <span className="text-body-medium text-on-surface-variant">
              {said.lines[0]?.text}
            </span>
          </span>
          <Icon name="chevron_right" className="text-on-surface-variant" />
        </button>
      </Reveal>
      {quarantined > 0 ? (
        <p className="flex items-center gap-2 text-body-medium text-on-surface-variant">
          {/* `update` isn't in the kit's icons yet (the report asks): `info`. */}
          <Icon name="info" />
          {quarantineLine(quarantined)}
        </p>
      ) : null}
      {olderServerKey ? (
        <p className="flex items-start gap-2 text-body-medium text-on-surface-variant">
          <Icon name="info" />
          {KEY_ERRORS.olderServerKey}
        </p>
      ) : null}
      {doubtedDate ? (
        <div className="flex flex-col items-start text-body-medium text-on-surface-variant">
          <p className="flex items-start gap-2">
            <Icon name="info" />
            {doubtedDateLine(doubtedDate)}
          </p>
          <Button
            variant="text"
            flush="start"
            onClick={() =>
              void confirmDate().catch((error: unknown) =>
                snackbar.show(keysErrorMessage(error)),
              )
            }
          >
            {USE_DATE}
          </Button>
        </div>
      ) : null}
      {kept ? (
        <Link
          href={kept.words.length ? "/phrase" : "/phrase/new"}
          className="flex min-h-list-one-line items-center gap-2 rounded-medium text-body-large"
        >
          <span>{C.wordsRow}</span>
          {/* The chevron says the row opens the words (G-15); the button
              under it changes them. */}
          <span
            className={cx(
              "ms-auto",
              kept.noted && !kept.doubted && !kept.waits
                ? "text-body-medium text-on-surface-variant"
                : "text-body-medium font-medium text-on-surface",
            )}
          >
            {kept.doubted
              ? KEY_ERRORS.wordsDoubted
              : kept.waits
                ? KEY_ERRORS.wordsWaiting
                : kept.noted
                  ? C.wordsNoted
                  : C.wordsNotNoted}
          </span>
          <Icon name="chevron_right" className="text-on-surface-variant" />
        </Link>
      ) : null}
      <div>
        <Button
          variant="secondary"
          writes
          aria-haspopup="dialog"
          aria-describedby={online ? undefined : offlineId}
          onClick={() => setAsking(true)}
        >
          {C.changeWords}
        </Button>
        {online ? null : (
          <p
            id={offlineId}
            className="pt-1 text-body-medium text-on-surface-variant"
          >
            {C.online}
          </p>
        )}
      </div>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={C.changeWordsTitle}
        actions={
          <>
            <Button variant="text" onClick={() => setAsking(false)}>
              {C.cancel}
            </Button>
            <Button
              variant="text"
              writes
              loading={busy}
              onClick={() => void change()}
            >
              {C.change}
            </Button>
          </>
        }
      >
        {C.changeWordsBody}
      </Dialog>
    </div>
  );
}
